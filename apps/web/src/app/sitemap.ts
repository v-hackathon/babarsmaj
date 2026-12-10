import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : 'http://localhost:3000');
  const routes = [
    '',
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
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: route === '' ? 1 : 0.7,
  }));
}
