'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, Download, FileCheck, Upload } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';

export default function MyJobApplicationsPage() {
  const { user, authLoading, dict, toast } = useApp();
  const router = useRouter();
  const qc = useQueryClient();

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user, router]);

  const { data: apps, isLoading } = useQuery({
    queryKey: ['my-job-applications'],
    queryFn: () => apiFetch<Array<any>>('/jobs/applications/me'),
    enabled: Boolean(user),
  });

  async function handleWithdraw(id: string) {
    try {
      await apiFetch(`/jobs/applications/${id}/withdraw`, { method: 'PATCH' });
      toast('Application withdrawn.', 'info');
      qc.invalidateQueries({ queryKey: ['my-job-applications'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Withdraw failed', 'error');
    }
  }

  async function handleUpdateResume(id: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('resume', file);
    try {
      await apiFetch(`/jobs/applications/${id}/resume`, { method: 'PATCH', body: fd });
      toast('Resume updated successfully.', 'success');
      qc.invalidateQueries({ queryKey: ['my-job-applications'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    }
  }

  const toneForStatus = (status: string) => {
    if (status === 'HIRED' || status === 'SELECTED') return 'green';
    if (status === 'REJECTED' || status === 'WITHDRAWN') return 'red';
    if (status === 'SHORTLISTED' || status === 'INTERVIEW_SCHEDULED') return 'gold';
    return 'navy';
  };

  if (authLoading || isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="bg-[#F7F6F2] min-h-screen py-6 px-4">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <Link href="/jobs" className="inline-flex items-center gap-1 text-xs font-semibold text-[#28745B] hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" /> Browse More Jobs
            </Link>
            <h1 className="text-2xl font-bold text-[#101D35] mt-1 flex items-center gap-2">
              <FileCheck className="h-6 w-6 text-[#D6A84B]" /> {dict.jobs.myApplications}
            </h1>
          </div>
          <Link href="/dashboard">
            <Button variant="outline" size="sm">{dict.nav.memberPortal}</Button>
          </Link>
        </div>

        {!apps?.length ? (
          <EmptyState title="You haven't applied to any jobs yet" />
        ) : (
          <div className="space-y-4">
            {apps.map((app) => (
              <Card key={app.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link href={`/jobs/${app.job?.slug || app.jobId}`} className="text-lg font-bold text-[#101D35] hover:underline">
                      {app.job?.title}
                    </Link>
                    <p className="text-xs text-[#475569] mt-0.5">
                      {app.job?.employer?.companyName} • {app.job?.locationCity} • Applied {new Date(app.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge tone={toneForStatus(app.status)}>{app.status}</Badge>
                </div>

                {app.interviews?.length > 0 && (
                  <div className="rounded-xl bg-[#101D35]/5 border border-[#D6A84B]/40 p-3.5 space-y-1.5 text-xs">
                    <div className="font-bold text-[#101D35] flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#D6A84B]" /> Scheduled Interview(s)
                    </div>
                    {app.interviews.map((iv: any) => (
                      <div key={iv.id} className="flex flex-wrap items-center justify-between gap-2 text-[#17243A]">
                        <span>
                          <strong>{new Date(iv.scheduledAt).toLocaleString()}</strong> • {iv.mode} • {iv.locationOrUrl || 'Details sent via email'}
                        </span>
                        {iv.interviewer && <span className="text-[#475569]">Panel: {iv.interviewer}</span>}
                      </div>
                    ))}
                  </div>
                )}

                {app.employerNote && (
                  <div className="rounded-lg bg-[#F7F6F2] p-3 text-xs text-[#17243A]">
                    <strong>Employer Update:</strong> {app.employerNote}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#efeae0]">
                  <div className="flex flex-wrap items-center gap-2">
                    {app.resumeUrl && (
                      <a href={app.resumeUrl} target="_blank" rel="noreferrer">
                        <Button size="sm" variant="outline">
                          <Download className="h-3.5 w-3.5" /> {app.resumeFileName || 'View Resume'}
                        </Button>
                      </a>
                    )}
                    {!['WITHDRAWN', 'HIRED', 'REJECTED'].includes(app.status) && (
                      <label className="inline-flex items-center gap-1 rounded-lg border border-[#e5dfd0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#101D35] cursor-pointer hover:bg-[#F7F6F2]">
                        <Upload className="h-3.5 w-3.5" /> {dict.jobs.updateResume}
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx"
                          className="hidden"
                          onChange={(e) => handleUpdateResume(app.id, e)}
                        />
                      </label>
                    )}
                  </div>

                  {!['WITHDRAWN', 'HIRED'].includes(app.status) && (
                    <Button size="sm" variant="danger" onClick={() => handleWithdraw(app.id)}>
                      {dict.jobs.withdraw}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
