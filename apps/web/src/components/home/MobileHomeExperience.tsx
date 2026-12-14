'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Bell,
  Briefcase,
  Building2,
  Calendar,
  Droplets,
  Heart,
  HeartHandshake,
  HelpCircle,
  Images,
  LayoutDashboard,
  MapPin,
  Radio,
  Search,
  Shield,
  Sparkles,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { SupportedLocale } from '@babar/config';
import { AuthUserSummary } from '@babar/shared-types';
import { Dictionary, pickLocalizedField } from '@/lib/i18n';
import { formatStatsErrorDescription } from '@/lib/homepage-error';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { ErrorState, Skeleton } from '@/components/loading';
import { AnimatedCounter } from '@/components/home/AnimatedCounter';
import { HomepagePayload } from '@/components/home/HomepageTypes';

export function MobileHomeExperience({
  data,
  isLoading,
  isError,
  error,
  onRetry,
  locale,
  dict,
  user,
}: {
  data?: HomepagePayload;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  locale: SupportedLocale;
  dict: Dictionary;
  user: AuthUserSummary | null | undefined;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAnnouncementId, setSelectedAnnouncementId] = useState<string | null>(null);

  const firstName = user?.fullName?.trim()?.split(/\s+/)[0] || '';
  const isProfileIncomplete = Boolean(
    user && user.onboarding && !user.onboarding.isAdminPortalUser && !user.onboarding.profileCompleted,
  );
  const onboardingPct = user?.onboarding?.profileCompleted
    ? 100
    : Math.min(90, Math.max(20, (user?.onboarding?.onboardingStep ?? 1) * 20));

  const activeLiveTitle = data?.activeLiveEvent
    ? pickLocalizedField(data.activeLiveEvent, 'title', locale)
    : null;

  const coreServices = useMemo(
    () => [
      {
        href: '/members-directory',
        icon: Users,
        title: dict.nav.members,
        desc: dict.mobile.descMembers,
        iconBg: 'bg-[#101D38] text-[#D6AD4B]',
      },
      {
        href: user ? '/matrimonial' : '/matrimonial-info',
        icon: Heart,
        title: dict.nav.matrimonial,
        desc: dict.mobile.descMatrimonial,
        iconBg: 'bg-[#D6AD4B]/20 text-[#8A5A00]',
      },
      {
        href: '/jobs',
        icon: Briefcase,
        title: dict.nav.careers,
        desc: dict.mobile.descCareers,
        iconBg: 'bg-[#23785B]/15 text-[#23785B]',
      },
      {
        href: '/scholarships',
        icon: Award,
        title: dict.nav.scholarships,
        desc: dict.mobile.descScholarships,
        iconBg: 'bg-[#101D38]/10 text-[#101D38]',
      },
      {
        href: '/welfare',
        icon: HeartHandshake,
        title: dict.nav.welfare,
        desc: dict.mobile.descWelfare,
        iconBg: 'bg-[#23785B]/15 text-[#23785B]',
      },
      {
        href: '/blood-donors',
        icon: Droplets,
        title: dict.nav.bloodDonors,
        desc: dict.mobile.descBlood,
        iconBg: 'bg-red-100 text-red-700',
      },
      {
        href: '/events',
        icon: Calendar,
        title: dict.nav.events,
        desc: dict.mobile.descEvents,
        iconBg: 'bg-[#D6AD4B]/25 text-[#101D38]',
      },
      {
        href: '/gallery',
        icon: Images,
        title: dict.mobile.tabGallery,
        desc: dict.hero.collageCaption,
        iconBg: 'bg-[#101D38]/10 text-[#101D38]',
      },
    ],
    [dict, user],
  );

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return coreServices;
    return coreServices.filter(
      (s) => s.title.toLowerCase().includes(q) || s.desc.toLowerCase().includes(q),
    );
  }, [coreServices, searchQuery]);

  const announcements = data?.announcements?.slice(0, 4) || [];
  const selectedAnnouncement = announcements.find((a) => a.id === selectedAnnouncementId) || null;
  const upcomingEvents = data?.upcomingEvents?.slice(0, 3) || [];

  const stats = [
    { label: dict.home.verifiedMembers, value: data?.stats.verifiedMembersCount ?? 0, tone: 'text-[#101D38]' },
    { label: dict.home.registeredFamilies, value: data?.stats.familiesCount ?? 0, tone: 'text-[#101D38]' },
    { label: dict.home.communityCities, value: data?.stats.activeCitiesCount ?? 0, tone: 'text-[#8A5A00]' },
    {
      label: dict.home.scholarshipsAwarded,
      value: data?.stats.scholarshipsAwardedCount ?? data?.stats.activeScholarshipsCount ?? 0,
      tone: 'text-[#23785B]',
    },
    { label: dict.home.bloodDonors, value: data?.stats.availableBloodDonorsCount ?? 0, tone: 'text-red-700' },
  ];

  const memberShortcuts = user
    ? [
        { href: '/dashboard', label: dict.nav.memberPortal, icon: LayoutDashboard },
        { href: '/profile', label: dict.portal.myProfile, icon: UserCircle },
        { href: '/family', label: dict.portal.myFamily, icon: Users },
        { href: '/community-directory', label: dict.nav.communityDirectory, icon: Building2 },
        { href: '/account/security', label: dict.portal.security, icon: Shield },
      ]
    : [
        { href: '/register', label: dict.nav.register, icon: Sparkles },
        { href: '/login', label: dict.nav.login, icon: UserCircle },
        { href: '/community-directory', label: dict.nav.communityDirectory, icon: Building2 },
        { href: '/about', label: dict.nav.about, icon: HelpCircle },
      ];

  return (
    <div className="bg-[#F7F6F1] pb-6 space-y-5" data-testid="mobile-member-home">
      {/* 1. Compact Branded Navy App Top Card */}
      <section className="bg-[#101D38] text-white rounded-b-3xl border-b-4 border-[#D6AD4B] px-4 pt-4 pb-5 space-y-3.5 shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#18294A] border border-[#D6AD4B]/45 px-2.5 py-0.5 text-[11px] font-semibold text-[#D6AD4B]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D6AD4B]" />
              <span>{dict.brand.trustLabel}</span>
            </span>
            <h1 className="mt-2 text-xl font-extrabold leading-snug text-white">
              {user ? `${dict.mobile.welcomeGreeting}, ${firstName}` : dict.hero.intro}
            </h1>
            <p className="mt-0.5 text-xs text-slate-200 leading-relaxed">
              {dict.brand.tagline}
            </p>
          </div>

          {user ? (
            <Link
              href="/dashboard"
              className="shrink-0 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D6AD4B] px-3 py-2 text-xs font-bold text-[#101D38] shadow-xs"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>{dict.nav.memberPortal}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="shrink-0 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D6AD4B] px-3.5 py-2 text-xs font-bold text-[#101D38] shadow-xs"
            >
              <span>{dict.nav.login}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {/* Profile completion prompt when applicable */}
        {isProfileIncomplete && (
          <Link
            href="/onboarding/profile"
            className="block rounded-2xl bg-[#18294A] border border-[#D6AD4B]/60 p-3 active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center justify-between text-xs font-semibold text-white">
              <span>{dict.mobile.completeProfilePrompt}</span>
              <span className="text-[#D6AD4B] font-bold">{onboardingPct}%</span>
            </div>
            <div className="mt-2 h-2 w-full rounded-full bg-[#101D38] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#D6AD4B]"
                style={{ width: `${onboardingPct}%` }}
              />
            </div>
          </Link>
        )}

        {/* Instant Search */}
        <div className="relative">
          <Search
            className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={dict.mobile.searchPlaceholder}
            aria-label={dict.mobile.searchPlaceholder}
            data-testid="mobile-home-search"
            className="w-full min-h-[46px] rounded-xl bg-white text-[#101D38] placeholder:text-[#475569] pl-10 pr-10 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#D6AD4B]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={dict.mobile.close}
              className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-[#475569] hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {activeLiveTitle && (
          <Link
            href="/live"
            className="flex items-center justify-between gap-2 rounded-xl bg-red-600/95 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Radio className="h-4 w-4 shrink-0" />
              <span className="truncate">{dict.gallery.liveNow}: {activeLiveTitle}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0" />
          </Link>
        )}
      </section>

      {/* 2. Quick Community Numbers Strip */}
      {cmsHomeVisible(data) && (
        <section className="px-4">
          {isLoading ? (
            <div className="grid grid-cols-2 gap-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          ) : isError ? (
            <Card className="p-4">
              <ErrorState
                title="Unable to load community statistics"
                description={formatStatsErrorDescription(error)}
                onRetry={onRetry}
              />
            </Card>
          ) : (
            <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {stats.map((st) => (
                <Card key={st.label} className="min-w-[126px] shrink-0 p-3 bg-white border-[#e5dfd0]">
                  <div className={`text-xl font-extrabold ${st.tone}`}>
                    <AnimatedCounter value={st.value} />
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#475569] leading-tight">
                    {st.label}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Member Shortcuts Strip */}
      <section className="px-4 space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#23785B]">
          {dict.mobile.memberShortcutsTitle}
        </h2>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {memberShortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-[#e5dfd0] bg-white px-3.5 py-2 text-xs font-bold text-[#101D38] shadow-2xs active:bg-[#efeae0]"
              >
                <Icon className="h-4 w-4 text-[#23785B]" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 4. Core Member Services Grid */}
      <section className="px-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#101D38]">{dict.home.servicesTitle}</h2>
          <Link href="/community-directory" className="text-xs font-bold text-[#23785B]">
            {dict.home.viewAll} →
          </Link>
        </div>

        {filteredServices.length === 0 ? (
          <Card className="p-5 text-center space-y-2">
            <p className="text-sm font-semibold text-[#101D38]">{dict.easyDashboard.noServiceMatch}</p>
            <Button size="sm" variant="outline" onClick={() => setSearchQuery('')}>
              {dict.easyDashboard.clearSearch}
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {filteredServices.map((svc) => {
              const Icon = svc.icon;
              return (
                <Link
                  key={svc.href}
                  href={svc.href}
                  className="rounded-2xl border border-[#e5dfd0] bg-white p-3.5 flex flex-col justify-between gap-2 min-h-[108px] active:bg-[#F7F6F1] transition-colors shadow-2xs"
                >
                  <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${svc.iconBg}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#101D38] leading-snug line-clamp-1">
                      {svc.title}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#475569] leading-snug line-clamp-2">
                      {svc.desc}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Important Announcements */}
      {announcements.length > 0 && (
        <section className="px-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#101D38] flex items-center gap-1.5">
              <Bell className="h-4 w-4 text-[#D6AD4B]" />
              <span>{dict.mobile.latestAnnouncements}</span>
            </h2>
            <Link href="/news" className="text-xs font-bold text-[#23785B]">
              {dict.home.viewAll} →
            </Link>
          </div>
          <div className="space-y-2">
            {announcements.map((a) => {
              const title =
                locale === 'gu'
                  ? a.titleGu || a.titleEn
                  : locale === 'hi'
                    ? a.titleHi || a.titleEn
                    : a.titleEn;
              const body =
                locale === 'gu'
                  ? a.bodyGu || a.bodyEn
                  : locale === 'hi'
                    ? a.bodyHi || a.bodyEn
                    : a.bodyEn;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedAnnouncementId(a.id)}
                  className="w-full text-left rounded-2xl border border-[#e5dfd0] bg-white p-3.5 space-y-1 cursor-pointer active:bg-[#F7F6F1]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={a.isPinned ? 'gold' : 'green'}>{a.category}</Badge>
                    <span className="text-[11px] text-[#475569]">
                      {new Date(a.publishedAt || a.createdAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#101D38]">{title}</div>
                  <p className="text-xs text-[#475569] line-clamp-2">{body}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 6. Upcoming Events */}
      {upcomingEvents.length > 0 && (
        <section className="px-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#101D38]">{dict.mobile.upcomingEventsTitle}</h2>
            <Link href="/events" className="text-xs font-bold text-[#23785B]">
              {dict.home.viewAll} →
            </Link>
          </div>
          <div className="space-y-2.5">
            {upcomingEvents.map((ev) => (
              <Link
                key={ev.id}
                href="/events"
                className="flex items-center justify-between gap-3 rounded-2xl border border-[#e5dfd0] bg-white p-3.5 active:bg-[#F7F6F1]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#23785B]">
                    {new Date(ev.startAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </div>
                  <div className="text-sm font-bold text-[#101D38] truncate">
                    {pickLocalizedField(ev, 'title', locale)}
                  </div>
                  <div className="text-xs text-[#475569] flex items-center gap-1 truncate">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D6AD4B]" />
                    <span className="truncate">{ev.venue}, {ev.city}</span>
                  </div>
                </div>
                <span className="shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#101D38] text-[#D6AD4B]">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Announcement Detail Modal */}
      {selectedAnnouncement && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/55 p-3"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedAnnouncementId(null)}
        >
          <Card
            className="w-full p-5 space-y-3 border-2 border-[#D6AD4B] max-h-[80vh] overflow-y-auto animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <Badge tone={selectedAnnouncement.isPinned ? 'gold' : 'green'}>
                {selectedAnnouncement.category}
              </Badge>
              <button
                type="button"
                onClick={() => setSelectedAnnouncementId(null)}
                aria-label={dict.mobile.close}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F7F6F1] text-[#101D38]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 className="text-lg font-bold text-[#101D38]">
              {locale === 'gu'
                ? selectedAnnouncement.titleGu || selectedAnnouncement.titleEn
                : locale === 'hi'
                  ? selectedAnnouncement.titleHi || selectedAnnouncement.titleEn
                  : selectedAnnouncement.titleEn}
            </h3>
            <p className="text-sm text-[#475569] whitespace-pre-line leading-relaxed">
              {locale === 'gu'
                ? selectedAnnouncement.bodyGu || selectedAnnouncement.bodyEn
                : locale === 'hi'
                  ? selectedAnnouncement.bodyHi || selectedAnnouncement.bodyEn
                  : selectedAnnouncement.bodyEn}
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}

function cmsHomeVisible(data: HomepagePayload | undefined): boolean {
  return data?.cmsHomepage?.showCommunityStats !== false;
}
