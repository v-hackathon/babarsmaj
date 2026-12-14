import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { normalizeLocale } from '@/lib/i18n';
import { resolveApiBase } from '@/lib/api';
import { HomeClient } from '@/components/home/HomeClient';
import { HomepagePayload } from '@/components/home/HomepageTypes';

export const revalidate = 30;

export const metadata: Metadata = {
  title: 'Babar Community — One Community. One Family. One Digital Platform.',
  description:
    'Official Babar Community digital platform for verified members, families, matrimonial guidance, student scholarships, careers, events, city-wise administration, and social welfare.',
  alternates: { canonical: '/' },
};

async function fetchInitialHomepage(locale: string): Promise<HomepagePayload | undefined> {
  const apiBase = resolveApiBase();
  if (!apiBase || !/^https?:\/\//i.test(apiBase)) return undefined;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${apiBase}/cms/homepage?locale=${encodeURIComponent(locale)}`, {
      next: { revalidate: 30 },
      signal: controller.signal,
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as { data?: HomepagePayload } | HomepagePayload;
    return 'data' in json && json.data ? json.data : (json as HomepagePayload);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export default async function HomePage() {
  const cookieStore = await cookies();
  const initialLocale = normalizeLocale(cookieStore.get('bc_locale')?.value);
  const initialData = await fetchInitialHomepage(initialLocale);

  const siteUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : 'http://localhost:3000');
  const orgJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Babar Community',
    url: siteUrl,
    logo: `${siteUrl}/images/babar-community-logo.jpg`,
    description:
      'Official unified digital platform connecting Babar Community members, families, scholarships, careers, events, and social welfare.',
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
      />
      <HomeClient initialData={initialData} initialLocale={initialLocale} />
    </>
  );
}
