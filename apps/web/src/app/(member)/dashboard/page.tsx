'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  Bell,
  Briefcase,
  Calendar,
  Download,
  GraduationCap,
  Heart,
  HeartHandshake,
  Megaphone,
  UserCheck,
  Users,
} from 'lucide-react';
import { API_BASE, apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { DashboardSkeleton, ErrorState } from '@/components/loading';

export default function MemberDashboardPage() {
  const { user, dict, locale } = useApp();

  const { data: summary, isLoading, isError, refetch } = useQuery({
    queryKey: ['member-dashboard-summary'],
    queryFn: () => apiFetch<any>('/members/me/dashboard'),
  });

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
    <div className="space-y-5">
      {/* Member Welcome & Identity Hero */}
      <Card className="p-5 bg-[#101D35] text-white border-[#D6A84B]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A84B]">
              {dict.portal.welcome}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold mt-0.5 truncate">{displayName}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-200">
              <span className="rounded bg-[#172744] px-2.5 py-1 font-mono">
                {dict.portal.memberId}: <strong>{memberNumber}</strong>
              </span>
              {summary?.registeredCity && (
                <span className="rounded bg-[#172744] px-2.5 py-1">
                  City: <strong>{summary.registeredCity}</strong>
                </span>
              )}
              <Badge tone={verificationStatus === 'VERIFIED' ? 'green' : 'gold'}>
                {verificationStatus}
              </Badge>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link href="/profile">
              <Button variant="outline" size="sm" className="bg-white/10 text-white border-white/25 hover:bg-white/20">
                {dict.portal.editProfile}
              </Button>
            </Link>
            {verificationStatus === 'VERIFIED' && (
              <a href={`${API_BASE}/members/me/id-card?locale=${locale}`} target="_blank" rel="noreferrer">
                <Button variant="gold" size="sm">
                  <Download className="h-4 w-4" /> Member ID Card (PDF)
                </Button>
              </a>
            )}
          </div>
        </div>

        {/* Profile Completion Bar */}
        <div className="mt-4 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-200 font-medium">{dict.portal.completion}</span>
            <span className="font-bold text-[#D6A84B]">{completion}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#172744] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#D6A84B] transition-all"
              style={{ width: `${Math.min(100, Math.max(0, completion))}%` }}
            />
          </div>
        </div>
      </Card>

      {/* Live Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Notifications</span>
            <Bell className="h-4 w-4 text-[#D6A84B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">
            {summary?.unreadNotifications ?? 0}
          </div>
          <Link href="/notifications" className="mt-1 inline-block text-xs font-semibold text-[#28745B] hover:underline">
            View Inbox
          </Link>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Events / Passes</span>
            <Calendar className="h-4 w-4 text-[#28745B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">
            {eventRegsCount}
          </div>
          <Link href="/conventions" className="mt-1 inline-block text-xs font-semibold text-[#28745B] hover:underline">
            View Passes
          </Link>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Scholarships</span>
            <Award className="h-4 w-4 text-[#101D35]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">
            {scholarshipAppsCount}
          </div>
          <Link href="/scholarships-portal" className="mt-1 inline-block text-xs font-semibold text-[#28745B] hover:underline">
            Track Status
          </Link>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Job Applications</span>
            <Briefcase className="h-4 w-4 text-[#172744]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">
            {jobAppsCount}
          </div>
          <Link href="/jobs?tab=applications" className="mt-1 inline-block text-xs font-semibold text-[#28745B] hover:underline">
            My Jobs
          </Link>
        </Card>

        <Card className="p-4 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Family Profiles</span>
            <Users className="h-4 w-4 text-[#28745B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">
            {summary?.familyCount ?? 0}
          </div>
          <Link href="/family" className="mt-1 inline-block text-xs font-semibold text-[#28745B] hover:underline">
            Manage Family
          </Link>
        </Card>
      </div>

      {/* Quick Portal Services */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <Card className="p-4 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#101D35] flex items-center gap-2">
              <Heart className="h-4 w-4 text-[#D6A84B]" /> {dict.portal.matrimonial}
            </h2>
            <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
              {summary?.matrimonialSummary?.profileCount > 0
                ? `${summary.matrimonialSummary.profileCount} profile(s) • ${summary.matrimonialSummary.activeMatchesCount ?? 0} mutual match(es) • ${summary.matrimonialSummary.receivedInterestsCount ?? 0} interest(s)`
                : 'Verified private matchmaking and community biodata exchange.'}
            </p>
          </div>
          <div className="mt-3 flex gap-2">
            <Link href="/matrimonial">
              <Button variant="primary" size="sm">Open Matrimonial</Button>
            </Link>
            <Link href="/matrimonial/interests">
              <Button variant="outline" size="sm">Interests</Button>
            </Link>
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#101D35] flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-[#101D35]" /> {dict.jobs.title}
            </h2>
            <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
              Browse open roles across verified community employers, apply with your resume, and track interview invites.
            </p>
          </div>
          <div className="mt-3 flex gap-2">
            <Link href="/jobs">
              <Button variant="primary" size="sm">Browse Jobs</Button>
            </Link>
            <Link href="/jobs?tab=applications">
              <Button variant="outline" size="sm">{dict.jobs.myApplications}</Button>
            </Link>
          </div>
        </Card>

        <Card className="p-4 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#101D35] flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#28745B]" /> Conventions & Welfare
            </h2>
            <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
              Register for annual Students&apos; Conventions, scholarship support, or medical/emergency welfare aid.
            </p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/conventions">
              <Button variant="outline" size="sm">Conventions</Button>
            </Link>
            <Link href="/welfare-portal">
              <Button variant="outline" size="sm">Welfare Aid</Button>
            </Link>
          </div>
        </Card>
      </div>

      {/* Announcements & Member Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#D6A84B]" /> {dict.portal.recentAnnouncements}
            </h2>
            <Link href="/news" className="text-xs font-semibold text-[#28745B] hover:underline">
              All News
            </Link>
          </div>
          {!summary?.recentAnnouncements?.length ? (
            <p className="text-xs text-[#475569]">{dict.portal.emptyState}</p>
          ) : (
            <div className="space-y-2.5">
              {summary.recentAnnouncements.map((ann: any) => (
                <div key={ann.id} className="rounded-lg bg-[#F7F6F2] p-3 border border-[#e5dfd0]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#101D35]">
                      {locale === 'gu'
                        ? ann.titleGu || ann.titleEn
                        : locale === 'hi'
                          ? ann.titleHi || ann.titleEn
                          : ann.titleEn}
                    </span>
                    <span className="text-[11px] text-[#475569] shrink-0">
                      {new Date(ann.publishedAt || ann.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#475569] line-clamp-2">
                    {locale === 'gu'
                      ? ann.bodyGu || ann.bodyEn
                      : locale === 'hi'
                        ? ann.bodyHi || ann.bodyEn
                        : ann.bodyEn}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#28745B]" /> Account & Community Actions
            </h2>
            <Link href="/account/security" className="text-xs font-semibold text-[#28745B] hover:underline">
              {dict.portal.security}
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <Link href="/profile" className="rounded-lg border border-[#e5dfd0] p-3 hover:bg-[#F7F6F2] transition-colors">
              <div className="font-bold text-[#101D35]">Complete 12-Section Profile</div>
              <div className="text-[#475569] mt-0.5">Update photo, skills, education & documents</div>
            </Link>
            <Link href="/profile/privacy" className="rounded-lg border border-[#e5dfd0] p-3 hover:bg-[#F7F6F2] transition-colors">
              <div className="font-bold text-[#101D35]">{dict.portal.privacy}</div>
              <div className="text-[#475569] mt-0.5">Control directory & contact visibility</div>
            </Link>
            <Link href="/blood-donors-portal" className="rounded-lg border border-[#e5dfd0] p-3 hover:bg-[#F7F6F2] transition-colors">
              <div className="font-bold text-[#101D35]">{dict.portal.bloodDonors}</div>
              <div className="text-[#475569] mt-0.5">Opt in as an emergency donor</div>
            </Link>
            <Link href="/gallery?tab=community-share" className="rounded-lg border border-[#e5dfd0] p-3 hover:bg-[#F7F6F2] transition-colors flex items-start justify-between">
              <div>
                <div className="font-bold text-[#101D35]">{dict.nav.communityShare}</div>
                <div className="text-[#475569] mt-0.5">Share achievements & updates</div>
              </div>
              <HeartHandshake className="h-4 w-4 text-[#D6A84B] shrink-0" />
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
