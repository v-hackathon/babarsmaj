'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Award, Calendar, GraduationCap, MapPin } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { Badge, Breadcrumbs, Button, Card, EmptyState } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { ErrorState, EventCardSkeleton } from '@/components/loading';

export default function StudentsConventionPage() {
  const { locale, dict, user } = useApp();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['conventions'],
    queryFn: () => apiFetch<Array<any>>('/conventions'),
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.convention }]} />
      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.nav.educationMenu}</Badge>}
        icon={<GraduationCap className="h-7 w-7 text-[#D6AD4B]" />}
        title={dict.nav.convention}
        description="Annual student conventions honoring top academic achievers, hosting scholarship distribution ceremonies, youth leadership seminars, and providing digital QR entry passes."
        visual={{
          category: 'awards',
          alt: dict.nav.convention,
          caption: 'Student Award Ceremonies & Youth Conventions',
        }}
        actions={
          <>
            <Link href={user ? '/conventions' : '/login'}>
              <Button variant="gold">Register / My Passes</Button>
            </Link>
            <Link href="/gallery">
              <Button variant="outlineDark">
                <Award className="h-4 w-4" /> Award Photos &amp; Gallery
              </Button>
            </Link>
          </>
        }
      />

      {isLoading && <EventCardSkeleton count={2} />}
      {isError && <ErrorState title="Unable to load conventions" onRetry={() => refetch()} />}
      {!isLoading && !isError && (!data || data.length === 0) && (
        <EmptyState title="No conventions published yet" />
      )}

      <div className="space-y-6">
        {data?.map((conv) => (
          <Card key={conv.id} className="p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge tone="gold">Convention {conv.year}</Badge>
              <span className="text-sm font-medium text-[#28745B]">
                Fee: {Number(conv.registrationFee) === 0 ? 'Free' : `₹${conv.registrationFee}`}
              </span>
            </div>
            <h2 className="mt-3 text-2xl font-bold text-[#101D35]">
              {pickLocalizedField(conv, 'title', locale)}
            </h2>
            <p className="mt-2 text-[#202938]">{pickLocalizedField(conv, 'description', locale)}</p>
            <div className="mt-4 flex flex-wrap gap-6 text-sm text-[#475569]">
              <span className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#101D35]" /> {conv.venue}, {conv.city}
              </span>
              <span className="flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#101D35]" /> {new Date(conv.startDate).toLocaleDateString()}
              </span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
