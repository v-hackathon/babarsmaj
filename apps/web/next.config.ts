import type { NextConfig } from 'next';

function buildConfiguredImagePatterns(): NonNullable<NextConfig['images']>['remotePatterns'] {
  const patterns: NonNullable<NextConfig['images']>['remotePatterns'] = [
    { protocol: 'http', hostname: 'localhost' },
    { protocol: 'http', hostname: '127.0.0.1' },
    { protocol: 'https', hostname: 'i.ytimg.com' },
    { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    { protocol: 'https', hostname: 'res.cloudinary.com' },
    { protocol: 'https', hostname: 'api.cloudinary.com' },
  ];
  const candidates = [
    process.env.NEXT_PUBLIC_API_URL,
    process.env.INTERNAL_API_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.S3_PUBLIC_URL,
    process.env.S3_ENDPOINT,
  ];
  for (const raw of candidates) {
    if (!raw || raw.startsWith('/')) continue;
    try {
      const parsed = new URL(raw);
      const protocol = parsed.protocol.replace(':', '');
      if (protocol === 'http' || protocol === 'https') {
        patterns.push({ protocol, hostname: parsed.hostname });
      }
    } catch {
      // ignore invalid optional URL
    }
  }
  return patterns;
}

const nextConfig: NextConfig = {
  transpilePackages: ['@babar/config', '@babar/shared-types', '@babar/validation'],
  compress: true,
  poweredByHeader: false,
  htmlLimitedBots: /.*/,
  images: {
    formats: ['image/avif', 'image/webp'],
    remotePatterns: buildConfiguredImagePatterns(),
  },
  async redirects() {
    return [
      { source: '/history', destination: '/about#history', permanent: false },
      { source: '/mission-vision', destination: '/about#mission-vision', permanent: false },
      { source: '/community-rules', destination: '/about#rules', permanent: false },
      { source: '/community-share', destination: '/gallery?tab=community-share', permanent: false },
      { source: '/careers-portal', destination: '/jobs?tab=hiring', permanent: false },
      { source: '/settings', destination: '/account/security', permanent: false },
      { source: '/admin/conventions', destination: '/admin/events', permanent: false },
      { source: '/admin/scholarships', destination: '/admin/education', permanent: false },
      { source: '/admin/cities', destination: '/admin/governance', permanent: false },
    ];
  },
  async rewrites() {
    const rawUpstream =
      process.env.INTERNAL_API_URL?.trim() ||
      (process.env.NEXT_PUBLIC_API_URL?.startsWith('http')
        ? process.env.NEXT_PUBLIC_API_URL.trim()
        : '');
    const isVercel = process.env.VERCEL === '1';
    if (isVercel && !rawUpstream) {
      console.warn(
        '[next.config] INTERNAL_API_URL is not configured; skipping /api/v1 rewrite proxy in this build.',
      );
      return [];
    }
    const internalApiOrigin = (rawUpstream || 'http://127.0.0.1:4000/api/v1').replace(
      /\/api\/v1\/?$/,
      '',
    );
    return [
      {
        source: '/api/v1/:path*',
        destination: `${internalApiOrigin}/api/v1/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/api/version',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, proxy-revalidate' },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [
          { key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=3600' },
        ],
      },
      {
        source: '/images/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), geolocation=()' },
          ...(process.env.NODE_ENV === 'production'
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=31536000; includeSubDomains',
                },
              ]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
