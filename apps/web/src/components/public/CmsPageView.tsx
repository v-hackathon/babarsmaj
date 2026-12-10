'use client';

import React, { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Breadcrumbs, Card } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { ErrorState, Skeleton } from '@/components/loading';
import { sanitizeClientHtml } from '@/components/cms/RichTextEditor';

export function CmsPageView({
  slug,
  fallbackTitle,
}: {
  slug: string;
  fallbackTitle: string;
}) {
  const { locale, dict } = useApp();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['cms-page', slug, locale],
    queryFn: () =>
      apiFetch<{
        slug: string;
        cityName?: string | null;
        translation: {
          title: string;
          subtitle?: string;
          bodyMarkdown: string;
          bodyHtml?: string | null;
          seoTitle?: string | null;
        };
      }>(`/cms/pages/${slug}?locale=${locale}`),
  });

  useEffect(() => {
    const seoTitle = data?.translation?.seoTitle || data?.translation?.title;
    if (seoTitle && typeof document !== 'undefined') {
      document.title = `${seoTitle} | Babar Community`;
    }
  }, [data]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
      <Breadcrumbs
        items={[
          { label: dict.nav.home, href: '/' },
          { label: data?.translation.title || fallbackTitle },
        ]}
      />
      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.brand.trustLabel}</Badge>}
        title={data?.translation.title || fallbackTitle}
        description={data?.translation.subtitle || dict.brand.tagline}
        visual={{
          category: 'leadership',
          alt: data?.translation.title || fallbackTitle,
          caption: data?.cityName ? `${data.cityName} Chapter` : dict.brand.name,
        }}
      />
      <Card className="p-6 sm:p-10">
        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : isError ? (
          <ErrorState title="Unable to load page content" onRetry={() => refetch()} />
        ) : (
          <>
            {data?.cityName && (
              <div className="mb-3">
                <Badge tone="gold">{data.cityName} Chapter</Badge>
              </div>
            )}
            {data?.translation.bodyHtml ? (
              <div
                className="prose prose-sm sm:prose-base max-w-none text-[#202938] leading-relaxed [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#101E38] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-[#23785B] [&_a]:underline [&_img]:rounded-xl [&_img]:my-3"
                dangerouslySetInnerHTML={{
                  __html: sanitizeClientHtml(data.translation.bodyHtml),
                }}
              />
            ) : (
              <div className="text-base text-[#202938] leading-relaxed whitespace-pre-line">
                {data?.translation.bodyMarkdown}
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
