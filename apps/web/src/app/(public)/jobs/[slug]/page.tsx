'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Briefcase, Building2, Calendar, CheckCircle2, GraduationCap, MapPin, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';

export default function JobDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { dict, user } = useApp();

  const { data: job, isLoading, error } = useQuery({
    queryKey: ['job-detail', slug],
    queryFn: () => apiFetch<any>(`/jobs/${slug}`),
    enabled: Boolean(slug),
  });

  const { data: myApps } = useQuery({
    queryKey: ['my-job-applications'],
    queryFn: () => apiFetch<Array<any>>('/jobs/applications/me'),
    enabled: Boolean(user),
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <Skeleton className="h-80" />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <EmptyState title="Job listing not found or closed" />
      </div>
    );
  }

  const existingApp = myApps?.find((a) => a.jobId === job.id && a.status !== 'WITHDRAWN');
  const skills = (job.skillsRequired || '')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);

  return (
    <div className="bg-[#F7F6F2] min-h-screen py-6">
      <div className="mx-auto max-w-5xl px-4 space-y-5">
        <Link href="/jobs" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#101D35] hover:text-[#28745B]">
          <ArrowLeft className="h-4 w-4" /> Back to Jobs &amp; Careers
        </Link>

        {/* Job Header Card */}
        <Card className="p-6 bg-[#101D35] text-white border-[#D6A84B]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="gold">{job.jobType.replace('_', ' ')}</Badge>
                {job.isRemote && <Badge tone="green">Remote Friendly</Badge>}
                {job.jobCategory && <Badge tone="navy">{job.jobCategory.nameEn}</Badge>}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold">{job.title}</h1>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-[#D6A84B]" />
                  {job.employer?.companyName}
                  {job.employer?.isVerified && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-[#D6A84B]" />
                  {job.locationCity}{job.locationState ? `, ${job.locationState}` : ''}
                </span>
              </div>
            </div>

            <div className="shrink-0">
              {existingApp ? (
                <div className="space-y-2 text-right">
                  <Badge tone="green">Status: {existingApp.status}</Badge>
                  <div>
                    <Link href="/jobs/my-applications">
                      <Button variant="gold" size="sm">View My Application</Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <Link href={`/jobs/apply/${job.id}`}>
                  <Button variant="gold" size="md">{dict.jobs.applyNow}</Button>
                </Link>
              )}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-slate-400 block">{dict.jobs.salary}</span>
              <strong className="text-white">{job.salaryRange || 'As per industry norms'}</strong>
            </div>
            <div>
              <span className="text-slate-400 block">{dict.jobs.experience}</span>
              <strong className="text-white">{job.experienceRange || 'Fresher / All Levels'}</strong>
            </div>
            <div>
              <span className="text-slate-400 block">{dict.jobs.education}</span>
              <strong className="text-white">{job.minEducation || 'Graduate / Diploma'}</strong>
            </div>
            <div>
              <span className="text-slate-400 block">{dict.jobs.vacancies} &amp; {dict.jobs.deadline}</span>
              <strong className="text-white">
                {job.vacancies} • {job.applicationExpiry ? new Date(job.applicationExpiry).toLocaleDateString() : 'Open'}
              </strong>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <Card className="p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#101D35] mb-2">Role Overview</h2>
                <p className="text-sm text-[#17243A] whitespace-pre-line leading-relaxed">{job.description}</p>
              </div>
              {job.responsibilities && (
                <div className="pt-3 border-t border-[#efeae0]">
                  <h2 className="text-lg font-bold text-[#101D35] mb-2">Key Responsibilities</h2>
                  <p className="text-sm text-[#17243A] whitespace-pre-line leading-relaxed">{job.responsibilities}</p>
                </div>
              )}
              {job.requirements && (
                <div className="pt-3 border-t border-[#efeae0]">
                  <h2 className="text-lg font-bold text-[#101D35] mb-2">Eligibility &amp; Requirements</h2>
                  <p className="text-sm text-[#17243A] whitespace-pre-line leading-relaxed">{job.requirements}</p>
                </div>
              )}
              {skills.length > 0 && (
                <div className="pt-3 border-t border-[#efeae0]">
                  <h2 className="text-sm font-bold text-[#101D35] mb-2">Required Skills</h2>
                  <div className="flex flex-wrap gap-2">
                    {skills.map((skill: string) => (
                      <Badge key={skill} tone="navy">{skill}</Badge>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </div>

          <div className="space-y-4">
            <Card className="p-5 space-y-3">
              <h2 className="text-base font-bold text-[#101D35]">About Employer</h2>
              <p className="text-sm font-semibold text-[#17243A]">{job.employer?.companyName}</p>
              {job.employer?.industry && (
                <p className="text-xs text-[#475569]">Industry: {job.employer.industry}</p>
              )}
              {job.employer?.city && (
                <p className="text-xs text-[#475569]">Location: {job.employer.city}</p>
              )}
              {job.employer?.description && (
                <p className="text-xs text-[#475569] leading-relaxed">{job.employer.description}</p>
              )}
            </Card>

            {job.applicationInstructions && (
              <Card className="p-5 space-y-2">
                <h2 className="text-base font-bold text-[#101D35]">Application Instructions</h2>
                <p className="text-xs text-[#17243A] leading-relaxed whitespace-pre-line">
                  {job.applicationInstructions}
                </p>
              </Card>
            )}

            <Card className="p-5 space-y-2 text-xs text-[#475569]">
              <div className="flex items-center gap-2 text-[#101D35] font-semibold">
                <Users className="h-4 w-4 text-[#28745B]" />
                <span>{job._count?.applications ?? 0} community application(s) received</span>
              </div>
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[#D6A84B]" />
                <span>Resume required via Member Portal</span>
              </div>
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-[#475569]" />
                <span>Status tracking &amp; interview alerts enabled</span>
              </div>
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#475569]" />
                <span>Posted {new Date(job.createdAt).toLocaleDateString()}</span>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
