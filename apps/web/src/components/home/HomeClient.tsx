'use client';

import React from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  Compass,
  Droplets,
  GraduationCap,
  Heart,
  HeartHandshake,
  History,
  Images,
  MapPin,
  Radio,
  Target,
} from 'lucide-react';
import { SupportedLocale } from '@babar/config';
import { apiFetch } from '@/lib/api';
import { formatStatsErrorDescription } from '@/lib/homepage-error';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { ErrorState, Skeleton } from '@/components/loading';
import { AnimatedCounter } from '@/components/home/AnimatedCounter';
import { HeroImageCarousel } from '@/components/home/HeroImageCarousel';
import { CommunityVisualFrame } from '@/components/media/CommunityVisualFrame';
import { HomepagePayload } from '@/components/home/HomepageTypes';
import { MobileHomeExperience } from '@/components/home/MobileHomeExperience';

const HomeEventsAndNewsSection = dynamic(
  () =>
    import('@/components/home/HomeCommunitySections').then(
      (m) => m.HomeEventsAndNewsSection,
    ),
  { ssr: true },
);

const HomeGalleryShowcase = dynamic(
  () =>
    import('@/components/home/HomeGalleryShowcase').then(
      (m) => m.HomeGalleryShowcase,
    ),
  { ssr: false, loading: () => <div className="mx-auto max-w-7xl px-4 py-14"><Skeleton className="h-64 w-full rounded-xl" /></div> },
);

const HomeLeadershipAndCitiesSection = dynamic(
  () =>
    import('@/components/home/HomeCommunitySections').then(
      (m) => m.HomeLeadershipAndCitiesSection,
    ),
  { ssr: false, loading: () => <div className="mx-auto max-w-7xl px-4 py-14"><Skeleton className="h-64 w-full rounded-xl" /></div> },
);

const HomeOpportunitiesAndImpactSection = dynamic(
  () =>
    import('@/components/home/HomeCommunitySections').then(
      (m) => m.HomeOpportunitiesAndImpactSection,
    ),
  { ssr: false, loading: () => <div className="mx-auto max-w-7xl px-4 py-14"><Skeleton className="h-64 w-full rounded-xl" /></div> },
);

const HomeContactSection = dynamic(
  () =>
    import('@/components/home/HomeContactSection').then(
      (m) => m.HomeContactSection,
    ),
  { ssr: false, loading: () => <div className="mx-auto max-w-7xl px-4 py-14"><Skeleton className="h-64 w-full rounded-xl" /></div> },
);

export function HomeClient({
  initialData,
  initialLocale,
}: {
  initialData?: HomepagePayload;
  initialLocale: SupportedLocale;
}) {
  const { locale, dict, user } = useApp();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['homepage', locale],
    queryFn: () => apiFetch<HomepagePayload>(`/cms/homepage?locale=${locale}`),
    initialData: locale === initialLocale ? initialData : undefined,
    staleTime: 30_000,
  });

  const services = [
    {
      icon: Building2,
      title: dict.nav.communityDirectory,
      desc: dict.home.communityDirectoryDesc,
      href: '/community-directory',
      badge: dict.nav.communityMenu,
      accent: 'text-[#101E38] bg-[#D6AD4B]/25',
    },
    {
      icon: Heart,
      title: dict.nav.matrimonial,
      desc: dict.home.matrimonialDesc,
      href: user ? '/matrimonial' : '/matrimonial-info',
      badge: 'Verified Seva',
      accent: 'text-[#101E38] bg-[#D6AD4B]/25',
    },
    {
      icon: BookOpen,
      title: dict.nav.students,
      desc: dict.mobile.descEducation,
      href: '/students-education',
      accent: 'text-[#23785B] bg-[#23785B]/15',
    },
    {
      icon: Award,
      title: dict.nav.scholarships,
      desc: dict.mobile.descScholarships,
      href: '/scholarships',
      accent: 'text-[#101E38] bg-[#101E38]/10',
    },
    {
      icon: Briefcase,
      title: dict.nav.careers,
      desc: dict.mobile.descCareers,
      href: '/jobs',
      accent: 'text-[#101E38] bg-[#D6AD4B]/25',
    },
    {
      icon: HeartHandshake,
      title: dict.nav.welfare,
      desc: dict.home.welfareDesc,
      href: '/welfare',
      accent: 'text-[#23785B] bg-[#23785B]/15',
    },
    {
      icon: Droplets,
      title: dict.nav.bloodDonors,
      desc: dict.mobile.descBlood,
      href: '/blood-donors',
      accent: 'text-red-800 bg-red-100',
    },
    {
      icon: Compass,
      title: dict.nav.careerMentorship,
      desc: dict.home.careerMentorshipDesc,
      href: '/careers',
      accent: 'text-[#23785B] bg-[#23785B]/15',
    },
  ];

  const photos = data?.galleryPreview || [];
  const cmsHome = data?.cmsHomepage;
  const galleryShowcaseItems =
    cmsHome?.heroImageUrl && cmsHome.heroImageUrl.trim()
      ? photos
      : photos.length > 1
        ? photos.slice(1)
        : photos;
  const featuredEvent = data?.upcomingEvents?.[0] || data?.pastEvents?.[0] || null;
  const activeLiveTitle = data?.activeLiveEvent
    ? pickLocalizedField(data.activeLiveEvent, 'title', locale)
    : null;

  const statItems = [
    { label: dict.home.verifiedMembers, value: data?.stats.verifiedMembersCount ?? 0, tone: 'text-[#101E38]' },
    { label: dict.home.registeredFamilies, value: data?.stats.familiesCount ?? 0, tone: 'text-[#101E38]' },
    { label: dict.home.communityCities, value: data?.stats.activeCitiesCount ?? 0, tone: 'text-[#8A5A00]' },
    {
      label: dict.home.scholarshipsAwarded,
      value: data?.stats.scholarshipsAwardedCount ?? data?.stats.activeScholarshipsCount ?? 0,
      tone: 'text-[#23785B]',
    },
    { label: dict.home.publishedEvents, value: data?.stats.publishedEventsCount ?? 0, tone: 'text-[#101E38]' },
    { label: dict.home.bloodDonors, value: data?.stats.availableBloodDonorsCount ?? 0, tone: 'text-red-700' },
  ];

  const heroBadge =
    (locale === 'gu'
      ? cmsHome?.heroBadgeGu
      : locale === 'hi'
        ? cmsHome?.heroBadgeHi
        : cmsHome?.heroBadge) || dict.hero.badge;
  const heroTitle =
    (locale === 'gu'
      ? cmsHome?.heroHeadlineGu
      : locale === 'hi'
        ? cmsHome?.heroHeadlineHi
        : cmsHome?.heroHeadline) || dict.hero.title;
  const heroSubtitle =
    (locale === 'gu'
      ? cmsHome?.heroSubheadlineGu
      : locale === 'hi'
        ? cmsHome?.heroSubheadlineHi
        : cmsHome?.heroSubheadline) || dict.hero.subtitle;
  const introTitle =
    (locale === 'gu'
      ? cmsHome?.introTitleGu
      : locale === 'hi'
        ? cmsHome?.introTitleHi
        : cmsHome?.introTitle) || dict.hero.intro;
  const introDesc =
    (locale === 'gu'
      ? cmsHome?.introDescriptionGu
      : locale === 'hi'
        ? cmsHome?.introDescriptionHi
        : cmsHome?.introDescription) || dict.brand.subTagline;

  const primaryCtaHref = user ? '/dashboard' : cmsHome?.primaryCtaUrl || '/register';
  const primaryCtaText = user
    ? dict.nav.memberPortal
    : (locale === 'en' && cmsHome?.primaryCtaLabel) || dict.hero.ctaPrimary;
  const secondaryCtaHref = cmsHome?.secondaryCtaUrl || '#services';
  const secondaryCtaText = (locale === 'en' && cmsHome?.secondaryCtaLabel) || dict.hero.ctaSecondary;

  return (
    <div className="bg-[#F7F6F1]">
      {/* Mobile-First Member App Home (< 768px) */}
      <div className="md:hidden">
        <MobileHomeExperience
          data={data}
          isLoading={isLoading}
          isError={isError}
          error={error}
          onRetry={() => refetch()}
          locale={locale}
          dict={dict}
          user={user}
        />
      </div>

      {/* Preserved Editorial Desktop Website (>= 768px) */}
      <div className="hidden md:block">
      {/* 1. PREMIUM HERO SECTION */}
      <section className="relative bg-[#101E38] text-white border-b-4 border-[#D6AD4B] overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(214,173,75,0.12),transparent_60%)] pointer-events-none"
        />
        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:py-16 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* LEFT: Editorial Typography + Verified Actions */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D6AD4B]/40 bg-[#18294A] px-3.5 py-1.5 text-xs font-semibold text-[#F6CA6E]">
              <span className="h-2 w-2 rounded-full bg-[#F6CA6E]" />
              <span>{heroBadge}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight leading-[1.12] text-white">
              {heroTitle}
            </h1>

            <p className="text-base sm:text-lg font-medium text-[#F6CA6E] leading-snug">
              {introTitle}
            </p>

            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
              {heroSubtitle}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link href={primaryCtaHref}>
                <Button variant="gold" size="lg">
                  {primaryCtaText}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link href={secondaryCtaHref}>
                <Button variant="outlineDark" size="lg">
                  {secondaryCtaText}
                </Button>
              </Link>
              <Link href="/gallery">
                <Button variant="secondary" size="lg">
                  <Images className="h-4 w-4" aria-hidden="true" />
                  {dict.hero.ctaGallery}
                </Button>
              </Link>
            </div>

            {activeLiveTitle && (
              <Link
                href="/live"
                className="inline-flex items-center gap-2 rounded-xl bg-red-600/95 hover:bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-md"
              >
                <Radio className="h-4 w-4 animate-pulse" aria-hidden="true" />
                <span>{dict.gallery.liveNow}: {activeLiveTitle}</span>
              </Link>
            )}
          </div>

          {/* RIGHT: Interactive Hero Carousel + Event Spotlight */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl bg-[#18294A] border border-[#D6AD4B]/35 p-4 sm:p-5 shadow-2xl space-y-4">
              <HeroImageCarousel
                banners={data?.banners}
                cmsHeroUrl={cmsHome?.heroImageUrl}
                photos={photos}
                locale={locale}
                fallbackCaption={dict.hero.collageCaption}
              />

              {featuredEvent && (
                <div className="rounded-xl bg-[#101E38]/90 border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div suppressHydrationWarning className="text-[11px] font-semibold uppercase tracking-wider text-[#F6CA6E]">
                      {featuredEvent.category.replace('_', ' ')} •{' '}
                      {new Date(featuredEvent.startAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </div>
                    <div className="text-sm font-bold text-white truncate">
                      {pickLocalizedField(featuredEvent, 'title', locale)}
                    </div>
                    <div className="text-[11px] text-slate-200 flex items-center gap-1 mt-0.5">
                      <MapPin className="h-3 w-3 text-[#F6CA6E]" aria-hidden="true" /> {featuredEvent.venue}, {featuredEvent.city}
                    </div>
                  </div>
                  <Link href="/events">
                    <Button variant="gold" size="sm">
                      {dict.home.viewDetails} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. COMMUNITY STATISTICS */}
      {cmsHome?.showCommunityStats !== false && (
        <section aria-label="Community Statistics" className="mx-auto max-w-7xl px-4 -mt-7 relative z-10">
          <Card className="p-5 sm:p-6 bg-white border-[#D6AD4B]/50 shadow-md">
            {isLoading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="p-2 space-y-2">
                    <Skeleton className="h-8 w-20 rounded-md" />
                    <Skeleton className="h-3.5 w-28 rounded" />
                  </div>
                ))}
              </div>
            ) : isError ? (
              <ErrorState
                title="Unable to load community statistics"
                description={formatStatsErrorDescription(error)}
                onRetry={() => refetch()}
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[#efeae0]">
                {statItems.map((st) => (
                  <div key={st.label} className="pt-2 sm:pt-0 sm:px-3 first:pl-0">
                    <div className={`text-2xl sm:text-3xl font-extrabold ${st.tone}`}>
                      <AnimatedCounter value={st.value} />
                    </div>
                    <div className="mt-1 text-xs font-medium text-[#475569]">
                      {st.label}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>
      )}

      {/* 3. ABOUT BABAR SAMAJ */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:pt-16 pb-4">
        <Card className="overflow-hidden border-[#D6AD4B]/40 bg-white p-6 sm:p-8 lg:p-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <CommunityVisualFrame
                imageUrl={cmsHome?.introImageUrl || photos[1]?.thumbnailUrl || photos[1]?.mediaUrl}
                alt={dict.home.aboutSectionTitle}
                category="culture"
                caption={dict.home.aboutSectionLabel}
                aspectClass="aspect-[16/11]"
              />
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="gold">{dict.home.aboutSectionLabel}</Badge>
                <span className="text-xs font-semibold text-[#23785B]">
                  {dict.brand.trustLabel}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#101E38] leading-tight">
                {dict.home.aboutSectionTitle}
              </h2>
              <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
                {introDesc}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F1] p-4 space-y-1.5">
                  <div className="text-xs font-bold text-[#101E38] flex items-center gap-1.5">
                    <History className="h-4 w-4 text-[#D6AD4B]" aria-hidden="true" />
                    {dict.home.aboutHistoryLabel}
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {dict.home.aboutHistoryDesc}
                  </p>
                </div>

                <div className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F1] p-4 space-y-1.5">
                  <div className="text-xs font-bold text-[#101E38] flex items-center gap-1.5">
                    <Target className="h-4 w-4 text-[#23785B]" aria-hidden="true" />
                    {dict.home.aboutValuesLabel}
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {dict.home.aboutValuesDesc}
                  </p>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap gap-3">
                <Link href="/about">
                  <Button variant="primary" size="sm">
                    {dict.home.readFullStory} <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
                <Link href="/about#history">
                  <Button variant="outline" size="sm">{dict.nav.history}</Button>
                </Link>
                <Link href="/about#mission-vision">
                  <Button variant="outline" size="sm">{dict.nav.mission}</Button>
                </Link>
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* 3. COMMUNITY SERVICES DISCOVERY */}
      <section id="services" className="mx-auto max-w-7xl px-4 py-14 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#1A5C46]">
              {dict.nav.services}
            </span>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#111D35]">
              {dict.home.servicesTitle}
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#475569]">
              {dict.home.servicesSubtitle}
            </p>
          </div>
          <Link href={user ? '/dashboard' : '/login'}>
            <Button variant="outline" size="sm">
              {user ? dict.nav.memberPortal : dict.nav.login}
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
          {services.slice(0, 2).map((svc) => {
            const Icon = svc.icon;
            return (
              <Card
                key={svc.href + svc.title}
                className="p-6 sm:p-7 bg-white border-[#e5dfd0] hover:border-[#D6AA48] transition-all flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className={`inline-flex h-12 w-12 items-center justify-center rounded-xl ${svc.accent}`}>
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    {svc.badge && <Badge tone="gold">{svc.badge}</Badge>}
                  </div>
                  <h3 className="text-xl font-bold text-[#111D35]">{svc.title}</h3>
                  <p className="text-sm text-[#475569] leading-relaxed">{svc.desc}</p>
                </div>
                <Link
                  href={svc.href}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-[#111D35] hover:text-[#1A5C46]"
                >
                  {dict.home.learnMore} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Card>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {services.slice(2).map((svc) => {
            const Icon = svc.icon;
            return (
              <Card
                key={svc.href + svc.title}
                className="p-5 bg-white border-[#e5dfd0] hover:border-[#D6AA48] transition-colors flex flex-col justify-between gap-4"
              >
                <div>
                  <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${svc.accent} mb-3`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-bold text-[#111D35]">{svc.title}</h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-[#475569] leading-relaxed">
                    {svc.desc}
                  </p>
                </div>
                <Link
                  href={svc.href}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#111D35] hover:text-[#1A5C46]"
                >
                  {dict.home.learnMore} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 4. UPCOMING EVENTS & ANNOUNCEMENTS */}
      <HomeEventsAndNewsSection
        data={data}
        isLoading={isLoading}
        locale={locale}
        dict={dict}
        isAuthenticated={Boolean(user)}
      />

      {/* 5. COMMUNITY GALLERY */}
      <HomeGalleryShowcase
        items={galleryShowcaseItems}
        categories={data?.galleryCategories || []}
        activeLiveTitle={activeLiveTitle}
        isLoading={isLoading}
        locale={locale}
        dict={dict}
      />

      {/* 6. VERIFIED LEADERSHIP & CITY-WISE NETWORK */}
      <HomeLeadershipAndCitiesSection
        data={data}
        isLoading={isLoading}
        locale={locale}
        dict={dict}
      />

      {/* 7. JOBS, SCHOLARSHIPS, WELFARE IMPACT & COMMUNITY SHARE */}
      <HomeOpportunitiesAndImpactSection
        data={data}
        isLoading={isLoading}
        locale={locale}
        dict={dict}
        isAuthenticated={Boolean(user)}
      />

      {/* 8. OFFICIAL CONTACT & COMMUNITY SUPPORT */}
      <HomeContactSection publicSettings={data?.publicSettings} />
      </div>
    </div>
  );
}
