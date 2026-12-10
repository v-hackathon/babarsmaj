import { NextRequest, NextResponse } from 'next/server';

const ROUTE_STATUS_MAP: Record<string, number> = {
  // 16 HTTP Errors
  '400': 400,
  '401': 401,
  '403': 403,
  '404': 404,
  '405': 405,
  '408': 408,
  '409': 409,
  '410': 410,
  '413': 413,
  '415': 415,
  '422': 422,
  '429': 429,
  '500': 500,
  '502': 502,
  '503': 503,
  '504': 504,
  // Special Website Errors with real HTTP status codes
  maintenance: 503,
  'session-expired': 401,
  'login-required': 401,
  'account-suspended': 403,
  'email-verification-required': 403,
  'permission-required': 403,
  'unexpected-error': 500,
  'invalid-form': 422,
  'file-upload-failed': 400,
  // Admin Portal Specific Errors with real HTTP status codes
  'admin-permission-denied': 403,
  'admin-session-expired': 401,
  'unauthorized-admin-access': 403,
  'city-access-restricted': 403,
  'department-permission-restricted': 403,
  'account-deactivated': 403,
  'administrator-not-found': 404,
  'invalid-role-assignment': 422,
  'audit-log-access-denied': 403,
};

const ADMIN_BYPASS_ROLES = new Set([
  'SUPER_ADMIN',
  'MAIN_ADMIN',
  'CEO',
  'STATE_ADMIN',
  'CITY_ADMIN',
  'ASSISTANT_CITY_ADMIN',
  'CITY_DEPARTMENT_MANAGER',
  'CITY_STAFF',
  'ADMIN',
  'MANAGER',
  'DEPARTMENT_ADMIN',
  'DEPARTMENT_STAFF',
  'MATRIMONIAL_ADMIN',
  'EDUCATION_ADMIN',
  'EVENT_ADMIN',
  'WELFARE_ADMIN',
  'FINANCE_ADMIN',
  'MODERATOR',
]);

function resolveMiddlewareApiBase(): string | null {
  const internal = process.env.INTERNAL_API_URL?.trim();
  if (internal && /^https?:\/\//i.test(internal)) {
    return internal.replace('http://localhost:', 'http://127.0.0.1:');
  }
  const pub = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (pub && /^https?:\/\//i.test(pub)) {
    return pub.replace('http://localhost:', 'http://127.0.0.1:');
  }
  if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
    return null;
  }
  return 'http://127.0.0.1:4000/api/v1';
}

const API_BASE = resolveMiddlewareApiBase();

let maintenanceCache: { enabled: boolean; expiresAt: number } | null = null;

async function isMaintenanceActive(): Promise<boolean> {
  if (!API_BASE) return false;
  const now = Date.now();
  if (maintenanceCache && now < maintenanceCache.expiresAt) {
    return maintenanceCache.enabled;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${API_BASE}/system/maintenance`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return maintenanceCache?.enabled ?? false;
    const json = (await res.json()) as { data?: { enabled?: boolean }; enabled?: boolean };
    const enabled = Boolean(json?.data?.enabled ?? json?.enabled);
    maintenanceCache = { enabled, expiresAt: now + 3000 };
    return enabled;
  } catch {
    return maintenanceCache?.enabled ?? false;
  } finally {
    clearTimeout(timer);
  }
}

async function isAuthenticatedAdmin(req: NextRequest): Promise<boolean> {
  if (!API_BASE) return false;
  const accessCookie = req.cookies.get('bc_access')?.value;
  if (!accessCookie) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { Cookie: req.headers.get('cookie') || '' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { data?: { roles?: string[] }; roles?: string[] };
    const roles = json?.data?.roles ?? json?.roles ?? [];
    return Array.isArray(roles) && roles.some((r) => ADMIN_BYPASS_ROLES.has(r));
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. Return real HTTP status codes when navigating directly to /error/:code or /admin/error/:type
  if (pathname.startsWith('/error/')) {
    const seg = pathname.slice('/error/'.length).split('/')[0]?.toLowerCase() || '';
    const status = ROUTE_STATUS_MAP[seg];
    if (status) {
      return NextResponse.rewrite(req.nextUrl, { status });
    }
  }

  if (pathname.startsWith('/admin/error/')) {
    const seg = pathname.slice('/admin/error/'.length).split('/')[0]?.toLowerCase() || '';
    const status = ROUTE_STATUS_MAP[seg];
    if (status) {
      return NextResponse.rewrite(req.nextUrl, { status });
    }
  }

  if (pathname === '/maintenance') {
    const maintenanceOn = await isMaintenanceActive();
    if (maintenanceOn) {
      const isAdmin = await isAuthenticatedAdmin(req);
      if (!isAdmin) {
        return NextResponse.rewrite(req.nextUrl, { status: 503 });
      }
    }
    return NextResponse.next();
  }

  // 2. Skip static assets, PWA manifest/SW, icons, API proxy routes, login, offline, error pages & /admin portal for maintenance gate
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/images') ||
    pathname.startsWith('/icons') ||
    pathname.startsWith('/.well-known') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/offline') ||
    pathname.startsWith('/error') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  // 3. Enforce Maintenance Mode on public & member pages with real HTTP 503
  const maintenanceOn = await isMaintenanceActive();
  if (maintenanceOn) {
    const isAdmin = await isAuthenticatedAdmin(req);
    if (!isAdmin) {
      return NextResponse.rewrite(new URL('/maintenance', req.url), { status: 503 });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
