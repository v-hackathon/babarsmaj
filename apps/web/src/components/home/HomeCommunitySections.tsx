'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  Calendar,
  Clock,
  Droplets,
  GraduationCap,
  HeartHandshake,
  MapPin,
  Megaphone,
  MessageSquare,
  Pin,
  PlusCircle,
  ShieldCheck,
  ThumbsUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { Dictionary, pickLocalizedField } from '@/lib/i18n';
import { SupportedLocale } from '@babar/config';
import { Badge, Button, Card } from '@/components/ui/primitives';
import {
  CardSkeleton,
  EventCardSkeleton,
  JobCardSkeleton,
  LazyImage,
  ProfileSkeleton,
} from '@/components/loading';
import { CommunityVisualFrame } from '@/components/media/CommunityVisualFrame';
import { HomepagePayload } from './HomepageTypes';

export function HomeEventsAndNewsSection({
  data,
  isLoading,
  locale,
  dict,
  isAuthenticated,
}: {
  data?: HomepagePayload;
  isLoading: boolean;
  locale: SupportedLocale;
  dict: Dictionary;
  isAuthenticated: boolean;
}) {
  const upcoming = data?.upcomingEvents || [];
  const past = data?.pastEvents || [];
  const announcements = data?.announcements || [];

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* LEFT 7 COLS: UPCOMING & PAST EVENTS */}
        <div className="lg:col-span-7 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#237A5B]">
                {dict.nav.events}
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#111D35] flex items-center gap-2">
                {dict.home.upcomingEventsTitle}
              </h2>
            </div>
            <Link href="/events" className="text-sm font-semibold text-[#237A5B] hover:underline inline-flex items-center gap-1">
              {dict.home.viewAll} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <EventCardSkeleton count={2} />
          ) : upcoming.length === 0 ? (
            <Card className="p-6 bg-white border-dashed border-[#d6cfc0] text-center space-y-2">
              <Calendar className="mx-auto h-8 w-8 text-[#D6AA48]" />
              <h3 className="text-sm font-bold text-[#111D35]">
                No upcoming community events scheduled right now
              </h3>
              <p className="text-xs text-[#475569] max-w-md mx-auto">
                Published cultural gatherings, student summits, and conventions appear here as soon as dates are announced.
              </p>
              <div className="pt-1">
                <Link href="/events">
                  <Button variant="outline" size="sm">{dict.nav.events}</Button>
                </Link>
              </div>
            </Card>
          ) : (
            <div className="space-y-4">
              {upcoming.map((ev, idx) => {
                const photoUrl = ev.galleryItems?.[0]?.imageUrl || null;
                const isFeatured = idx === 0;
                const regLabel = ev.isRegistrationOpen === false ? 'Closed' : 'Open';

                return (
                  <Card
                    key={ev.id}
                    className={`overflow-hidden bg-white transition-all ${
                      isFeatured ? 'border-[#D6AA48] shadow-sm' : 'border-[#e5dfd0]'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12">
                      <div className="sm:col-span-4 p-3 sm:pr-0">
                        <CommunityVisualFrame
                          imageUrl={photoUrl}
                          alt={pickLocalizedField(ev, 'title', locale)}
                          category="convention"
                          aspectClass="h-full min-h-[150px] w-full"
                        />
                      </div>
                      <div className="p-5 flex flex-col justify-between gap-3 sm:col-span-8">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isFeatured && <Badge tone="gold">{dict.home.featuredEvent}</Badge>}
                              <Badge tone="navy">{ev.category.replace('_', ' ')}</Badge>
                            </div>
                            <Badge tone={regLabel === 'Open' ? 'green' : 'slate'}>
                              Registration: {regLabel}
                            </Badge>
                          </div>

                          <h3 className="mt-2.5 text-lg font-bold text-[#111D35]">
                            {pickLocalizedField(ev, 'title', locale)}
                          </h3>
                          <p className="mt-1 text-xs sm:text-sm text-[#475569] line-clamp-2">
                            {pickLocalizedField(ev, 'description', locale)}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-[#f1ecdf] flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-0.5 text-xs text-[#17243A]">
                            <div className="flex items-center gap-1.5">
                              <Calendar className="h-3.5 w-3.5 text-[#8A5A00]" aria-hidden="true" />
                              <span suppressHydrationWarning>
                                {new Date(ev.startAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[#475569]">
                              <MapPin className="h-3.5 w-3.5 text-[#237A5B]" />
                              <span>{ev.venue}, {ev.city}</span>
                              {typeof ev._count?.registrations === 'number' && (
                                <span>• {ev._count.registrations} registered</span>
                              )}
                            </div>
                          </div>
                          <Link href={isAuthenticated ? '/conventions' : '/events'}>
                            <Button size="sm" variant={isFeatured ? 'gold' : 'outline'}>
                              {dict.home.viewDetails}
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Expired Events cleanly separated into Past Events */}
          {past.length > 0 && (
            <div className="pt-2 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                {dict.home.pastEventsTitle}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {past.map((ev) => (
                  <Link
                    key={ev.id}
                    href="/live"
                    className="rounded-xl border border-[#e5dfd0] bg-white p-3.5 hover:border-[#D6AA48] transition-colors"
                  >
                    <div suppressHydrationWarning className="text-[11px] text-[#475569] font-medium">
                      {new Date(ev.startAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })} • {ev.city}
                    </div>
                    <div className="mt-1 text-xs font-bold text-[#111D35] line-clamp-2">
                      {pickLocalizedField(ev, 'title', locale)}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT 5 COLS: NEWS & ANNOUNCEMENTS */}
        <div className="lg:col-span-5 space-y-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#8A5A00]">
                {dict.nav.news}
              </span>
              <h2 className="mt-1 text-2xl font-bold text-[#111D35] flex items-center gap-2">
                <Megaphone className="h-5 w-5 text-[#237A5B]" />
                {dict.home.newsTitle}
              </h2>
            </div>
            <Link href="/news" className="text-sm font-semibold text-[#237A5B] hover:underline">
              {dict.home.viewAll} →
            </Link>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              <CardSkeleton hasImage={false} hasButton={false} lines={2} />
              <CardSkeleton hasImage={false} hasButton={false} lines={2} />
            </div>
          ) : announcements.length === 0 ? (
            <Card className="p-6 bg-white text-center text-sm text-[#475569]">
              No community notices published yet.
            </Card>
          ) : (
            <div className="space-y-3">
              {announcements.map((ann) => (
                <Card
                  key={ann.id}
                  className={`p-4 sm:p-5 bg-white ${
                    ann.isPinned ? 'border-[#D6AA48] bg-[#FBF6EE]/60' : 'border-[#e5dfd0]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-1.5">
                      {ann.isPinned && (
                        <Badge tone="gold">
                          <Pin className="h-3 w-3 mr-1" /> {dict.home.pinnedNotice}
                        </Badge>
                      )}
                      <Badge tone="navy">{ann.category}</Badge>
                    </div>
                    <span suppressHydrationWarning className="text-[11px] text-[#475569]">
                      {new Date(ann.publishedAt || ann.createdAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[#111D35]">
                    {pickLocalizedField(ann, 'title', locale)}
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-[#475569] line-clamp-3 leading-relaxed">
                    {pickLocalizedField(ann, 'body', locale)}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function HomeLeadershipAndCitiesSection({
  data,
  isLoading,
  locale,
  dict,
}: {
  data?: HomepagePayload;
  isLoading: boolean;
  locale: SupportedLocale;
  dict: Dictionary;
}) {
  // Explicitly filter out any placeholder/unverified entries
  const verifiedLeaders = (data?.leadership || []).filter((l) => !l.isPlaceholder);
  const cities = data?.cityNetwork || [];

  return (
    <>
      {/* 9. COMMUNITY LEADERSHIP (ONLY renders verified office bearers, NEVER fake/CMS placeholder labels) */}
      {(isLoading || verifiedLeaders.length > 0) && (
        <section className="bg-white border-y border-[#e5dfd0] py-14 sm:py-16">
          <div className="mx-auto max-w-7xl px-4">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-8">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#237A5B]">
                  {dict.nav.leadership}
                </span>
                <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#111D35] flex items-center gap-2">
                  <Users className="h-6 w-6 text-[#D6AA48]" />
                  {dict.home.leadershipTitle}
                </h2>
              </div>
              <Link href="/leadership" className="text-sm font-semibold text-[#237A5B] hover:underline inline-flex items-center gap-1">
                {dict.home.viewAll} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <ProfileSkeleton />
                <ProfileSkeleton />
                <ProfileSkeleton />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {verifiedLeaders.map((leader) => (
                  <Card key={leader.id} className="p-5 bg-[#F7F6F2]/70 border-[#e5dfd0] flex flex-col">
                    <div className="flex items-center gap-3.5 mb-3">
                      {leader.photoUrl ? (
                        <div className="h-14 w-14 rounded-full overflow-hidden border-2 border-[#D6AA48] shrink-0 bg-[#111D35]">
                          <LazyImage
                            src={leader.photoUrl}
                            alt={leader.fullName}
                            aspectClass="h-14 w-14"
                          />
                        </div>
                      ) : (
                        <div className="h-14 w-14 rounded-full bg-[#111D35] border-2 border-[#D6AA48] text-[#D6AA48] flex items-center justify-center font-bold text-base shrink-0">
                          {leader.fullName
                            .split(' ')
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')
                            .toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#111D35] truncate">
                          {leader.fullName}
                        </h3>
                        <div className="text-xs font-semibold text-[#237A5B] truncate">
                          {pickLocalizedField(leader, 'designation', locale)}
                        </div>
                        {leader.city && (
                          <div className="text-[11px] text-[#475569] flex items-center gap-1 mt-0.5">
                            <MapPin className="h-3 w-3" /> {leader.city}
                          </div>
                        )}
                      </div>
                    </div>
                    {pickLocalizedField(leader, 'bio', locale) && (
                      <p className="text-xs text-[#17243A] leading-relaxed line-clamp-3">
                        {pickLocalizedField(leader, 'bio', locale)}
                      </p>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 10. CITY-WISE COMMUNITY NETWORK */}
      {(isLoading || cities.length > 0) && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#237A5B]">
                Regional Chapters
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#111D35]">
                {dict.home.cityNetworkTitle}
              </h2>
              <p className="mt-1 text-sm text-[#475569] max-w-2xl">
                {dict.home.cityNetworkSubtitle}
              </p>
            </div>
            <Link href="/members-directory" className="text-sm font-semibold text-[#237A5B] hover:underline inline-flex items-center gap-1">
              {dict.nav.members} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <ProfileSkeleton />
              <ProfileSkeleton />
              <ProfileSkeleton />
              <ProfileSkeleton />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {cities.map((c) => (
                <Card key={c.id} className="p-5 bg-white border-[#e5dfd0] hover:border-[#D6AA48] transition-colors flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-[#111D35] flex items-center gap-1.5">
                          <MapPin className="h-4 w-4 text-[#D6AA48] shrink-0" />
                          {c.name}
                        </h3>
                        <p className="text-[11px] text-[#475569]">
                          {[c.district, c.state].filter(Boolean).join(', ')}
                        </p>
                      </div>
                      <Badge tone={c.isFallbackCentral ? 'gold' : 'green'}>
                        {c.verifiedMembersCount} verified
                      </Badge>
                    </div>

                    <div className="pt-2 border-t border-[#f1ecdf] text-xs space-y-1">
                      <div className="flex items-center justify-between text-[#17243A]">
                        <span className="text-[#475569]">Team Leads:</span>
                        <span className="font-semibold">{c.teamSize} active</span>
                      </div>
                      {c.convenorName && (
                        <div className="text-[#111D35] truncate">
                          <span className="text-[#475569]">Convenor: </span>
                          <strong>{c.convenorName}</strong>
                        </div>
                      )}
                    </div>

                    {c.activeDepartments.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {c.activeDepartments.slice(0, 3).map((dept) => (
                          <span
                            key={dept}
                            className="rounded bg-[#F7F6F2] px-2 py-0.5 text-[10px] font-medium text-[#17243A]"
                          >
                            {dept}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <Link href={`/members-directory?city=${encodeURIComponent(c.name)}`}>
                    <Button variant="outline" size="sm" className="w-full">
                      {dict.home.exploreCity}
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}

export function HomeOpportunitiesAndImpactSection({
  data,
  isLoading,
  locale,
  dict,
  isAuthenticated,
}: {
  data?: HomepagePayload;
  isLoading: boolean;
  locale: SupportedLocale;
  dict: Dictionary;
  isAuthenticated: boolean;
}) {
  const jobs = data?.latestJobs || [];
  const scholarships = data?.scholarships || [];
  const conventions = data?.upcomingConventions || [];
  const posts = data?.communitySharePreview || [];

  return (
    <>
      {/* 11. JOBS & CAREERS HIGHLIGHT */}
      <section className="bg-white border-y border-[#e5dfd0] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#237A5B]">
                {dict.nav.jobs}
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#111D35]">
                {dict.home.jobsHighlightTitle}
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                {dict.home.jobsHighlightSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={isAuthenticated ? '/jobs?tab=hiring' : '/login'}>
                <Button variant="gold" size="sm">
                  <PlusCircle className="h-3.5 w-3.5" /> {dict.home.postJobCta}
                </Button>
              </Link>
              <Link href="/jobs">
                <Button variant="outline" size="sm">
                  {dict.home.viewAll} <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>

          {isLoading ? (
            <JobCardSkeleton count={2} />
          ) : jobs.length === 0 ? (
            <Card className="p-6 bg-[#F7F6F2] flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-[#475569]">{dict.jobs.noJobs}</p>
              <Link href="/jobs">
                <Button variant="primary" size="sm">{dict.nav.jobs}</Button>
              </Link>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {jobs.map((job) => (
                <Card key={job.id} className="p-5 bg-[#F7F6F2]/60 border-[#e5dfd0] hover:border-[#D6AA48] transition-colors flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="navy">{job.jobType.replace('_', ' ')}</Badge>
                      {job.applicationExpiry && (
                        <span className="text-[11px] text-[#475569] flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Apply by {new Date(job.applicationExpiry).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-[#111D35]">
                      {job.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569]">
                      <span className="inline-flex items-center gap-1 text-[#17243A] font-medium">
                        <Building2 className="h-3.5 w-3.5 text-[#D6AA48]" />
                        {job.companyName || job.employer?.companyName}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#237A5B]" />
                        {job.locationCity}{job.isRemote ? ' / Remote' : ''}
                      </span>
                      {job.experienceRange && (
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="h-3.5 w-3.5" /> {job.experienceRange}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[#e5dfd0] flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#237A5B]">
                      {job.salaryRange || 'Compensation disclosed on review'}
                    </span>
                    <Link href={job.slug ? `/jobs/${job.slug}` : '/jobs'}>
                      <Button size="sm" variant="primary">{dict.jobs.applyNow}</Button>
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 12. SCHOLARSHIPS & EDUCATION */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#237A5B]">
              {dict.nav.students}
            </span>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#111D35]">
              {dict.home.scholarshipsEducationTitle}
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              {dict.home.scholarshipsEducationSubtitle}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/scholarships">
              <Button variant="gold" size="sm">{dict.home.viewScholarships}</Button>
            </Link>
            <Link href="/students-education">
              <Button variant="outline" size="sm">{dict.home.exploreEducation}</Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <CardSkeleton hasImage={false} lines={3} />
                <CardSkeleton hasImage={false} lines={3} />
              </div>
            ) : scholarships.length === 0 ? (
              <Card className="p-6 bg-white text-sm text-[#475569]">
                No active scholarship cycles open currently. Check the Education page for academic support announcements.
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {scholarships.map((s) => (
                  <Card key={s.id} className="p-5 bg-white border-[#e5dfd0] flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone="green">{s.academicYear}</Badge>
                        <span className="text-xs font-bold text-[#111D35]">
                          ₹{Number(s.amountPerStudent).toLocaleString('en-IN')} / student
                        </span>
                      </div>
                      <h3 className="mt-2.5 text-base font-bold text-[#111D35] flex items-start gap-2">
                        <Award className="h-4 w-4 text-[#D6AA48] shrink-0 mt-1" />
                        <span>{pickLocalizedField(s, 'title', locale)}</span>
                      </h3>
                      <p className="mt-1.5 text-xs text-[#475569] line-clamp-2">
                        <strong>Eligibility:</strong> {s.eligibility}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#f1ecdf] flex items-center justify-between text-xs">
                      <span className="text-[#475569]">
                        Deadline: {new Date(s.deadline).toLocaleDateString()}
                      </span>
                      <Link href={isAuthenticated ? '/scholarships-portal' : '/scholarships'} className="font-semibold text-[#237A5B] hover:underline">
                        Apply →
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Students' Convention Updates */}
          <Card className="lg:col-span-4 p-6 bg-[#111D35] text-white border-[#D6AA48]/60 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#18294A] border border-[#D6AA48] text-[#D6AA48]">
                <GraduationCap className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold">{dict.nav.convention}</h3>
              {conventions.length > 0 ? (
                <div className="space-y-3 pt-1">
                  {conventions.map((conv) => (
                    <div key={conv.id} className="rounded-xl bg-[#18294A] p-3.5 border border-white/10">
                      <div className="text-[11px] font-semibold text-[#D6AA48]">
                        {conv.year} • {conv.city}
                      </div>
                      <div className="text-sm font-bold mt-0.5">
                        {pickLocalizedField(conv, 'title', locale)}
                      </div>
                      <div className="text-[11px] text-slate-300 mt-1">
                        {conv.venue} • {new Date(conv.startDate).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-300 leading-relaxed">
                  Annual Students&apos; Conventions unite youth, scholars, and mentors for recognition, career panels, and digital QR passes.
                </p>
              )}
            </div>
            <Link href="/students-convention">
              <Button variant="gold" size="sm" className="w-full">
                {dict.nav.convention} <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </Card>
        </div>
      </section>

      {/* 13. COMMUNITY IMPACT & WELFARE */}
      <section className="bg-[#111D35] text-white border-y-4 border-[#D6AA48] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#D6AA48]">
              {dict.nav.welfare}
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold leading-tight">
              {dict.home.welfareImpactTitle}
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {dict.home.welfareImpactSubtitle}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href="/welfare">
                <Button variant="gold" size="sm">
                  <HeartHandshake className="h-4 w-4" /> {dict.nav.welfare}
                </Button>
              </Link>
              <Link href="/blood-donors">
                <Button variant="outline" size="sm" className="bg-white/10 text-white border-white/25 hover:bg-white/20">
                  <Droplets className="h-4 w-4 text-red-400" /> {dict.nav.bloodDonors}
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#18294A] border border-white/10 p-5">
              <Droplets className="h-6 w-6 text-red-400 mb-2" />
              <div className="text-2xl font-bold text-white">
                {data?.stats.availableBloodDonorsCount ?? 0}
              </div>
              <div className="text-xs font-semibold text-[#D6AA48] mt-1">
                {dict.home.bloodDonors}
              </div>
              <p className="text-[11px] text-slate-300 mt-1">
                Consent-based donor alerts without exposing phone numbers.
              </p>
            </div>
            <div className="rounded-2xl bg-[#18294A] border border-white/10 p-5">
              <ShieldCheck className="h-6 w-6 text-[#237A5B] mb-2" />
              <div className="text-2xl font-bold text-white">
                {data?.stats.approvedWelfareCount ?? 0}
              </div>
              <div className="text-xs font-semibold text-[#D6AA48] mt-1">
                Approved Welfare Cases
              </div>
              <p className="text-[11px] text-slate-300 mt-1">
                Confidential medical, senior citizen &amp; emergency family aid.
              </p>
            </div>
            <div className="rounded-2xl bg-[#18294A] border border-white/10 p-5">
              <UserCheck className="h-6 w-6 text-[#D6AA48] mb-2" />
              <div className="text-2xl font-bold text-white">
                {data?.stats.activeVolunteersCount ?? 0}
              </div>
              <div className="text-xs font-semibold text-[#D6AA48] mt-1">
                Verified Volunteers
              </div>
              <p className="text-[11px] text-slate-300 mt-1">
                Community service teams active across city chapters.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 14. COMMUNITY SHARE */}
      <section className="bg-white border-b border-[#e5dfd0] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#237A5B]">
                Community Voices
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#111D35]">
                {dict.home.communityShareTitle}
              </h2>
              <p className="text-sm text-[#475569] mt-1">
                {dict.home.communityShareSubtitle}
              </p>
            </div>
            <Link href="/gallery?tab=community-share" className="text-sm font-semibold text-[#237A5B] hover:underline inline-flex items-center gap-1">
              {dict.home.viewAll} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <CardSkeleton hasImage={false} lines={2} />
              <CardSkeleton hasImage={false} lines={2} />
              <CardSkeleton hasImage={false} lines={2} />
            </div>
          ) : posts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {posts.map((post) => (
                <Card key={post.id} className="p-5 bg-[#F7F6F2]/75 border-[#e5dfd0] flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone="navy">{post.category.replace('_', ' ')}</Badge>
                      <span className="text-[11px] text-[#475569]">
                        {new Date(post.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    {post.media?.[0]?.url && !post.media[0].mimeType.startsWith('video/') && (
                      <div className="rounded-xl overflow-hidden border border-[#e5dfd0]">
                        <LazyImage
                          src={post.media[0].url}
                          alt={post.title}
                          aspectClass="aspect-[16/10]"
                        />
                      </div>
                    )}

                    <div>
                      <h3 className="text-base font-bold text-[#111D35] line-clamp-1">
                        {post.title}
                      </h3>
                      <p className="mt-1 text-xs sm:text-sm text-[#475569] line-clamp-2">
                        {post.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#e5dfd0] flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {post.author.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={post.author.photoUrl}
                          alt={post.author.fullName}
                          className="h-7 w-7 rounded-full object-cover border border-[#D6AA48] shrink-0"
                        />
                      ) : (
                        <div className="h-7 w-7 rounded-full bg-[#111D35] text-[#D6AA48] flex items-center justify-center text-[10px] font-bold shrink-0">
                          {post.author.fullName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="truncate">
                        <span className="font-semibold text-[#111D35]">{post.author.fullName}</span>
                        {post.author.city && (
                          <span className="text-[#475569]"> • {post.author.city}</span>
                        )}
                      </div>
                    </div>

                    <Link
                      href={`/gallery?tab=community-share&post=${post.id}`}
                      className="inline-flex items-center gap-2 text-[#237A5B] font-semibold shrink-0 hover:underline"
                    >
                      <span className="inline-flex items-center gap-1 text-[#475569]">
                        <ThumbsUp className="h-3 w-3" /> {post._count.likes}
                        <MessageSquare className="h-3 w-3 ml-1" /> {post._count.comments}
                      </span>
                      View Post
                    </Link>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="p-6 bg-[#F7F6F2] flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-[#475569]">{dict.communityShare.verifiedPrompt}</p>
              <Link href="/gallery?tab=community-share">
                <Button size="sm" variant="primary">{dict.nav.communityShare}</Button>
              </Link>
            </Card>
          )}
        </div>
      </section>
    </>
  );
}
