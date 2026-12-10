import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : 'http://localhost:3000');
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/about',
          '/leadership',
          '/community-directory',
          '/matrimonial-info',
          '/students-education',
          '/students-convention',
          '/scholarships',
          '/jobs',
          '/careers',
          '/members-directory',
          '/welfare',
          '/blood-donors',
          '/events',
          '/news',
          '/gallery',
          '/live',
          '/contact',
          '/faq',
          '/privacy-policy',
          '/terms',
          '/offline',
        ],
        disallow: [
          '/dashboard',
          '/admin',
          '/matrimonial',
          '/profile',
          '/family',
          '/notifications',
          '/donations-portal',
          '/account',
          '/login',
          '/register',
          '/forgot-password',
          '/error',
          '/maintenance',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
