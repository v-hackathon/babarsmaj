'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Heart, Lock } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Breadcrumbs, Button, Card } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { sanitizeClientHtml } from '@/components/cms/RichTextEditor';

export default function MatrimonialInfoPage() {
  const { locale, dict, user } = useApp();
  const { data: cmsMat } = useQuery({
    queryKey: ['cms-page', 'matrimonial-info', locale],
    queryFn: () => apiFetch<any>(`/cms/pages/matrimonial-info?locale=${locale}`).catch(() => null),
  });

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.matrimonial }]} />
      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.brand.trustLabel}</Badge>}
        icon={<Heart className="h-7 w-7 text-[#D6AD4B]" />}
        title={cmsMat?.translation?.title || dict.nav.matrimonial}
        description={
          <>
            <p>
              {cmsMat?.translation?.subtitle ||
                'A dignified, verified matrimonial platform built exclusively for verified Babar Community families. Profiles are never publicly indexed, and personal contact details are shared only after mutual interest acceptance and explicit consent.'}
            </p>
            {cmsMat?.translation?.bodyHtml ? (
              <div
                className="mt-3 prose prose-sm prose-invert max-w-none text-slate-200"
                dangerouslySetInnerHTML={{ __html: sanitizeClientHtml(cmsMat.translation.bodyHtml) }}
              />
            ) : (
              cmsMat?.translation?.bodyMarkdown && (
                <p className="mt-2 text-xs text-slate-200 max-w-2xl whitespace-pre-line">
                  {cmsMat.translation.bodyMarkdown}
                </p>
              )
            )}
          </>
        }
        visual={{
          category: 'matrimonial',
          alt: dict.nav.matrimonial,
          caption: 'Privacy-First Samaj Matrimonial & Biodata PDF',
        }}
        actions={
          <>
            <Link href={user ? '/matrimonial' : '/register'}>
              <Button variant="gold">{user ? 'Open Matrimonial Portal' : 'Register as Member'}</Button>
            </Link>
            <Link href="/privacy-policy">
              <Button variant="outlineDark">
                {dict.nav.privacy}
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-[#28745B]" /> Eligibility &amp; Verification
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-[#202938] list-disc pl-5">
            <li>Applicant must be a verified adult Babar Community member (18+ years for Bride, 21+ years for Groom).</li>
            <li>Minors are strictly prohibited from creating matrimonial profiles.</li>
            <li>All profiles and photos undergo Matrimonial Committee moderation before visibility.</li>
          </ul>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
            <Lock className="h-5 w-5 text-[#D6AA48]" /> Privacy &amp; Safeguards
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-[#202938] list-disc pl-5">
            <li>Matrimonial profiles are blocked from search engines and anonymous visitors.</li>
            <li>Every profile view is recorded in confidential access logs.</li>
            <li>Downloadable marriage biodata PDFs in Gujarati, Hindi, and English.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
