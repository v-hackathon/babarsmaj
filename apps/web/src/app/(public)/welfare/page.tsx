'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Droplets, HeartHandshake, Shield } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Breadcrumbs, Button, Card } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { sanitizeClientHtml } from '@/components/cms/RichTextEditor';

export default function PublicWelfarePage() {
  const { locale, dict, user } = useApp();
  const { data: cmsWelfare } = useQuery({
    queryKey: ['cms-page', 'welfare', locale],
    queryFn: () => apiFetch<any>(`/cms/pages/welfare?locale=${locale}`).catch(() => null),
  });

  const categories = [
    { title: 'Medical Assistance', desc: 'Confidential support for urgent medical treatments, surgeries, and hospitalization.' },
    { title: 'Financial & Emergency Aid', desc: 'Dignified short-term financial relief during family emergencies or crises.' },
    { title: 'Senior Citizen Support', desc: 'Dedicated assistance and care programs for elderly community members.' },
    { title: 'Education & Family Support', desc: 'School/college fee support and family welfare guidance.' },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-8">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.welfare }]} />

      {/* Welfare Hub Section Switcher */}
      <div className="flex flex-wrap gap-2">
        <Link href="/welfare">
          <Button size="sm" variant="primary">
            <HeartHandshake className="h-4 w-4" /> {dict.nav.welfare}
          </Button>
        </Link>
        <Link href="/blood-donors">
          <Button size="sm" variant="outline">
            <Droplets className="h-4 w-4 text-red-700" /> {dict.nav.bloodDonors}
          </Button>
        </Link>
      </div>

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.nav.welfareMenu}</Badge>}
        icon={<HeartHandshake className="h-7 w-7 text-[#D6AD4B]" />}
        title={cmsWelfare?.translation?.title || dict.nav.welfare}
        description={
          <>
            <p>
              {cmsWelfare?.translation?.subtitle ||
                'Every welfare application is assigned a tracking ID and reviewed confidentially by authorized Welfare Committee staff. Beneficiary names, medical records, and financial circumstances are never published publicly.'}
            </p>
            {cmsWelfare?.translation?.bodyHtml ? (
              <div
                className="mt-3 prose prose-sm prose-invert max-w-none text-slate-200"
                dangerouslySetInnerHTML={{ __html: sanitizeClientHtml(cmsWelfare.translation.bodyHtml) }}
              />
            ) : (
              cmsWelfare?.translation?.bodyMarkdown && (
                <p className="mt-2 text-xs text-slate-200 max-w-2xl whitespace-pre-line">
                  {cmsWelfare.translation.bodyMarkdown}
                </p>
              )
            )}
          </>
        }
        visual={{
          category: 'welfare',
          alt: dict.nav.welfare,
          caption: 'Confidential Medical, Financial & Senior Aid',
        }}
        actions={
          <>
            <Link href={user ? '/welfare-portal' : '/login'}>
              <Button variant="gold">Submit or Track Welfare Request</Button>
            </Link>
            <Link href="/blood-donors">
              <Button variant="outlineDark">
                <Droplets className="h-4 w-4 text-red-400" /> {dict.nav.bloodDonors}
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {categories.map((c) => (
          <Card key={c.title} className="p-6">
            <h2 className="text-lg font-bold text-[#101D35]">{c.title}</h2>
            <p className="mt-2 text-sm text-[#475569]">{c.desc}</p>
          </Card>
        ))}
      </div>

      <Card className="p-5 border-[#28745B] bg-[#28745B]/5 flex items-start gap-3">
        <Shield className="h-5 w-5 text-[#28745B] shrink-0 mt-0.5" />
        <p className="text-sm text-[#202938]">
          <strong>Confidential City-Scoped Review:</strong> Draft → Submitted → Under Review → Additional Info → Committee Approval → Disbursement → Final Report.
        </p>
      </Card>
    </div>
  );
}
