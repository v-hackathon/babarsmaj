'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Droplets, ShieldAlert } from 'lucide-react';
import { BLOOD_GROUP_LABELS, BloodGroup } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Breadcrumbs, Button, Card, EmptyState, Input, Select } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { CardSkeleton, ErrorState, SearchLoader } from '@/components/loading';

export default function PublicBloodDonorsPage() {
  const { dict, user } = useApp();
  const [bloodGroup, setBloodGroup] = useState('');
  const [city, setCity] = useState('');

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ['blood-summary', bloodGroup, city],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (bloodGroup) qs.set('bloodGroup', bloodGroup);
      if (city) qs.set('city', city);
      return apiFetch<Array<{ bloodGroup: BloodGroup; city: string; availableDonorCount: number }>>(
        `/blood-donors/summary?${qs.toString()}`,
      );
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.bloodDonors }]} />

      <div className="flex flex-wrap gap-2">
        <Link href="/welfare">
          <Button size="sm" variant="outline">{dict.nav.welfare}</Button>
        </Link>
        <Link href="/blood-donors">
          <Button size="sm" variant="primary">
            <Droplets className="h-4 w-4" /> {dict.nav.bloodDonors}
          </Button>
        </Link>
      </div>

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.nav.welfareMenu}</Badge>}
        icon={<Droplets className="h-7 w-7 text-red-400" />}
        title={dict.nav.bloodDonors}
        description="Consent-based emergency donor directory. Donor phone numbers are never publicly listed; verified members submit emergency blood requests to notify matching verified donors."
        visual={{
          category: 'blood',
          alt: dict.nav.bloodDonors,
          caption: 'Verified Voluntary Blood Donor Network',
        }}
        actions={
          <Link href={user ? '/blood-donors-portal' : '/login'}>
            <Button variant="gold">Register as Donor / Emergency Request</Button>
          </Link>
        }
      />

      <Card className="p-4 space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)}>
            <option value="">All Blood Groups</option>
            {Object.entries(BLOOD_GROUP_LABELS).map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </Select>
          <Input placeholder="Filter by city..." value={city} onChange={(e) => setCity(e.target.value)} />
        </div>
        <SearchLoader active={isFetching && !isLoading} label="Updating donor summary..." />
      </Card>

      {isLoading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <CardSkeleton key={i} hasImage={false} hasButton={false} lines={2} />
          ))}
        </div>
      )}
      {isError && <ErrorState title="Unable to load blood donor summary" onRetry={() => refetch()} />}
      {!isLoading && !isError && (!data || data.length === 0) && (
        <EmptyState title="No consenting donors registered in this filter yet" description="Verified members can register as volunteer blood donors from the Blood Donor Portal." />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {data?.map((row, idx) => (
          <Card key={idx} className="p-5">
            <Badge tone="red">{BLOOD_GROUP_LABELS[row.bloodGroup]}</Badge>
            <div className="mt-3 text-2xl font-bold text-[#101D35]">{row.availableDonorCount}</div>
            <div className="text-sm text-[#475569]">Available donors in {row.city}</div>
          </Card>
        ))}
      </div>

      <Card className="p-5 bg-[#F7F6F2] flex items-center gap-3">
        <ShieldAlert className="h-5 w-5 text-[#101D35] shrink-0" />
        <span className="text-sm text-[#202938]">
          Need urgent blood? Sign in as a verified member to submit an emergency blood request and alert matching consenting donors in your city.
        </span>
      </Card>
    </div>
  );
}
