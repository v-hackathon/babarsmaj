import { NextRequest, NextResponse } from 'next/server';

function resolveHealthApiBase(): string | null {
  const internal = process.env.INTERNAL_API_URL?.trim();
  if (internal && /^https?:\/\//i.test(internal)) return internal;
  const pub = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (pub && /^https?:\/\//i.test(pub)) return pub;
  if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
    return null;
  }
  return 'http://127.0.0.1:4000/api/v1';
}

const API_BASE = resolveHealthApiBase();

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const deep = req.nextUrl.searchParams.get('deep') === '1';
  let apiReachable = true;

  if (deep) {
    if (!API_BASE) {
      apiReachable = false;
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      try {
        const res = await fetch(`${API_BASE}/health`, {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });
        apiReachable = res.ok;
      } catch {
        apiReachable = false;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return NextResponse.json(
    {
      ok: true,
      apiReachable,
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    },
  );
}
