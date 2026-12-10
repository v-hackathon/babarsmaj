'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Award, CheckCircle2, FileCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { Badge, Breadcrumbs, Button, Card, EmptyState } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { CardSkeleton, ErrorState } from '@/components/loading';

export default function PublicScholarshipsPage() {
  const { locale, dict, user } = useApp();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-scholarships'],
    queryFn: () => apiFetch<Array<any>>('/scholarships'),
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.scholarships }]} />
      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.nav.educationMenu}</Badge>}
        icon={<Award className="h-7 w-7 text-[#D6AD4B]" />}
        title={dict.nav.scholarships}
        description="Merit and need-based community education scholarships with confidential document upload, transparent tracking, and Education Committee approval."
        visual={{
          category: 'scholarship',
          alt: dict.nav.scholarships,
          caption: 'Student Education Grants & Merit Aid',
        }}
        actions={
          <>
            <Link href={user ? '/scholarships-portal' : '/login'}>
              <Button variant="gold">Apply / Track Applications</Button>
            </Link>
            <Link href="/students-education">
              <Button variant="outlineDark">{dict.nav.students}</Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5 bg-white flex items-start gap-3">
          <CheckCircle2 className="h-5 w-5 text-[#23785B] shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-bold text-[#101E38]">Eligibility &amp; Merit Review</div>
            <p className="text-xs text-[#475569] mt-1">
              Open to verified Babar Samaj students enrolled in secondary, higher secondary, undergraduate, or postgraduate studies.
            </p>
          </div>
        </Card>
        <Card className="p-5 bg-white flex items-start gap-3">
          <FileCheck className="h-5 w-5 text-[#D6AD4B] shrink-0 mt-0.5" />
          <div className="text-sm">
            <div className="font-bold text-[#101E38]">Confidential Document Handling</div>
            <p className="text-xs text-[#475569] mt-1">
              Academic marksheets and family income proofs uploaded during application remain accessible only to authorized reviewers.
            </p>
          </div>
        </Card>
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <CardSkeleton hasImage={false} lines={3} />
          <CardSkeleton hasImage={false} lines={3} />
        </div>
      )}
      {isError && (
        <ErrorState
          title="Unable to load scholarships"
          onRetry={() => refetch()}
        />
      )}
      {!isLoading && !isError && (!data || data.length === 0) && (
        <EmptyState title="No active scholarships right now" />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {data?.map((s) => (
          <Card key={s.id} className="p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <Badge tone="green">{s.academicYear}</Badge>
                <span className="text-sm font-bold text-[#101D35]">₹{Number(s.amountPerStudent).toLocaleString('en-IN')} / student</span>
              </div>
              <h2 className="mt-3 text-xl font-bold text-[#101D35] flex items-center gap-2">
                <Award className="h-5 w-5 text-[#D6A84B]" />
                {pickLocalizedField(s, 'title', locale)}
              </h2>
              <p className="mt-2 text-sm text-[#202938]">{pickLocalizedField(s, 'description', locale)}</p>
              <p className="mt-3 text-xs text-[#475569]"><strong>Eligibility:</strong> {s.eligibility}</p>
            </div>
            <div className="mt-5 pt-4 border-t border-[#efeae0] flex items-center justify-between">
              <span className="text-xs text-[#475569]">Deadline: {new Date(s.deadline).toLocaleDateString()}</span>
              <Link href={user ? '/scholarships-portal' : '/login'}>
                <Button size="sm" variant="gold">Apply Online</Button>
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
