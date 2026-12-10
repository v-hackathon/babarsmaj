'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, MapPin, Megaphone } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { sanitizeClientHtml } from '@/components/cms/RichTextEditor';
import { Badge, Breadcrumbs, Card, EmptyState, Select } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { CardSkeleton, ErrorState } from '@/components/loading';

const CATEGORIES = [
  { key: 'ALL', label: 'All Updates' },
  { key: 'NEWS', label: 'News' },
  { key: 'ANNOUNCEMENT', label: 'Announcements' },
  { key: 'ARTICLE', label: 'Articles' },
  { key: 'SUCCESS_STORY', label: 'Success Stories' },
  { key: 'COMMUNITY_UPDATE', label: 'Community Updates' },
  { key: 'NOTICE', label: 'Notices' },
];

export default function PublicNewsPage() {
  const { locale, dict } = useApp();
  const [category, setCategory] = useState('ALL');
  const [cityId, setCityId] = useState('ALL');

  const { data: cities } = useQuery({
    queryKey: ['public-cities-news'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/cities/public'),
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-announcements', category, cityId],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (category !== 'ALL') qs.set('category', category);
      if (cityId !== 'ALL') qs.set('cityId', cityId);
      return apiFetch<Array<any>>(`/cms/announcements?${qs.toString()}`);
    },
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.news }]} />

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.brand.trustLabel}</Badge>}
        icon={<Megaphone className="h-7 w-7 text-[#D6AD4B]" />}
        title={dict.nav.news}
        description={dict.home.newsTitle}
        visual={{
          category: 'gathering',
          alt: dict.nav.news,
          caption: dict.brand.tagline,
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                category === c.key
                  ? 'bg-[#101E38] text-[#D6AD4B]'
                  : 'bg-white border border-[#e5dfd0] text-[#334155] hover:bg-[#FDFCF9]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <Select
          aria-label="Filter news by city"
          className="w-full sm:w-52"
          value={cityId}
          onChange={(e) => setCityId(e.target.value)}
        >
          <option value="ALL">All Cities &amp; Platform-Wide</option>
          <option value="GLOBAL">Platform-Wide Only</option>
          {(cities || []).map((c) => (
            <option key={c.id} value={c.id}>
              City: {c.name}
            </option>
          ))}
        </Select>
      </div>

      {isLoading && (
        <div className="space-y-4">
          <CardSkeleton hasImage={false} hasButton={false} lines={3} />
          <CardSkeleton hasImage={false} hasButton={false} lines={2} />
        </div>
      )}
      {isError && <ErrorState title="Unable to load announcements" onRetry={() => refetch()} />}
      {!isLoading && !isError && (!data || data.length === 0) && (
        <EmptyState title="No announcements published for this selection" />
      )}

      <div className="space-y-4">
        {data?.map((ann) => {
          const body = pickLocalizedField(ann, 'body', locale) || '';
          const looksLikeHtml = /<[a-z][\s\S]*>/i.test(body);
          return (
            <Card key={ann.id} className="p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="gold">{ann.category}</Badge>
                  {ann.cityName ? (
                    <Badge tone="green">
                      <MapPin className="h-3 w-3 mr-1 inline" />
                      {ann.cityName}
                    </Badge>
                  ) : (
                    <Badge tone="navy">Platform-Wide</Badge>
                  )}
                </div>
                <span className="text-xs text-[#475569]">
                  {ann.publishedAt ? new Date(ann.publishedAt).toLocaleDateString('en-IN') : ''}
                </span>
              </div>

              <h2 className="text-xl font-bold text-[#101D35]">
                {pickLocalizedField(ann, 'title', locale)}
              </h2>

              {ann.imageUrl && (
                <img
                  src={ann.imageUrl}
                  alt={pickLocalizedField(ann, 'title', locale)}
                  className="w-full max-h-72 object-cover rounded-xl border border-[#e5dfd0]"
                />
              )}

              {looksLikeHtml ? (
                <div
                  className="prose prose-sm max-w-none text-[#202938] leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: sanitizeClientHtml(body) }}
                />
              ) : (
                <p className="text-base text-[#202938] leading-relaxed whitespace-pre-line">
                  {body}
                </p>
              )}

              {ann.documentUrl && (
                <div className="pt-1">
                  <a
                    href={ann.documentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6cfc0] bg-[#FDFCF9] px-3 py-1.5 text-xs font-semibold text-[#101D35] hover:border-[#D6AA48]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#237A5B]" />
                    Download Circular: {ann.documentName || 'Attachment'}
                  </a>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
