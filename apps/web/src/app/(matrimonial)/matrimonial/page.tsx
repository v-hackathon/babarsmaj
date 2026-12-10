'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Eye, Flag, Heart, PlusCircle } from 'lucide-react';
import { API_BASE, apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { MatrimonialPhotoImage } from '@/components/matrimonial/MatrimonialPhotoImage';
import { Badge, Button, Card, EmptyState, Input, Select } from '@/components/ui/primitives';
import { MatrimonialCardSkeleton, SearchLoader } from '@/components/loading';

export default function MatrimonialBrowsePage() {
  const { locale, toast, dict } = useApp();
  const qc = useQueryClient();
  const [filters, setFilters] = useState({
    profileFor: '',
    city: '',
    education: '',
    ageMin: '',
    ageMax: '',
  });

  const { data: myProfiles } = useQuery({
    queryKey: ['matrimonial-mine'],
    queryFn: () => apiFetch<Array<any>>('/matrimonial/me'),
  });

  const { data: browseData, isLoading, isFetching, error } = useQuery({
    queryKey: ['matrimonial-browse', filters],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (filters.profileFor) qs.set('profileFor', filters.profileFor);
      if (filters.city) qs.set('city', filters.city);
      if (filters.education) qs.set('education', filters.education);
      if (filters.ageMin) qs.set('ageMin', filters.ageMin);
      if (filters.ageMax) qs.set('ageMax', filters.ageMax);
      return apiFetch<{ items: Array<any> }>(`/matrimonial/profiles?${qs.toString()}`);
    },
  });

  async function handleExpressInterest(toProfileId: string) {
    const myApproved = myProfiles?.find((p) => p.status === 'APPROVED');
    if (!myApproved) {
      toast('You need an approved matrimonial profile before sending interest.', 'error');
      return;
    }
    try {
      await apiFetch('/matrimonial/interests', {
        method: 'POST',
        body: JSON.stringify({ fromProfileId: myApproved.id, toProfileId }),
      });
      toast('Interest sent respectfully!', 'success');
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not send interest', 'error');
    }
  }

  async function handleReport(profileId: string) {
    const reason = window.prompt('Reason for reporting this profile:');
    if (!reason) return;
    try {
      await apiFetch(`/matrimonial/profiles/${profileId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      toast('Report submitted to Matrimonial Committee.', 'info');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#101D35]">{dict.matrimonialShell.browse}</h2>
          <p className="text-xs text-[#475569]">
            Admin-verified bride &amp; groom profiles with family-first photo and contact privacy protection
          </p>
        </div>
        <Link href="/matrimonial/create">
          <Button size="sm" variant="gold">
            <PlusCircle className="h-4 w-4" /> {dict.matrimonialShell.createBiodata}
          </Button>
        </Link>
      </div>

      <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Select
          value={filters.profileFor}
          onChange={(e) => setFilters({ ...filters, profileFor: e.target.value })}
        >
          <option value="">Bride &amp; Groom</option>
          <option value="BRIDE">Bride</option>
          <option value="GROOM">Groom</option>
        </Select>
        <Input
          placeholder="City"
          value={filters.city}
          onChange={(e) => setFilters({ ...filters, city: e.target.value })}
        />
        <Input
          placeholder="Education"
          value={filters.education}
          onChange={(e) => setFilters({ ...filters, education: e.target.value })}
        />
        <Input
          type="number"
          placeholder="Min Age"
          value={filters.ageMin}
          onChange={(e) => setFilters({ ...filters, ageMin: e.target.value })}
        />
        <Input
          type="number"
          placeholder="Max Age"
          value={filters.ageMax}
          onChange={(e) => setFilters({ ...filters, ageMax: e.target.value })}
        />
      </Card>

      {error && (
        <Card className="p-5 border-amber-300 bg-amber-50 text-sm text-amber-900">
          {error instanceof Error ? error.message : 'Verification required to browse profiles.'}
        </Card>
      )}
      {isLoading && <MatrimonialCardSkeleton count={6} />}
      {!isLoading && isFetching && (
        <SearchLoader active label="Filtering verified profiles..." />
      )}
      {!isLoading && !error && (!browseData?.items || browseData.items.length === 0) && (
        <EmptyState title="No approved matrimonial profiles match your filters" />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {browseData?.items.map((p) => (
          <Card key={p.id} className="overflow-hidden flex flex-col justify-between">
            <div>
              <Link href={`/matrimonial/profiles/${p.id}`} className="block h-48 bg-[#101D35] relative overflow-hidden">
                <MatrimonialPhotoImage
                  src={p.primaryPhotoUrl}
                  alt={p.fullName}
                  fallbackText={p.fullName}
                  protectedLabel={p.photoShareConsent ? 'No Approved Photo' : 'Photo Protected'}
                  containerClassName="h-full w-full"
                  className="h-full w-full object-cover object-top"
                />
                <div className="absolute top-2.5 left-2.5 pointer-events-none">
                  <Badge tone="gold">{p.profileFor} • {p.profileCode}</Badge>
                </div>
                <div className="absolute top-2.5 right-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-bold text-[#101D35] pointer-events-none">
                  {p.age} yrs
                </div>
              </Link>

              <div className="p-4 space-y-1.5">
                <h3 className="text-base font-bold text-[#101D35] truncate">{p.fullName}</h3>
                <p className="text-xs font-medium text-[#17243A] truncate">
                  {p.education} • {p.occupation}
                </p>
                <p className="text-xs text-[#475569]">
                  {p.city}, {p.district}, {p.state}
                </p>
              </div>
            </div>

            <div className="px-4 pb-4 pt-2 border-t border-[#efeae0] flex flex-wrap items-center gap-1.5">
              <Link href={`/matrimonial/profiles/${p.id}`}>
                <Button size="sm" variant="primary">
                  <Eye className="h-3.5 w-3.5" /> View Profile
                </Button>
              </Link>
              <Button size="sm" variant="gold" onClick={() => handleExpressInterest(p.id)}>
                <Heart className="h-3.5 w-3.5" /> Send Interest
              </Button>
              <a
                href={`${API_BASE}/matrimonial/profiles/${p.id}/biodata-pdf?locale=${locale}`}
                target="_blank"
                rel="noreferrer"
              >
                <Button size="sm" variant="outline" aria-label="Download Biodata PDF">
                  <Download className="h-3.5 w-3.5" />
                </Button>
              </a>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => handleReport(p.id)}
                aria-label="Report"
                className="ml-auto"
              >
                <Flag className="h-3.5 w-3.5 text-red-700" />
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
