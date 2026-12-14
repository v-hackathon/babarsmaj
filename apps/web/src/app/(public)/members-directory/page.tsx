'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Briefcase, CheckCircle2, Mail, MapPin, Phone, Shield, Users, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Breadcrumbs, Button, Card, EmptyState, Input, Pagination } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { ErrorState, ProfileSkeleton, SearchLoader } from '@/components/loading';

type DirectoryMember = {
  id: string;
  memberNumber: string;
  fullName: string;
  nativeVillage?: string | null;
  verificationStatus: string;
  occupation?: string | null;
  city?: string | null;
  district?: string | null;
  state?: string | null;
  photoUrl?: string | null;
  mobileNumber?: string | null;
  email?: string | null;
};

type PublicCityOption = {
  id: string;
  code: string;
  name: string;
};

function DefaultMemberAvatar() {
  return (
    <div
      className="h-14 w-14 rounded-2xl bg-[#111D35] border-2 border-[#D6AA48] flex items-center justify-center shrink-0 overflow-hidden"
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="h-11 w-11 text-[#D6AA48]" fill="none">
        <circle cx="32" cy="24" r="11" fill="currentColor" opacity="0.9" />
        <path
          d="M14 54c1.5-10 9-16 18-16s16.5 6 18 16"
          fill="currentColor"
          opacity="0.85"
        />
      </svg>
    </div>
  );
}

function MembersDirectoryContent() {
  const { dict } = useApp();
  const searchParams = useSearchParams();
  const cityParam = searchParams.get('city') || '';

  const [search, setSearch] = useState('');
  const [city, setCity] = useState(cityParam);
  const [village, setVillage] = useState('');
  const [occupation, setOccupation] = useState('');
  const [page, setPage] = useState(1);
  const [selectedMember, setSelectedMember] = useState<DirectoryMember | null>(null);

  useEffect(() => {
    setCity(cityParam);
    setPage(1);
  }, [cityParam]);

  const { data: publicCities } = useQuery({
    queryKey: ['public-cities-directory'],
    queryFn: () => apiFetch<PublicCityOption[]>('/cities/public'),
  });

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ['public-directory', search, city, village, occupation, page],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '18' });
      if (search) qs.set('search', search);
      if (city) qs.set('city', city);
      if (village) qs.set('village', village);
      if (occupation) qs.set('occupation', occupation);
      return apiFetch<{ items: DirectoryMember[]; meta: { page: number; totalPages: number } }>(
        `/members/directory?${qs.toString()}`,
      );
    },
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.members }]} />

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.brand.trustLabel}</Badge>}
        icon={<Users className="h-7 w-7 text-[#D6AD4B]" />}
        title={city ? `${city} — ${dict.nav.members}` : dict.nav.members}
        description="Verified Babar Community members who opted into directory visibility. Contact fields strictly honor each member's privacy preferences."
        visual={{
          category: 'gathering',
          alt: dict.nav.members,
          caption: 'Privacy-Controlled Verified Directory',
        }}
      />

      {/* City Quick Filter Pills */}
      {publicCities && publicCities.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap">
          <button
            type="button"
            onClick={() => {
              setCity('');
              setPage(1);
            }}
            className={`min-h-[42px] shrink-0 px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              !city
                ? 'bg-[#111D35] text-white'
                : 'bg-white border border-[#e5dfd0] text-[#111D35] hover:border-[#D6AA48]'
            }`}
          >
            All Cities
          </button>
          {publicCities.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCity(c.name);
                setPage(1);
              }}
              className={`min-h-[42px] shrink-0 px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                city.toLowerCase() === c.name.toLowerCase()
                  ? 'bg-[#111D35] text-white'
                  : 'bg-white border border-[#e5dfd0] text-[#111D35] hover:border-[#D6AA48]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      <Card className="p-4 space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Input
            placeholder="Search name or member ID..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Filter by city..."
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Filter by profession..."
            value={occupation}
            onChange={(e) => {
              setOccupation(e.target.value);
              setPage(1);
            }}
          />
          <Input
            placeholder="Filter by native village..."
            value={village}
            onChange={(e) => {
              setVillage(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <SearchLoader active={isFetching && !isLoading} label="Searching members..." />
      </Card>

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <ProfileSkeleton key={i} />
          ))}
        </div>
      )}
      {isError && (
        <ErrorState title="Unable to load members directory" onRetry={() => refetch()} />
      )}
      {!isLoading && !isError && (!data?.items || data.items.length === 0) && (
        <EmptyState
          title="No opted-in directory profiles match your search"
          description="Members can enable directory visibility in their Profile & Privacy settings."
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {data?.items.map((m) => (
          <Card key={m.id} className="p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3.5">
              {m.photoUrl ? (
                <img
                  src={m.photoUrl}
                  alt={m.fullName}
                  className="h-14 w-14 rounded-2xl object-cover border-2 border-[#D6AA48] shrink-0"
                />
              ) : (
                <DefaultMemberAvatar />
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="green">
                    <CheckCircle2 className="h-3 w-3 inline mr-1" />
                    {m.verificationStatus}
                  </Badge>
                  <Badge tone="navy">{m.memberNumber}</Badge>
                </div>
                <h2 className="font-bold text-[#101D35] truncate">{m.fullName}</h2>
                {m.occupation && (
                  <p className="text-xs font-semibold text-[#237A5B] flex items-center gap-1">
                    <Briefcase className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{m.occupation}</span>
                  </p>
                )}
                <p className="text-xs text-[#475569] flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D6AA48]" />
                  <span className="truncate">
                    {[m.city, m.state, m.nativeVillage].filter(Boolean).join(' • ') ||
                      'Location private'}
                  </span>
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#f1ecdf] text-xs text-[#475569] space-y-1">
              {m.mobileNumber || m.email ? (
                <>
                  {m.mobileNumber && (
                    <div className="flex items-center gap-1.5 text-[#17243A]">
                      <Phone className="h-3.5 w-3.5 text-[#237A5B]" />
                      <span>{m.mobileNumber}</span>
                    </div>
                  )}
                  {m.email && (
                    <div className="flex items-center gap-1.5 text-[#17243A] truncate">
                      <Mail className="h-3.5 w-3.5 text-[#237A5B]" />
                      <span className="truncate">{m.email}</span>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[#475569]">
                  <span className="flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-[#D6AD4B]" />
                    <span>Contact details protected by member privacy</span>
                  </span>
                  <Button size="sm" variant="outline" onClick={() => setSelectedMember(m)}>
                    Profile
                  </Button>
                </div>
              )}
            </div>
          </Card>
        ))}
      </div>

      {data?.meta && (
        <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} />
      )}

      {selectedMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setSelectedMember(null)}
        >
          <Card
            className="w-full max-w-md p-6 space-y-4 bg-white border-t-4 border-t-[#D6AD4B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {selectedMember.photoUrl ? (
                  <img
                    src={selectedMember.photoUrl}
                    alt={selectedMember.fullName}
                    className="h-14 w-14 rounded-2xl object-cover border-2 border-[#D6AD4B]"
                  />
                ) : (
                  <DefaultMemberAvatar />
                )}
                <div>
                  <Badge tone="navy">{selectedMember.memberNumber}</Badge>
                  <h3 className="text-lg font-bold text-[#101E38] mt-1">{selectedMember.fullName}</h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSelectedMember(null)}
                className="p-1.5 rounded-lg hover:bg-[#F7F6F1] text-[#475569] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-sm text-[#17243A] border-t border-[#efeae0] pt-3">
              {selectedMember.occupation && (
                <div><strong>Occupation:</strong> {selectedMember.occupation}</div>
              )}
              <div>
                <strong>Location:</strong>{' '}
                {[selectedMember.city, selectedMember.district, selectedMember.state].filter(Boolean).join(', ') || 'Protected by privacy'}
              </div>
              {selectedMember.nativeVillage && (
                <div><strong>Native Village:</strong> {selectedMember.nativeVillage}</div>
              )}
              <div className="text-xs text-[#475569] pt-1">
                Personal contact details are shared only when authorized by the member&apos;s privacy controls.
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function PublicMembersDirectoryPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10"><ProfileSkeleton /></div>}>
      <MembersDirectoryContent />
    </Suspense>
  );
}
