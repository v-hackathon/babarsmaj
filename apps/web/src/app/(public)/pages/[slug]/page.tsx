'use client';

import { useParams } from 'next/navigation';
import { CmsPageView } from '@/components/public/CmsPageView';

export default function DynamicCmsCustomPage() {
  const { slug } = useParams<{ slug: string }>();
  const readableFallback = slug
    ? slug
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
    : 'Community Page';
  return <CmsPageView slug={slug} fallbackTitle={readableFallback} />;
}
