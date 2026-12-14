const CACHE_VERSION = 'v11';
const APP_SHELL_CACHE = `babar-samaj-shell-${CACHE_VERSION}`;
const STATIC_ASSETS_CACHE = `babar-samaj-static-${CACHE_VERSION}`;
const PUBLIC_PAGES_CACHE = `babar-samaj-public-${CACHE_VERSION}`;
const ACTIVE_CACHES = new Set([APP_SHELL_CACHE, STATIC_ASSETS_CACHE, PUBLIC_PAGES_CACHE]);

const CORE_SHELL_URLS = [
  '/offline',
  '/offline-fallback.html',
  '/',
  '/images/babar-community-logo.jpg',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

// Private/authenticated/API paths must NEVER be cached
const NEVER_CACHE_PREFIXES = [
  '/api/',
  '/dashboard',
  '/admin',
  '/matrimonial',
  '/profile',
  '/family',
  '/welfare-portal',
  '/blood-donors-portal',
  '/scholarships-portal',
  '/conventions',
  '/donations-portal',
  '/notifications',
  '/account',
  '/login',
  '/register',
  '/forgot-password',
];

const SAFE_PUBLIC_PREFIXES = [
  '/',
  '/offline',
  '/about',
  '/leadership',
  '/news',
  '/faq',
  '/community-directory',
  '/members-directory',
  '/gallery',
  '/matrimonial-info',
  '/contact',
  '/students-education',
  '/scholarships',
  '/students-convention',
  '/jobs',
  '/careers',
  '/welfare',
  '/blood-donors',
  '/events',
  '/live',
  '/privacy-policy',
  '/terms',
];

const OFFLINE_IMAGE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">' +
  '<rect width="240" height="160" rx="16" fill="#F7F6F2" stroke="#D6AA48"/>' +
  '<circle cx="120" cy="68" r="26" fill="#111D35" opacity="0.1"/>' +
  '<path d="M108 68l24 0M120 56l0 24" stroke="#111D35" stroke-width="2" stroke-linecap="round"/>' +
  '<text x="120" y="116" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="600" fill="#111D35">Babar Community Offline</text>' +
  '<text x="120" y="134" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#475569">Image unavailable offline</text>' +
  '</svg>';

function isNeverCachePath(pathname) {
  return NEVER_CACHE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isSafePublicPage(pathname) {
  if (pathname === '/') return true;
  return SAFE_PUBLIC_PREFIXES.some(
    (prefix) => prefix !== '/' && (pathname === prefix || pathname.startsWith(prefix + '/')),
  );
}

function isStaticAssetRequest(url, request) {
  if (url.pathname.startsWith('/_next/static/')) return true;
  if (url.pathname.startsWith('/icons/')) return true;
  if (['style', 'script', 'font'].includes(request.destination)) return true;
  return /\.(?:css|js|woff2?|ttf|otf|svg|png|jpg|jpeg|webp|ico)$/i.test(url.pathname);
}

async function precacheHtmlAndAssets() {
  const shellCache = await caches.open(APP_SHELL_CACHE);
  const staticCache = await caches.open(STATIC_ASSETS_CACHE);

  const assetUrls = new Set();

  for (const urlPath of CORE_SHELL_URLS) {
    try {
      const res = await fetch(urlPath, { cache: 'no-store' });
      if (res.ok) {
        await shellCache.put(urlPath, res.clone());
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('text/html')) {
          const html = await res.text();
          const matches = html.match(/(?:href|src)=["'](\/_next\/static\/[^"']+)["']/g) || [];
          for (const raw of matches) {
            const cleaned = raw.replace(/^(?:href|src)=["']|["']$/g, '');
            if (cleaned.startsWith('/_next/static/')) {
              assetUrls.add(cleaned);
            }
          }
        }
      }
    } catch {
      // Ignore transient precache misses during install
    }
  }

  await Promise.all(
    Array.from(assetUrls).map(async (assetPath) => {
      try {
        const res = await fetch(assetPath, { cache: 'no-cache' });
        if (res.ok) {
          await staticCache.put(assetPath, res);
        }
      } catch {
        // Non-blocking
      }
    }),
  );
}

async function clearStaleRuntimeCaches() {
  const keys = await caches.keys();
  await Promise.all([
    caches.delete(PUBLIC_PAGES_CACHE),
    caches.delete(STATIC_ASSETS_CACHE),
    ...keys.filter((k) => !ACTIVE_CACHES.has(k)).map((k) => caches.delete(k)),
  ]);
  await precacheHtmlAndAssets();
}

async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      await precacheHtmlAndAssets();
      // Activate immediately only on initial registration (no existing active worker).
      // For updates, remain in 'waiting' so active users/forms are never interrupted.
      if (!self.registration.active) {
        await self.skipWaiting();
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => !ACTIVE_CACHES.has(k)).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  const type = event.data && event.data.type;
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (type === 'CLEAR_PUBLIC_AND_STATIC_CACHES') {
    event.waitUntil(
      clearStaleRuntimeCaches().finally(() => {
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({ ok: true });
        }
      }),
    );
    return;
  }
  if (type === 'WARM_OFFLINE_SHELL') {
    event.waitUntil(precacheHtmlAndAssets());
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.headers.has('authorization') || request.headers.has('range')) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 1. Health, API, version probe, SW script, and Next HMR/dev chunks: Strictly network-only, never cache
  if (
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.includes('webpack') ||
    url.pathname.includes('hot-update')
  ) {
    return;
  }

  // 2. Network-first with generous timeout for static assets so dev rebuilds and deployments never serve stale mismatched chunks, while offline mode still gets full styling
  if (isStaticAssetRequest(url, request)) {
    event.respondWith(
      caches.open(STATIC_ASSETS_CACHE).then(async (cache) => {
        try {
          const fresh = await fetchWithTimeout(request, 10000);
          if (fresh && fresh.ok && !isNeverCachePath(url.pathname)) {
            await cache.put(request, fresh.clone());
          }
          return fresh;
        } catch {
          const cached = (await cache.match(request)) || (await caches.match(request));
          if (cached) return cached;
          if (request.destination === 'image') {
            return new Response(OFFLINE_IMAGE_SVG, {
              status: 200,
              headers: { 'Content-Type': 'image/svg+xml' },
            });
          }
          return Response.error();
        }
      }),
    );
    return;
  }

  // 3. Skip caching for private/member/admin/auth routes; still provide styled offline page on navigation failure
  if (isNeverCachePath(url.pathname)) {
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request).catch(async () => {
          const offlinePage =
            (await caches.match('/offline', { cacheName: APP_SHELL_CACHE })) ||
            (await caches.match('/offline')) ||
            (await caches.match('/offline-fallback.html'));
          return offlinePage || Response.error();
        }),
      );
    }
    return;
  }

  // 4. Navigation requests on safe public routes: Network-first with timeout -> cached page or /offline
  if (request.mode === 'navigate') {
    const publicCacheKey = `${url.pathname}${url.search}`;
    event.respondWith(
      (async () => {
        const allowCachedHome = url.searchParams.get('cached') === '1';
        if (allowCachedHome && isSafePublicPage(url.pathname)) {
          const cachedExact =
            (await caches.match(publicCacheKey, { cacheName: PUBLIC_PAGES_CACHE })) ||
            (await caches.match(url.pathname, { cacheName: PUBLIC_PAGES_CACHE })) ||
            (await caches.match(url.pathname, { cacheName: APP_SHELL_CACHE }));
          if (cachedExact) return cachedExact;
        }

        try {
          const networkRes = await fetchWithTimeout(request, 5500);
          if (networkRes && networkRes.ok && isSafePublicPage(url.pathname)) {
            const pageCache = await caches.open(PUBLIC_PAGES_CACHE);
            await pageCache.put(publicCacheKey, networkRes.clone());
          }
          return networkRes;
        } catch {
          // Return cached safe homepage if visiting `/` directly while offline
          if (url.pathname === '/') {
            const cachedHome =
              (await caches.match('/', { cacheName: PUBLIC_PAGES_CACHE })) ||
              (await caches.match('/', { cacheName: APP_SHELL_CACHE }));
            if (cachedHome) return cachedHome;
          }
          // For any other uncached or failed route, serve the branded /offline page
          const offlinePage =
            (await caches.match('/offline', { cacheName: APP_SHELL_CACHE })) ||
            (await caches.match('/offline')) ||
            (await caches.match('/offline-fallback.html'));
          return offlinePage || Response.error();
        }
      })(),
    );
    return;
  }
});
