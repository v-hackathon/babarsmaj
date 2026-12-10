'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Upload } from 'lucide-react';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, Input, Skeleton, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, FormLoader, UploadLoader } from '@/components/loading';

export default function ApplyJobPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const { user, authLoading, dict, toast } = useApp();
  const router = useRouter();
  const qc = useQueryClient();

  const [form, setForm] = useState({
    educationSummary: '',
    experienceSummary: '',
    skillsSummary: '',
    contactPhone: '',
    contactEmail: '',
    coverLetter: '',
  });
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [extraDocFile, setExtraDocFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { data: job, isLoading: jobLoading } = useQuery({
    queryKey: ['job-detail', jobId],
    queryFn: () => apiFetch<any>(`/jobs/${jobId}`),
    enabled: Boolean(jobId),
  });

  const { data: member } = useQuery({
    queryKey: ['my-member-profile'],
    queryFn: () => apiFetch<any>('/members/me'),
    enabled: Boolean(user),
  });

  const { data: candidate } = useQuery({
    queryKey: ['my-candidate-profile'],
    queryFn: () => apiFetch<any>('/jobs/candidate/me'),
    enabled: Boolean(user),
  });

  const { data: myApps } = useQuery({
    queryKey: ['my-job-applications'],
    queryFn: () => apiFetch<Array<any>>('/jobs/applications/me'),
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (member || candidate || user) {
      setForm((prev) => ({
        ...prev,
        educationSummary: prev.educationSummary || member?.education || '',
        experienceSummary: prev.experienceSummary || candidate?.headline || member?.occupation || '',
        skillsSummary: prev.skillsSummary || candidate?.skillsSummary || member?.skills || '',
        contactPhone: prev.contactPhone || member?.mobileNumber || '',
        contactEmail: prev.contactEmail || user?.email || '',
      }));
    }
  }, [member, candidate, user]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    const hasFiles = Boolean(resumeFile || extraDocFile);
    setUploadPct(hasFiles ? 0 : null);
    try {
      const fd = new FormData();
      fd.append('educationSummary', form.educationSummary);
      fd.append('experienceSummary', form.experienceSummary);
      fd.append('skillsSummary', form.skillsSummary);
      fd.append('contactPhone', form.contactPhone);
      fd.append('contactEmail', form.contactEmail);
      fd.append('coverLetter', form.coverLetter);
      if (resumeFile) fd.append('resume', resumeFile);
      if (extraDocFile) fd.append('extraDoc', extraDocFile);

      if (hasFiles) {
        const totalBytes = (resumeFile?.size || 0) + (extraDocFile?.size || 0);
        const task = uploadWithProgress(`/jobs/${jobId}/apply`, fd, {
          fileName: resumeFile?.name || extraDocFile?.name || 'Application documents',
          fileSize: totalBytes,
          onProgress: (pct) => setUploadPct(pct),
        });
        await task.promise;
      } else {
        await apiFetch(`/jobs/${jobId}/apply`, { method: 'POST', body: fd });
      }
      toast('Job application submitted successfully!', 'success');
      qc.invalidateQueries({ queryKey: ['my-job-applications'] });
      router.push('/jobs/my-applications');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Application failed';
      setSubmitError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading || jobLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <Skeleton className="h-80" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="bg-[#F7F6F2] min-h-screen py-12 px-4">
        <Card className="mx-auto max-w-lg p-6 text-center space-y-4">
          <h1 className="text-xl font-bold text-[#101D35]">Sign in to Apply</h1>
          <p className="text-sm text-[#475569]">
            Job applications require a Babar Community member account so employers can review verified profiles and schedule interviews.
          </p>
          <div className="flex justify-center gap-3">
            <Link href="/login">
              <Button variant="primary">{dict.nav.login}</Button>
            </Link>
            <Link href="/register">
              <Button variant="outline">{dict.nav.register}</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const alreadyApplied = myApps?.find((a) => a.jobId === job?.id && a.status !== 'WITHDRAWN');

  return (
    <div className="bg-[#F7F6F2] min-h-screen py-6 px-4">
      <div className="mx-auto max-w-3xl space-y-4">
        <Link href={`/jobs/${job?.slug || jobId}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#101D35] hover:text-[#28745B]">
          <ArrowLeft className="h-4 w-4" /> Back to Job Details
        </Link>

        <Card className="p-6 space-y-4">
          <div className="border-b border-[#efeae0] pb-3">
            <h1 className="text-xl font-bold text-[#101D35]">Apply for: {job?.title}</h1>
            <p className="text-xs text-[#475569] mt-0.5">
              {job?.employer?.companyName} • {job?.locationCity}
            </p>
          </div>

          {alreadyApplied ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-sm">
              <div className="flex items-center gap-2 font-bold text-amber-900">
                <span>You have already applied to this position.</span>
                <Badge tone="gold">{alreadyApplied.status}</Badge>
              </div>
              <Link href="/jobs/my-applications" className="inline-block text-xs font-semibold text-[#28745B] underline">
                View Status &amp; Update Resume in My Applications →
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">Contact Phone *</label>
                  <Input
                    required
                    value={form.contactPhone}
                    onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Contact Email *</label>
                  <Input
                    type="email"
                    required
                    value={form.contactEmail}
                    onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Education Summary</label>
                  <Input
                    value={form.educationSummary}
                    onChange={(e) => setForm({ ...form, educationSummary: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Experience Summary</label>
                  <Input
                    placeholder="e.g., 2 years React / Tally Accountant"
                    value={form.experienceSummary}
                    onChange={(e) => setForm({ ...form, experienceSummary: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Key Skills</label>
                <Input
                  placeholder="Comma-separated skills matching the job"
                  value={form.skillsSummary}
                  onChange={(e) => setForm({ ...form, skillsSummary: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Cover Note / Why You Fit</label>
                <Textarea
                  rows={3}
                  value={form.coverLetter}
                  onChange={(e) => setForm({ ...form, coverLetter: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-dashed border-[#D6A84B] bg-[#F7F6F2] p-3.5">
                  <label className="block text-xs font-bold text-[#101D35] mb-1">
                    <Upload className="h-3.5 w-3.5 inline mr-1" /> {dict.jobs.uploadResume}
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx"
                    onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
                    className="text-xs w-full"
                  />
                  {candidate?.defaultResumeName && !resumeFile && (
                    <p className="text-[11px] text-[#28745B] mt-1">
                      Saved resume will be attached: {candidate.defaultResumeName}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-dashed border-[#e5dfd0] bg-[#F7F6F2] p-3.5">
                  <label className="block text-xs font-bold text-[#101D35] mb-1">
                    Supporting Certificate / Portfolio (Optional)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.jpg,.png"
                    onChange={(e) => setExtraDocFile(e.target.files?.[0] || null)}
                    className="text-xs w-full"
                  />
                </div>
              </div>

              {submitting && (resumeFile || extraDocFile) && (
                <UploadLoader
                  fileName={resumeFile?.name || extraDocFile?.name || 'Resume'}
                  fileSize={(resumeFile?.size || 0) + (extraDocFile?.size || 0)}
                  progress={uploadPct}
                />
              )}
              <FormLoader
                loading={submitting && !resumeFile && !extraDocFile}
                loadingText="Submitting your job application..."
                errorMessage={submitError}
              />

              <div className="pt-2 flex items-center gap-3">
                <ButtonLoader type="submit" loading={submitting} loadingText="Submitting Application...">
                  Submit Application
                </ButtonLoader>
                <Link href="/jobs">
                  <Button type="button" variant="outline">Cancel</Button>
                </Link>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
