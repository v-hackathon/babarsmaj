'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Building2, Mail, MapPin, Phone, ShieldCheck, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { Badge, Breadcrumbs, Button, Card } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { ErrorState, ProfileSkeleton } from '@/components/loading';
import { AdminAvatar } from '@/components/admin/AdminAvatar';

type CityDirResponse = {
  mainAdministrators: Array<any>;
  cities: Array<{
    city: {
      id: string;
      code: string;
      name: string;
      state: string;
      district?: string | null;
      isFallbackCentral?: boolean;
    };
    cityAdmins: Array<any>;
    managementTeam: Array<any>;
  }>;
  officeBearers: Array<any>;
  stats: {
    activeCitiesCount: number;
    cityAdminsCount: number;
    teamMembersCount: number;
    officeBearersCount: number;
  };
};

export default function CommunityDirectoryPage() {
  const { locale, dict } = useApp();
  const [selectedCity, setSelectedCity] = useState<string>('ALL');

  const { data: dirData, isLoading, isError, refetch } = useQuery({
    queryKey: ['community-directory-public'],
    queryFn: () => apiFetch<CityDirResponse>('/cms/website-administration'),
  });

  const { data: siteConfig } = useQuery({
    queryKey: ['site-config'],
    queryFn: () => apiFetch<any>('/cms/site-config'),
  });

  const cities = dirData?.cities || [];
  const filteredCities = useMemo(
    () =>
      selectedCity === 'ALL'
        ? cities
        : cities.filter((c) => c.city.id === selectedCity),
    [cities, selectedCity],
  );

  const footerCfg = siteConfig?.footer;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-8">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.communityDirectory }]} />

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.brand.trustLabel}</Badge>}
        icon={<Building2 className="h-7 w-7 text-[#D6AD4B]" />}
        title={dict.nav.communityDirectory}
        description={
          <div className="space-y-4">
            <p>
              City-wise Babar Community chapters, administrative committees, authorized office bearers, and official community contacts.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-white/15 text-xs text-slate-200">
              {footerCfg?.contactAddress && (
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 text-[#D6AD4B] shrink-0 mt-0.5" />
                  <span>{footerCfg.contactAddress}</span>
                </div>
              )}
              {footerCfg?.contactEmail && (
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[#D6AD4B] shrink-0" />
                  <a href={`mailto:${footerCfg.contactEmail}`} className="hover:underline">
                    {footerCfg.contactEmail}
                  </a>
                </div>
              )}
              {footerCfg?.contactPhone && (
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-[#D6AD4B] shrink-0" />
                  <span>{footerCfg.contactPhone}</span>
                </div>
              )}
            </div>
          </div>
        }
        visual={{
          category: 'leadership',
          alt: dict.nav.communityDirectory,
          caption: `${cities.length} Active Community Chapters`,
        }}
        actions={
          <>
            <Link href="/members-directory">
              <Button variant="gold" size="sm">
                <Users className="h-4 w-4" /> {dict.nav.members}
              </Button>
            </Link>
            <Link href="/contact">
              <Button variant="outlineDark" size="sm">
                <Mail className="h-4 w-4" /> {dict.nav.contact}
              </Button>
            </Link>
          </>
        }
      />

      {/* City Selector */}
      {cities.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCity('ALL')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
              selectedCity === 'ALL'
                ? 'bg-[#111D35] text-[#D6AA48] border-[#111D35]'
                : 'bg-white text-[#111D35] border-[#d6cfc0] hover:border-[#D6AA48]'
            }`}
          >
            All Chapters ({cities.length})
          </button>
          {cities.map((c) => (
            <button
              key={c.city.id}
              type="button"
              onClick={() => setSelectedCity(c.city.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                selectedCity === c.city.id
                  ? 'bg-[#111D35] text-[#D6AA48] border-[#111D35]'
                  : 'bg-white text-[#111D35] border-[#d6cfc0] hover:border-[#D6AA48]'
              }`}
            >
              {c.city.name}
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <ProfileSkeleton />
          <ProfileSkeleton />
        </div>
      ) : isError ? (
        <ErrorState title="Unable to load community directory" onRetry={() => refetch()} />
      ) : (
        <div className="space-y-6">
          {filteredCities.map((group) => (
            <Card key={group.city.id} className="p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeae0] pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Building2 className="h-5 w-5 text-[#D6AA48]" />
                    <h2 className="text-xl font-bold text-[#111D35]">{group.city.name} Chapter</h2>
                    {group.city.isFallbackCentral && <Badge tone="gold">Central Coordination</Badge>}
                  </div>
                  <p className="text-xs text-[#475569] mt-1">
                    {group.city.district ? `${group.city.district}, ` : ''}
                    {group.city.state} • Code: {group.city.code}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/members-directory?city=${encodeURIComponent(group.city.name)}`}>
                    <Button size="sm" variant="outline">View City Members</Button>
                  </Link>
                  <Link href="/contact">
                    <Button size="sm" variant="secondary">Contact Chapter</Button>
                  </Link>
                </div>
              </div>

              {/* City Administrators */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#1A5C46] flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" /> City Committee &amp; Administrators
                </h3>
                {group.cityAdmins.length === 0 && group.managementTeam.length === 0 ? (
                  <p className="text-sm text-[#475569]">
                    Covered by Central Administration Desk. Contact the main office for local assistance.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[...group.cityAdmins, ...group.managementTeam].map((adm) => (
                      <div
                        key={adm.id}
                        className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2]/70 p-4 flex items-start gap-3"
                      >
                        <AdminAvatar fullName={adm.fullName} photoUrl={adm.photoUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[#111D35] truncate">{adm.fullName}</div>
                          <div className="text-xs font-medium text-[#1A5C46]">
                            {pickLocalizedField(adm, 'designation', locale)}
                          </div>
                          {adm.departmentCode && (
                            <div className="mt-1">
                              <Badge tone="navy">{adm.departmentCode}</Badge>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          ))}

          {/* Community Office Bearers */}
          {dirData?.officeBearers && dirData.officeBearers.length > 0 && (
            <Card className="p-6 space-y-4">
              <h2 className="text-xl font-bold text-[#111D35]">Community Office Bearers</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {dirData.officeBearers.map((ob) => (
                  <div key={ob.id} className="rounded-xl border border-[#e5dfd0] bg-white p-4 flex items-start gap-3">
                    <AdminAvatar fullName={ob.fullName} photoUrl={ob.photoUrl} size="sm" />
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#111D35]">{ob.fullName}</div>
                      <div className="text-xs font-semibold text-[#1A5C46]">
                        {pickLocalizedField(ob, 'designation', locale)}
                      </div>
                      {ob.city && <div className="text-[11px] text-[#475569] mt-0.5">{ob.city}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
