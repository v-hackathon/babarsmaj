'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Globe2,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { Badge, Breadcrumbs, Button, Card } from '@/components/ui/primitives';
import { ErrorState, ProfileSkeleton } from '@/components/loading';
import { AdminAvatar } from '@/components/admin/AdminAvatar';

type AdminProfileDto = {
  id: string;
  fullName: string;
  designationEn: string;
  designationGu: string;
  designationHi: string;
  responsibilityEn?: string | null;
  responsibilityGu?: string | null;
  responsibilityHi?: string | null;
  assignedCity: string;
  cityId: string | null;
  tier: string;
  roleCode: string;
  departmentCode?: string;
  isActive: boolean;
  appointedAt?: string | null;
  photoUrl?: string | null;
};

type CityAdminGroupDto = {
  city: {
    id: string;
    code: string;
    name: string;
    state: string;
    district: string | null;
    isFallbackCentral: boolean;
  };
  cityAdmins: AdminProfileDto[];
  managementTeam: AdminProfileDto[];
};

type OfficeBearerDto = {
  id: string;
  fullName: string;
  designationEn: string;
  designationGu: string;
  designationHi: string;
  bioEn?: string | null;
  bioGu?: string | null;
  bioHi?: string | null;
  city?: string | null;
  photoUrl?: string | null;
};

type WebsiteAdminDirectoryPayload = {
  mainAdministrators: AdminProfileDto[];
  cities: CityAdminGroupDto[];
  officeBearers: OfficeBearerDto[];
  stats: {
    mainAdminsCount: number;
    cityAdminsCount: number;
    configuredCitiesCount: number;
    activeCitiesCount: number;
    teamMembersCount: number;
    officeBearersCount: number;
  };
};

const MAIN_ADMIN_DUTIES = [
  'Manage all city administrators across Babar Community regions',
  'Assign cities and transfer administrative coverage cleanly',
  'Control website-wide settings and security configurations',
  'Monitor city activities and service response health',
  'Manage role-based permissions and access controls',
  'Review city-level operations and compliance reports',
];

function formatAppointmentDate(iso?: string | null): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return null;
  }
}

export default function LeadershipPage() {
  const { locale, dict } = useApp();
  const [selectedCityId, setSelectedCityId] = useState<string>('ALL');

  const { data: cmsLead } = useQuery({
    queryKey: ['cms-page', 'leadership', locale],
    queryFn: () => apiFetch<any>(`/cms/pages/leadership?locale=${locale}`).catch(() => null),
  });

  const lp = dict?.leadershipPage ?? {
    badge: 'Platform Governance & City Operations',
    title: 'City-wise Website Administration & Leadership',
    subtitle:
      'Meet the Main Website Administrator and City Website Administrators managing digital services, member verifications, and local operations across Babar Community cities.',
    mainAdminTitle: 'Main Website Administrator',
    mainAdminDesc:
      'Oversees the complete Babar Community Digital Platform, appoints city administrators, manages global settings, and reviews city-level operations.',
    mainAdminResponsibilitiesHeading: 'Platform-Wide Oversight Responsibilities',
    cityAdminTitle: 'City-wise Website Administration',
    cityAdminDesc:
      'Authorized administrators managing local community members, events, approved city announcements, and city-specific reports.',
    cityTeamHeading: 'City-wise Management Team',
    assignedCity: 'Assigned City',
    appointedOn: 'Appointed',
    statusActive: 'Active Administrator',
    noCityAdminAssigned: 'No city website administrator has been assigned in Admin CMS yet.',
    officeBearersTitle: 'Community Office Bearers (Executive Committee)',
    officeBearersDesc:
      'Traditional elected and appointed office bearers serving the broader Babar Samaj organization.',
    allCities: 'All Configured Cities',
    platformWide: 'All Cities (Platform-Wide)',
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['website-administration'],
    queryFn: () => apiFetch<WebsiteAdminDirectoryPayload>('/cms/website-administration'),
  });

  const mainAdmins = Array.isArray(data?.mainAdministrators) ? data.mainAdministrators : [];
  const allCities = Array.isArray(data?.cities) ? data.cities : [];
  const officeBearers = Array.isArray(data?.officeBearers) ? data.officeBearers : [];

  const visibleCities = useMemo(() => {
    if (selectedCityId === 'ALL') return allCities;
    return allCities.filter((g) => g.city?.id === selectedCityId);
  }, [allCities, selectedCityId]);

  return (
    <div className="min-h-screen bg-[#F7F6F2]">
      {/* Hero Banner */}
      <section className="bg-[#111D35] text-white border-b-4 border-[#D6AA48]">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:py-14">
          <div className="mb-4 [&_nav]:text-slate-300 [&_a]:text-slate-200 [&_a:hover]:text-[#D6AA48] [&_span]:text-white/80">
            <Breadcrumbs
              items={[{ label: dict?.nav?.home || 'Home', href: '/' }, { label: dict?.nav?.leadership || 'Leadership' }]}
            />
          </div>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D6AA48]/15 border border-[#D6AA48]/40 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#D6AA48]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {lp.badge}
              </span>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                {cmsLead?.translation?.title || lp.title}
              </h1>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                {cmsLead?.translation?.subtitle || lp.subtitle}
              </p>
            </div>

            {data?.stats && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
                <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3">
                  <div className="text-2xl font-bold text-[#D6AA48]">
                    {data.stats.mainAdminsCount}
                  </div>
                  <div className="text-[11px] text-slate-200">Main Website Admin</div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3">
                  <div className="text-2xl font-bold text-[#D6AA48]">
                    {data.stats.cityAdminsCount}
                  </div>
                  <div className="text-[11px] text-slate-200">Total City Website Admins</div>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3 col-span-2 sm:col-span-1">
                  <div className="text-2xl font-bold text-[#D6AA48]">
                    {data.stats.configuredCitiesCount}/{data.stats.activeCitiesCount}
                  </div>
                  <div className="text-[11px] text-slate-200">Configured Cities</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 space-y-12">
        {isError && (
          <ErrorState
            title="Unable to load Website Administration directory"
            onRetry={() => refetch()}
          />
        )}

        {isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <ProfileSkeleton />
            <ProfileSkeleton />
            <ProfileSkeleton />
          </div>
        )}

        {/* SECTION 1: MAIN WEBSITE ADMINISTRATOR */}
        {!isLoading && !isError && (
          <section aria-labelledby="main-website-admin-heading" className="space-y-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#237A5B]">
                Platform-Wide Operations
              </span>
              <h2
                id="main-website-admin-heading"
                className="text-2xl font-bold text-[#111D35] mt-0.5"
              >
                {lp.mainAdminTitle}
              </h2>
              <p className="text-sm text-[#475569] mt-1">{lp.mainAdminDesc}</p>
            </div>

            {mainAdmins.length === 0 ? (
              <Card className="p-6 border-dashed border-[#d6cfc0] bg-white">
                <p className="text-sm text-[#475569]">
                  No Main Website Administrator profile is currently active in Admin CMS.
                </p>
              </Card>
            ) : (
              <div className="space-y-4">
                {mainAdmins.map((admin) => {
                  const appointed = formatAppointmentDate(admin.appointedAt);
                  const designation = pickLocalizedField(admin, 'designation', locale);
                  const responsibility = pickLocalizedField(admin, 'responsibility', locale);
                  return (
                    <Card
                      key={admin.id}
                      className="p-6 sm:p-8 bg-white border-2 border-[#D6AA48]/50 shadow-sm"
                    >
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        <div className="lg:col-span-7 flex flex-col sm:flex-row items-start gap-5">
                          <AdminAvatar
                            fullName={admin.fullName || 'Main Admin'}
                            photoUrl={admin.photoUrl}
                            size="lg"
                          />
                          <div className="space-y-2 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge tone="gold">{lp.platformWide}</Badge>
                              <Badge tone="green">
                                {admin.isActive ? lp.statusActive : 'Inactive'}
                              </Badge>
                            </div>
                            <h3 className="text-xl sm:text-2xl font-bold text-[#111D35]">
                              {admin.fullName}
                            </h3>
                            <p className="text-sm font-semibold text-[#237A5B]">{designation}</p>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                              <span className="inline-flex items-center gap-1">
                                <Globe2 className="h-3.5 w-3.5 text-[#D6AA48]" />
                                {lp.assignedCity}: {admin.assignedCity}
                              </span>
                              {appointed && (
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="h-3.5 w-3.5 text-[#D6AA48]" />
                                  {lp.appointedOn}: {appointed}
                                </span>
                              )}
                            </div>
                            {responsibility && (
                              <p className="text-sm text-[#202938] leading-relaxed pt-1">
                                {responsibility}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="lg:col-span-5 rounded-2xl bg-[#F7F6F2] border border-[#e5dfd0] p-4 space-y-2.5">
                          <div className="text-xs font-bold uppercase tracking-wider text-[#111D35]">
                            {lp.mainAdminResponsibilitiesHeading}
                          </div>
                          <ul className="space-y-1.5 text-xs text-[#17243A]">
                            {MAIN_ADMIN_DUTIES.map((duty) => (
                              <li key={duty} className="flex items-start gap-2">
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#237A5B] shrink-0 mt-0.5" />
                                <span>{duty}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* SECTION 2: CITY-WISE WEBSITE ADMINISTRATION & TEAMS */}
        {!isLoading && !isError && (
          <section aria-labelledby="city-website-admin-heading" className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#237A5B]">
                  City Governance Directory
                </span>
                <h2
                  id="city-website-admin-heading"
                  className="text-2xl font-bold text-[#111D35] mt-0.5"
                >
                  {lp.cityAdminTitle}
                </h2>
                <p className="text-sm text-[#475569] mt-1">{lp.cityAdminDesc}</p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCityId('ALL')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    selectedCityId === 'ALL'
                      ? 'bg-[#111D35] text-white'
                      : 'bg-white border border-[#e5dfd0] text-[#111D35] hover:border-[#D6AA48]'
                  }`}
                >
                  {lp.allCities}
                </button>
                {allCities.map((g) => (
                  <button
                    key={g.city.id}
                    type="button"
                    onClick={() => setSelectedCityId(g.city.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      selectedCityId === g.city.id
                        ? 'bg-[#111D35] text-white'
                        : 'bg-white border border-[#e5dfd0] text-[#111D35] hover:border-[#D6AA48]'
                    }`}
                  >
                    {g.city.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-6">
              {visibleCities.map((group) => {
                const hasAnyAssigned =
                  group.cityAdmins.length > 0 || group.managementTeam.length > 0;
                return (
                  <Card key={group.city.id} className="p-6 bg-white border-[#e5dfd0] space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#f1ecdf]">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-[#111D35] text-[#D6AA48] flex items-center justify-center shrink-0">
                          <MapPin className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-lg font-bold text-[#111D35]">
                              {group.city.name}
                            </h3>
                            {group.city.isFallbackCentral && (
                              <Badge tone="gold">Central Hub</Badge>
                            )}
                          </div>
                          <p className="text-xs text-[#475569]">
                            {group.city.district ? `${group.city.district}, ` : ''}
                            {group.city.state}
                          </p>
                        </div>
                      </div>

                      <Link href={`/members-directory?city=${encodeURIComponent(group.city.name)}`}>
                        <Button variant="outline" size="sm">
                          View {group.city.name} Members
                        </Button>
                      </Link>
                    </div>

                    {!hasAnyAssigned ? (
                      <div className="rounded-xl bg-[#F7F6F2] border border-dashed border-[#d6cfc0] px-4 py-5 text-xs text-[#475569]">
                        {lp.noCityAdminAssigned}
                      </div>
                    ) : (
                      <div className="space-y-5">
                        {/* Primary City Website Administrators */}
                        {group.cityAdmins.length > 0 && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {group.cityAdmins.map((admin) => {
                              const appointed = formatAppointmentDate(admin.appointedAt);
                              const designation = pickLocalizedField(admin, 'designation', locale);
                              const responsibility = pickLocalizedField(
                                admin,
                                'responsibility',
                                locale,
                              );
                              return (
                                <div
                                  key={admin.id}
                                  className="rounded-2xl border border-[#e5dfd0] bg-[#FDFCF9] p-5 flex items-start gap-4"
                                >
                                  <AdminAvatar
                                    fullName={admin.fullName}
                                    photoUrl={admin.photoUrl}
                                    size="md"
                                  />
                                  <div className="min-w-0 space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Badge tone="green">
                                        {admin.isActive
                                          ? lp.statusActive
                                          : 'Inactive'}
                                      </Badge>
                                      <Badge tone="navy">{admin.assignedCity}</Badge>
                                    </div>
                                    <h4 className="text-base font-bold text-[#111D35]">
                                      {admin.fullName}
                                    </h4>
                                    <p className="text-sm font-semibold text-[#237A5B]">
                                      {designation}
                                    </p>
                                    {appointed && (
                                      <div className="text-xs text-[#475569] flex items-center gap-1">
                                        <Calendar className="h-3.5 w-3.5 text-[#D6AA48]" />
                                        {lp.appointedOn}: {appointed}
                                      </div>
                                    )}
                                    {responsibility && (
                                      <p className="text-xs text-[#202938] leading-relaxed pt-1">
                                        {responsibility}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* City-wise Management Team (Assistant Admins & Department Managers) */}
                        {group.managementTeam.length > 0 && (
                          <div className="space-y-3">
                            <div className="text-xs font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5 text-[#237A5B]" />
                              {lp.cityTeamHeading}
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                              {group.managementTeam.map((tm) => {
                                const appointed = formatAppointmentDate(tm.appointedAt);
                                const designation = pickLocalizedField(tm, 'designation', locale);
                                const responsibility = pickLocalizedField(
                                  tm,
                                  'responsibility',
                                  locale,
                                );
                                return (
                                  <div
                                    key={tm.id}
                                    className="rounded-2xl border border-[#e5dfd0] bg-[#FDFCF9] p-4 flex items-start gap-3.5 hover:border-[#D6AA48]/70 hover:shadow-md transition-all"
                                  >
                                    <AdminAvatar
                                      fullName={tm.fullName}
                                      photoUrl={tm.photoUrl}
                                      size="sm"
                                    />
                                    <div className="min-w-0 flex-1 space-y-1.5">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <Badge tone={tm.isActive ? 'green' : 'red'}>
                                          {tm.isActive ? 'Active' : 'Inactive'}
                                        </Badge>
                                        {tm.departmentCode && (
                                          <Badge tone="navy">{tm.departmentCode}</Badge>
                                        )}
                                      </div>
                                      <div className="text-sm font-bold text-[#111D35] truncate">
                                        {tm.fullName}
                                      </div>
                                      <div className="text-xs font-semibold text-[#237A5B]">
                                        {designation}
                                      </div>
                                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#475569]">
                                        <span>{tm.assignedCity}</span>
                                        {appointed && (
                                          <span className="inline-flex items-center gap-1">
                                            <Calendar className="h-3 w-3 text-[#D6AA48]" />
                                            {appointed}
                                          </span>
                                        )}
                                      </div>
                                      {responsibility && (
                                        <p className="text-xs text-[#475569] leading-snug pt-0.5">
                                          {responsibility}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION 3: TRADITIONAL COMMUNITY OFFICE BEARERS (Separate Section, Strictly Non-Placeholder) */}
        {!isLoading && !isError && officeBearers.length > 0 && (
          <section
            aria-labelledby="office-bearers-heading"
            className="pt-4 border-t border-[#e5dfd0] space-y-5"
          >
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                <Building2 className="h-3.5 w-3.5 inline mr-1" />
                Organizational Committee
              </span>
              <h2
                id="office-bearers-heading"
                className="text-2xl font-bold text-[#111D35] mt-0.5"
              >
                {lp.officeBearersTitle}
              </h2>
              <p className="text-sm text-[#475569] mt-1">{lp.officeBearersDesc}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {officeBearers.map((leader) => (
                <Card key={leader.id} className="p-6 bg-white border-[#e5dfd0]">
                  <div className="flex items-start gap-4">
                    <AdminAvatar fullName={leader.fullName} photoUrl={leader.photoUrl} size="md" />
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[#111D35]">{leader.fullName}</h3>
                      <p className="text-sm font-semibold text-[#237A5B]">
                        {pickLocalizedField(leader, 'designation', locale)}
                      </p>
                      {leader.city && (
                        <p className="text-xs text-[#475569] mt-1">{leader.city}</p>
                      )}
                    </div>
                  </div>
                  {pickLocalizedField(leader, 'bio', locale) && (
                    <p className="mt-3 text-xs sm:text-sm text-[#202938] leading-relaxed">
                      {pickLocalizedField(leader, 'bio', locale)}
                    </p>
                  )}
                </Card>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
