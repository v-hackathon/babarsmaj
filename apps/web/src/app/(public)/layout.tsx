import React from 'react';
import type { Metadata } from 'next';
import { CmsFooterConfig, CmsNavigationConfig, CmsSeoConfig } from '@babar/shared-types';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { resolveApiBase } from '@/lib/api';

interface PublicSiteConfig {
  navigation?: CmsNavigationConfig;
  footer?: CmsFooterConfig;
  seo?: CmsSeoConfig;
}

async function fetchPublicSiteConfig(): Promise<PublicSiteConfig | undefined> {
  const apiBase = resolveApiBase();
  if (!apiBase || !/^https?:\/\//i.test(apiBase)) return undefined;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${apiBase}/cms/site-config`, {
      next: { revalidate: 60 },
      signal: controller.signal,
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as { data?: PublicSiteConfig } | PublicSiteConfig;
    return 'data' in json && json.data ? json.data : (json as PublicSiteConfig);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const siteConfig = await fetchPublicSiteConfig();
  const seo = siteConfig?.seo;
  if (!seo) return {};
  return {
    title: {
      default: seo.defaultTitle || 'Babar Community — One Community. One Family. One Digital Platform.',
      template: seo.titleTemplate || '%s | Babar Community',
    },
    description: seo.defaultDescription,
    keywords: seo.defaultKeywords
      ? seo.defaultKeywords.split(',').map((k) => k.trim()).filter(Boolean)
      : undefined,
    robots: {
      index: seo.robotsAllowIndex !== false,
      follow: seo.robotsAllowIndex !== false,
    },
    openGraph: {
      title: seo.defaultTitle,
      description: seo.defaultDescription,
      images: seo.defaultOgImageUrl ? [seo.defaultOgImageUrl] : ['/images/babar-community-logo.jpg'],
    },
  };
}

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const siteConfig = await fetchPublicSiteConfig();

  return (
    <div className="min-h-screen flex flex-col mobile-page-pad">
      <SiteHeader initialSiteConfig={siteConfig} />
      <main className="flex-1">{children}</main>
      <SiteFooter initialSiteConfig={siteConfig} />
    </div>
  );
}
