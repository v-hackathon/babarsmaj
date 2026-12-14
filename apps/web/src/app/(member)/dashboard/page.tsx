'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  Download,
  Droplets,
  GraduationCap,
  Heart,
  HeartHandshake,
  IndianRupee,
  Lock,
  Megaphone,
  Search,
  Shield,
  Smartphone,
  User,
  Users,
  X,
} from 'lucide-react';
import { LOCALE_LABELS, SUPPORTED_LOCALES, SupportedLocale } from '@babar/config';
import { API_BASE, apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, Input } from '@/components/ui/primitives';
import { DashboardSkeleton, ErrorState } from '@/components/loading';

type ServiceDirectoryEntry = {
  id: string;
  title: string;
  desc: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  frequent?: boolean;
  tone: string;
};

export default function MemberDashboardPage() {
  const { user, dict, locale, setLocale } = useApp();
  const [serviceQuery, setServiceQuery] = useState('');
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<any | null>(null);

  const { data: summary, isLoading, isError, refetch } = useQuery({
    queryKey: ['member-dashboard-summary'],
    queryFn: () => apiFetch<any>('/members/me/dashboard'),
  });

  const allServices: ServiceDirectoryEntry[] = useMemo(
    () => [
      {
        id: 'matrimonial',
        title: dict.portal.matrimonial,
        desc: dict.mobile.descMatrimonial,
        href: '/matrimonial',
        icon: Heart,
        frequent: true,
        tone: 'bg-[#D6A84B]/20 text-[#101D35]',
      },
      {
        id: 'jobs',
        title: dict.jobs.title,
        desc: dict.mobile.descCareers,
        href: '/jobs',
        icon: Briefcase,
        frequent: true,
        tone: 'bg-[#101D35]/10 text-[#101D35]',
      },
      {
        id: 'scholarships',
        title: dict.nav.scholarships,
        desc: dict.mobile.descScholarships,
        href: '/scholarships-portal',
        icon: Award,
        frequent: true,
        tone: 'bg-[#28745B]/15 text-[#28745B]',
      },
      {
        id: 'blood-donors',
        title: dict.portal.bloodDonors,
        desc: dict.mobile.descBlood,
        href: '/blood-donors-portal',
        icon: Droplets,
        frequent: true,
        tone: 'bg-red-100 text-red-800',
      },
      {
        id: 'welfare',
        title: dict.portal.welfare,
        desc: dict.mobile.descWelfare,
        href: '/welfare-portal',
        icon: HeartHandshake,
        frequent: true,
        tone: 'bg-[#28745B]/15 text-[#28745B]',
      },
      {
        id: 'donations',
        title: dict.portal.donations,
        desc: 'Support transparent community initiatives & causes',
        href: '/donations-portal',
        icon: IndianRupee,
        frequent: true,
        tone: 'bg-[#D6A84B]/20 text-[#101D35]',
      },
      {
        id: 'profile',
        title: dict.portal.myProfile,
        desc: 'Update profile photo, education, address & documents',
        href: '/profile',
        icon: User,
        tone: 'bg-[#101D35]/10 text-[#101D35]',
      },
      {
        id: 'family',
        title: dict.portal.myFamily,
        desc: 'Manage linked household & family member records',
        href: '/family',
        icon: Users,
        tone: 'bg-[#28745B]/15 text-[#28745B]',
      },
      {
        id: 'conventions',
        title: dict.nav.convention,
        desc: dict.mobile.descConvention,
        href: '/conventions',
        icon: GraduationCap,
        tone: 'bg-[#101D35]/10 text-[#101D35]',
      },
      {
        id: 'members-directory',
        title: dict.nav.members,
        desc: dict.mobile.descMembers,
        href: '/members-directory',
        icon: Users,
        tone: 'bg-[#28745B]/15 text-[#28745B]',
      },
      {
        id: 'community-directory',
        title: dict.nav.communityDirectory,
        desc: dict.home.communityDirectoryDesc,
        href: '/community-directory',
        icon: Building2,
        tone: 'bg-[#101D35]/10 text-[#101D35]',
      },
      {
        id: 'events',
        title: dict.nav.events,
        desc: dict.mobile.descEvents,
        href: '/events',
        icon: Calendar,
        tone: 'bg-[#D6A84B]/20 text-[#101D35]',
      },
      {
        id: 'notifications',
        title: dict.portal.notifications,
        desc: 'Important updates, alerts & approval notices',
        href: '/notifications',
        icon: Bell,
        tone: 'bg-[#101D35]/10 text-[#101D35]',
      },
      {
        id: 'privacy',
        title: dict.portal.privacy,
        desc: 'Control directory & contact visibility settings',
        href: '/profile/privacy',
        icon: Shield,
        tone: 'bg-[#28745B]/15 text-[#28745B]',
      },
      {
        id: 'security-updates',
        title: `${dict.portal.security} & ${dict.appUpdates.sectionTitle}`,
        desc: 'Password, active sessions, DPDP export & app version updates',
        href: '/account/security#app-updates',
        icon: Smartphone,
        tone: 'bg-[#101D35]/10 text-[#101D35]',
      },
    ],
    [dict],
  );

  const normalizedQuery = serviceQuery.trim().toLowerCase();
  const filteredServices = useMemo(() => {
    if (!normalizedQuery) return allServices;
    return allServices.filter(
      (s) =>
        s.title.toLowerCase().includes(normalizedQuery) ||
        s.desc.toLowerCase().includes(normalizedQuery) ||
        s.href.toLowerCase().includes(normalizedQuery),
    );
  }, [allServices, normalizedQuery]);

  const frequentServices = useMemo(
    () => allServices.filter((s) => s.frequent),
    [allServices],
  );

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Unable to load your Member Dashboard"
        description="Please retry to fetch your verified records."
        onRetry={() => refetch()}
      />
    );
  }

  const completion = summary?.profileCompletion ?? 0;
  const verificationStatus = summary?.verificationStatus || user?.verificationStatus || 'PENDING';
  const memberNumber = summary?.memberNumber || user?.memberNumber || 'PENDING';
  const displayName = user?.fullName || '';
  const eventRegsCount = Array.isArray(summary?.eventRegistrations)
    ? summary.eventRegistrations.length
    : (summary?.eventRegistrations ?? 0);
  const scholarshipAppsCount = Array.isArray(summary?.scholarshipApplications)
    ? summary.scholarshipApplications.length
    : (summary?.scholarshipApplications ?? 0);
  const jobAppsCount = Array.isArray(summary?.jobApplications)
    ? summary.jobApplications.length
    : (summary?.jobApplications ?? 0);

  return (
    <div className="space-y-6" data-testid="easy-member-dashboard">
      {/* Top Back Navigation & Language Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#e5dfd0] bg-white px-4 py-2 text-sm font-semibold text-[#101D35] hover:border-[#D6A84B] transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-[#28745B]" />
          <span>{dict.easyDashboard.backHome}</span>
        </Link>

        <div
          className="inline-flex items-center gap-1 rounded-xl border border-[#e5dfd0] bg-white p-1"
          role="group"
          aria-label="Dashboard language switcher"
        >
          {SUPPORTED_LOCALES.map((loc: SupportedLocale) => (
            <button
              key={loc}
              type="button"
              onClick={() => setLocale(loc)}
              className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                locale === loc
                  ? 'bg-[#101D35] text-[#D6A84B]'
                  : 'text-[#475569] hover:text-[#101D35]'
              }`}
            >
              {LOCALE_LABELS[loc].native}
            </button>
          ))}
        </div>
      </div>

      {/* Member Welcome & Identity Hero */}
      <Card className="p-5 sm:p-6 bg-[#101D35] text-white border-[#D6A84B]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-[#D6A84B]">
              {dict.portal.welcome}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold mt-0.5 truncate">{displayName}</h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-200">
              <span className="rounded bg-[#172744] px-3 py-1.5 font-mono">
                {dict.portal.memberId}: <strong>{memberNumber}</strong>
              </span>
              {summary?.registeredCity && (
                <span className="rounded bg-[#172744] px-3 py-1.5">
                  City: <strong>{summary.registeredCity}</strong>
                </span>
              )}
              <Badge tone={verificationStatus === 'VERIFIED' ? 'green' : 'gold'}>
                {verificationStatus}
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link href="/profile">
              <Button
                variant="outline"
                size="md"
                className="min-h-[44px] bg-white/10 text-white border-white/25 hover:bg-white/20"
              >
                {dict.portal.editProfile}
              </Button>
            </Link>
            {verificationStatus === 'VERIFIED' && (
              <a
                href={`${API_BASE}/members/me/id-card?locale=${locale}`}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="gold" size="md" className="min-h-[44px]">
                  <Download className="h-4 w-4" /> Member ID Card (PDF)
                </Button>
              </a>
            )}
          </div>
        </div>

        {/* Profile Completion Bar */}
        <div className="mt-4 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between text-xs sm:text-sm mb-1.5">
            <span className="text-slate-200 font-medium">{dict.portal.completion}</span>
            <span className="font-bold text-[#D6A84B]">{completion}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#172744] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#D6A84B] transition-all"
              style={{ width: `${Math.min(100, Math.max(0, completion))}%` }}
            />
          </div>
        </div>
      </Card>

      {/* Live Service Search */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-[#475569]" />
          <Input
            type="search"
            value={serviceQuery}
            onChange={(e) => setServiceQuery(e.target.value)}
            placeholder={dict.easyDashboard.searchPlaceholder}
            aria-label={dict.easyDashboard.searchPlaceholder}
            className="pl-11 min-h-[48px] text-base"
            data-testid="dashboard-service-search"
          />
        </div>

        {!normalizedQuery ? (
          <>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#101D35] mb-3">
                {dict.easyDashboard.frequentlyUsed}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {frequentServices.map((svc) => {
                  const Icon = svc.icon;
                  return (
                    <Link
                      key={svc.id}
                      href={svc.href}
                      className="flex items-start gap-3.5 rounded-xl border border-[#e5dfd0] bg-[#FDFCF9] p-4 min-h-[76px] hover:border-[#D6A84B] hover:shadow-sm transition-all"
                    >
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${svc.tone}`}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm sm:text-base font-bold text-[#101D35]">
                          {svc.title}
                        </div>
                        <p className="mt-0.5 text-xs sm:text-sm text-[#475569] line-clamp-2">
                          {svc.desc}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[#efeae0]">
              <h2 className="text-base font-bold text-[#101D35] mb-3">
                {dict.easyDashboard.allServices}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {allServices.map((svc) => {
                  const Icon = svc.icon;
                  return (
                    <Link
                      key={svc.id}
                      href={svc.href}
                      className="flex flex-col items-start justify-between gap-2 rounded-xl border border-[#e5dfd0] bg-white p-3.5 min-h-[84px] hover:border-[#D6A84B] hover:bg-[#FDFCF9] transition-colors"
                    >
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-lg ${svc.tone}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-[#101D35] leading-snug">
                        {svc.title}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </>
        ) : filteredServices.length === 0 ? (
          <div className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-6 text-center space-y-3" data-testid="dashboard-search-empty">
            <p className="text-sm sm:text-base font-medium text-[#475569]">
              {dict.easyDashboard.noServiceMatch}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => setServiceQuery('')}
              className="min-h-[44px]"
            >
              {dict.easyDashboard.clearSearch}
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredServices.map((svc) => {
              const Icon = svc.icon;
              return (
                <Link
                  key={svc.id}
                  href={svc.href}
                  className="flex items-start gap-3.5 rounded-xl border border-[#e5dfd0] bg-[#FDFCF9] p-4 min-h-[76px] hover:border-[#D6A84B] transition-all"
                >
                  <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${svc.tone}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-bold text-[#101D35]">
                      {svc.title}
                    </div>
                    <p className="mt-0.5 text-xs sm:text-sm text-[#475569]">{svc.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>

      {/* Live Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs sm:text-sm text-[#475569]">
            <span>Notifications</span>
            <Bell className="h-4 w-4 text-[#D6A84B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">
            {summary?.unreadNotifications ?? 0}
          </div>
          <Link
            href="/notifications"
            className="mt-1.5 inline-flex min-h-[36px] items-center text-xs sm:text-sm font-semibold text-[#28745B] hover:underline"
          >
            View Inbox
          </Link>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs sm:text-sm text-[#475569]">
            <span>Events / Passes</span>
            <Calendar className="h-4 w-4 text-[#28745B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">{eventRegsCount}</div>
          <Link
            href="/conventions"
            className="mt-1.5 inline-flex min-h-[36px] items-center text-xs sm:text-sm font-semibold text-[#28745B] hover:underline"
          >
            View Passes
          </Link>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs sm:text-sm text-[#475569]">
            <span>Scholarships</span>
            <Award className="h-4 w-4 text-[#101D35]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">{scholarshipAppsCount}</div>
          <Link
            href="/scholarships-portal"
            className="mt-1.5 inline-flex min-h-[36px] items-center text-xs sm:text-sm font-semibold text-[#28745B] hover:underline"
          >
            Track Status
          </Link>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs sm:text-sm text-[#475569]">
            <span>Job Applications</span>
            <Briefcase className="h-4 w-4 text-[#172744]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">{jobAppsCount}</div>
          <Link
            href="/jobs?tab=applications"
            className="mt-1.5 inline-flex min-h-[36px] items-center text-xs sm:text-sm font-semibold text-[#28745B] hover:underline"
          >
            My Jobs
          </Link>
        </Card>

        <Card className="p-4 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-xs sm:text-sm text-[#475569]">
            <span>Family Profiles</span>
            <Users className="h-4 w-4 text-[#28745B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">
            {summary?.familyCount ?? 0}
          </div>
          <Link
            href="/family"
            className="mt-1.5 inline-flex min-h-[36px] items-center text-xs sm:text-sm font-semibold text-[#28745B] hover:underline"
          >
            Manage Family
          </Link>
        </Card>
      </div>

      {/* Announcements & Quick Account Links */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base sm:text-lg font-bold text-[#101D35] flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-[#D6A84B]" /> {dict.portal.recentAnnouncements}
            </h2>
            <Link href="/news" className="text-xs sm:text-sm font-semibold text-[#28745B] hover:underline">
              All News
            </Link>
          </div>
          {!summary?.recentAnnouncements?.length ? (
            <p className="text-sm text-[#475569]">{dict.portal.emptyState}</p>
          ) : (
            <div className="space-y-3">
              {summary.recentAnnouncements.map((ann: any) => {
                const title =
                  locale === 'gu'
                    ? ann.titleGu || ann.titleEn
                    : locale === 'hi'
                      ? ann.titleHi || ann.titleEn
                      : ann.titleEn;
                const body =
                  locale === 'gu'
                    ? ann.bodyGu || ann.bodyEn
                    : locale === 'hi'
                      ? ann.bodyHi || ann.bodyEn
                      : ann.bodyEn;
                return (
                  <button
                    key={ann.id}
                    type="button"
                    onClick={() => setSelectedAnnouncement({ ...ann, title, body })}
                    className="w-full text-left rounded-xl bg-[#F7F6F2] p-3.5 border border-[#e5dfd0] hover:border-[#D6A84B] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#101D35]">{title}</span>
                      <span className="text-xs text-[#475569] shrink-0">
                        {new Date(ann.publishedAt || ann.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 text-xs sm:text-sm text-[#475569] line-clamp-2">{body}</p>
                    <span className="mt-1.5 inline-block text-xs font-semibold text-[#28745B]">
                      {dict.easyDashboard.readMore} →
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base sm:text-lg font-bold text-[#101D35] flex items-center gap-2">
              <Lock className="h-5 w-5 text-[#28745B]" /> {dict.portal.security} &amp; Updates
            </h2>
            <Link
              href="/account/security"
              className="text-xs sm:text-sm font-semibold text-[#28745B] hover:underline"
            >
              Open Settings
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <Link
              href="/profile"
              className="rounded-xl border border-[#e5dfd0] p-3.5 min-h-[72px] hover:bg-[#F7F6F2] transition-colors"
            >
              <div className="font-bold text-[#101D35]">{dict.portal.myProfile}</div>
              <div className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Photo, education, skills &amp; ID documents
              </div>
            </Link>
            <Link
              href="/profile/privacy"
              className="rounded-xl border border-[#e5dfd0] p-3.5 min-h-[72px] hover:bg-[#F7F6F2] transition-colors"
            >
              <div className="font-bold text-[#101D35]">{dict.portal.privacy}</div>
              <div className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Directory &amp; contact visibility controls
              </div>
            </Link>
            <Link
              href="/donations-portal"
              className="rounded-xl border border-[#e5dfd0] p-3.5 min-h-[72px] hover:bg-[#F7F6F2] transition-colors"
            >
              <div className="font-bold text-[#101D35]">{dict.portal.donations}</div>
              <div className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Community fund &amp; receipts
              </div>
            </Link>
            <Link
              href="/account/security#app-updates"
              className="rounded-xl border border-[#e5dfd0] p-3.5 min-h-[72px] hover:bg-[#F7F6F2] transition-colors"
            >
              <div className="font-bold text-[#101D35]">{dict.appUpdates.sectionTitle}</div>
              <div className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Check version status &amp; release notes
              </div>
            </Link>
          </div>
        </Card>
      </div>

      {/* Announcement Detail Modal */}
      {selectedAnnouncement && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          data-testid="announcement-detail-modal"
          onClick={() => setSelectedAnnouncement(null)}
        >
          <Card
            className="w-full max-w-lg p-6 space-y-4 bg-white border-[#D6A84B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#101D35]">
                  {selectedAnnouncement.title}
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  {new Date(
                    selectedAnnouncement.publishedAt || selectedAnnouncement.createdAt,
                  ).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAnnouncement(null)}
                aria-label={dict.easyDashboard.closeNotice}
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F7F6F2] text-[#101D35] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm sm:text-base text-[#202938] leading-relaxed whitespace-pre-line">
              {selectedAnnouncement.body}
            </p>
            <div className="flex justify-end">
              <Button
                variant="primary"
                onClick={() => setSelectedAnnouncement(null)}
                className="min-h-[44px]"
              >
                {dict.easyDashboard.closeNotice}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
