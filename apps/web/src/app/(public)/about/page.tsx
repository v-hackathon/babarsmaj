'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, History, Info, ShieldCheck, Target, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Breadcrumbs, Button, Card, Skeleton } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { sanitizeClientHtml } from '@/components/cms/RichTextEditor';

type CmsPagePayload = {
  slug: string;
  cityName?: string | null;
  translation: {
    title: string;
    subtitle?: string | null;
    bodyMarkdown: string;
    bodyHtml?: string | null;
  };
};

function SectionBody({
  page,
  fallbackMarkdown,
}: {
  page?: CmsPagePayload;
  fallbackMarkdown: string;
}) {
  if (page?.translation?.bodyHtml) {
    return (
      <div
        className="prose prose-sm sm:prose-base max-w-none text-[#202938] leading-relaxed [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#101D35] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-[#237A5B] [&_a]:underline"
        dangerouslySetInnerHTML={{
          __html: sanitizeClientHtml(page.translation.bodyHtml),
        }}
      />
    );
  }
  return (
    <div className="text-sm sm:text-base text-[#202938] leading-relaxed whitespace-pre-line">
      {page?.translation?.bodyMarkdown || fallbackMarkdown}
    </div>
  );
}

export default function AboutOurCommunityPage() {
  const { locale, dict } = useApp();

  const { data: sections, isLoading } = useQuery({
    queryKey: ['about-unified-cms', locale],
    queryFn: async () => {
      const slugs = ['about', 'history', 'mission-vision', 'community-rules'] as const;
      const results = await Promise.all(
        slugs.map((slug) =>
          apiFetch<CmsPagePayload>(`/cms/pages/${slug}?locale=${locale}`).catch(() => null),
        ),
      );
      return {
        about: results[0] || undefined,
        history: results[1] || undefined,
        missionVision: results[2] || undefined,
        rules: results[3] || undefined,
      };
    },
  });

  const navPills = useMemo(
    () => [
      { href: '#introduction', label: dict.nav.communityInfo },
      { href: '#history', label: dict.nav.history },
      { href: '#mission-vision', label: dict.nav.mission },
      { href: '#rules', label: 'Community Rules' },
    ],
    [dict],
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-8">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.aboutCommunity }]} />

      {/* Header Hero Banner */}
      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.brand.trustLabel}</Badge>}
        title={sections?.about?.translation?.title || dict.nav.aboutCommunity}
        description={sections?.about?.translation?.subtitle || dict.brand.subTagline}
        visual={{
          category: 'culture',
          alt: sections?.about?.translation?.title || dict.nav.aboutCommunity,
          caption: dict.brand.tagline,
        }}
        actions={
          <div className="w-full space-y-4">
            <div className="flex flex-wrap gap-2">
              <Link href="/leadership">
                <Button variant="gold" size="sm">
                  <Users className="h-4 w-4" /> {dict.nav.leadership}
                </Button>
              </Link>
              <Link href="/community-directory">
                <Button variant="outlineDark" size="sm">
                  {dict.nav.communityDirectory}
                </Button>
              </Link>
            </div>
            <div className="flex flex-wrap gap-2 pt-3 border-t border-white/15">
              {navPills.map((pill) => (
                <a
                  key={pill.href}
                  href={pill.href}
                  className="rounded-full bg-white/10 hover:bg-[#D6AD4B] hover:text-[#101E38] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors"
                >
                  {pill.label}
                </a>
              ))}
            </div>
          </div>
        }
      />

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. Community Introduction & Information */}
          <Card id="introduction" className="p-6 sm:p-8 space-y-3 scroll-mt-24">
            <h2 className="text-xl sm:text-2xl font-bold text-[#111D35] flex items-center gap-2">
              <Info className="h-5 w-5 text-[#D6AA48]" />
              {sections?.about?.translation?.title || dict.nav.communityInfo}
            </h2>
            {sections?.about?.translation?.subtitle && (
              <p className="text-sm font-medium text-[#1A5C46]">{sections.about.translation.subtitle}</p>
            )}
            <SectionBody
              page={sections?.about}
              fallbackMarkdown="Babar Community brings together families across cities and villages into one trusted, transparent digital home for education, social welfare, matrimonial connections, career development, and cultural unity."
            />
          </Card>

          {/* 2. Community History */}
          <Card id="history" className="p-6 sm:p-8 space-y-3 scroll-mt-24">
            <h2 className="text-xl sm:text-2xl font-bold text-[#111D35] flex items-center gap-2">
              <History className="h-5 w-5 text-[#D6AA48]" />
              {sections?.history?.translation?.title || dict.nav.history}
            </h2>
            {sections?.history?.translation?.subtitle && (
              <p className="text-sm font-medium text-[#1A5C46]">{sections.history.translation.subtitle}</p>
            )}
            <SectionBody
              page={sections?.history}
              fallbackMarkdown="Our community history reflects decades of mutual support, cultural values, education, and social unity across Gujarat and global chapters."
            />
          </Card>

          {/* 3. Mission & Vision */}
          <Card id="mission-vision" className="p-6 sm:p-8 space-y-3 scroll-mt-24">
            <h2 className="text-xl sm:text-2xl font-bold text-[#111D35] flex items-center gap-2">
              <Target className="h-5 w-5 text-[#1A5C46]" />
              {sections?.missionVision?.translation?.title || dict.nav.mission}
            </h2>
            {sections?.missionVision?.translation?.subtitle && (
              <p className="text-sm font-medium text-[#1A5C46]">{sections.missionVision.translation.subtitle}</p>
            )}
            <SectionBody
              page={sections?.missionVision}
              fallbackMarkdown="Our mission is to empower Babar Community families through educational scholarships, ethical matrimonial connections, career mentorship, confidential emergency welfare aid, and accountable city chapters."
            />
          </Card>

          {/* 4. Community Information & Guidelines */}
          <Card id="rules" className="p-6 sm:p-8 space-y-3 scroll-mt-24">
            <h2 className="text-xl sm:text-2xl font-bold text-[#111D35] flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#111D35]" />
              {sections?.rules?.translation?.title || 'Community Rules & Information'}
            </h2>
            {sections?.rules?.translation?.subtitle && (
              <p className="text-sm font-medium text-[#1A5C46]">{sections.rules.translation.subtitle}</p>
            )}
            <SectionBody
              page={sections?.rules}
              fallbackMarkdown="All community members participate with mutual respect, authentic profile details, privacy consideration, and constructive engagement."
            />
            <div className="pt-3 border-t border-[#efeae0] flex flex-wrap gap-3">
              <Link href="/faq">
                <Button size="sm" variant="outline">
                  <BookOpen className="h-4 w-4" /> {dict.nav.faq}
                </Button>
              </Link>
              <Link href="/contact">
                <Button size="sm" variant="secondary">
                  {dict.nav.contact}
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
