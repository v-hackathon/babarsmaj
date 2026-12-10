'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  FileText,
  Flag,
  GraduationCap,
  MapPin,
  PlusCircle,
  Search,
  Share2,
  Star,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { PERMISSIONS } from '@babar/shared-types';
import { API_BASE, apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { hasAnyPermission } from '@/lib/rbac';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import {
  ButtonLoader,
  ErrorState,
  FormLoader,
  JobCardSkeleton,
  SearchLoader,
  UploadLoader,
} from '@/components/loading';

type JobsTab = 'browse' | 'applications' | 'resume' | 'saved' | 'hiring';

function JobsHubContent() {
  const { locale, dict, user, toast } = useApp();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get('tab') as JobsTab) || 'browse';
  const [activeTab, setActiveTab] = useState<JobsTab>(initialTab);

  useEffect(() => {
    const raw = searchParams.get('tab');
    const t = (raw === 'employer' ? 'hiring' : raw) as JobsTab | null;
    if (t && ['browse', 'applications', 'resume', 'saved', 'hiring'].includes(t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  const canManageHiring = hasAnyPermission(user, [
    PERMISSIONS.JOBS_MANAGE,
    PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
    PERMISSIONS.CAREERS_MANAGE,
  ]);

  // Browse filters
  const [filters, setFilters] = useState({
    search: '',
    category: '',
    city: '',
    jobType: '',
    education: '',
    experience: '',
    salary: '',
  });

  // Modals / Drawers
  const [detailJobId, setDetailJobId] = useState<string | null>(null);
  const [applyJob, setApplyJob] = useState<any | null>(null);
  const [applyForm, setApplyForm] = useState({
    resumeId: '',
    educationSummary: '',
    experienceSummary: '',
    skillsSummary: '',
    contactPhone: '',
    contactEmail: '',
    coverLetter: '',
  });
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [submittingApp, setSubmittingApp] = useState(false);
  const [applyUploadPct, setApplyUploadPct] = useState<number | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  // My Resume & Candidate Profile
  const [newResumeTitle, setNewResumeTitle] = useState('');
  const [newResumeFile, setNewResumeFile] = useState<File | null>(null);
  const [candForm, setCandForm] = useState({
    fullName: '',
    headline: '',
    education: '',
    experienceYears: '',
    previousCompany: '',
    currentPosition: '',
    skills: '',
    languages: '',
    preferredCity: '',
    portfolioUrl: '',
    linkedinUrl: '',
    careerSummary: '',
  });

  // Employer Self Registration
  const [empRegForm, setEmpRegForm] = useState({
    employerFullName: '',
    companyName: '',
    industry: '',
    city: '',
    businessAddress: '',
    website: '',
    contactEmail: '',
    contactPhone: '',
    description: '',
  });
  const [empLogo, setEmpLogo] = useState<File | null>(null);
  const [empDoc, setEmpDoc] = useState<File | null>(null);

  // Hiring Desk State
  const [hiringSubTab, setHiringSubTab] = useState<'listings' | 'post' | 'candidates'>('listings');
  const [postJobForm, setPostJobForm] = useState({
    categorySlug: 'it-software',
    title: '',
    companyName: '',
    jobType: 'FULL_TIME',
    locationCity: 'Rajkot',
    locationState: 'Gujarat',
    workLocation: '',
    isRemote: false,
    minEducation: 'Graduate',
    experienceRange: '0-2 years',
    salaryRange: '₹3.5 - ₹6 LPA',
    vacancies: '1',
    applicationExpiry: '',
    contactInfo: '',
    requiredDocuments: '',
    description: '',
    responsibilities: '',
    requirements: '',
    skillsRequired: '',
    applicationInstructions: '',
  });
  const [candJobFilter, setCandJobFilter] = useState('');
  const [candStatusFilter, setCandStatusFilter] = useState('');
  const [candNoteById, setCandNoteById] = useState<Record<string, string>>({});
  const [interviewTargetId, setInterviewTargetId] = useState<string | null>(null);
  const [interviewForm, setInterviewForm] = useState({
    scheduledAt: '',
    mode: 'ONLINE_VIDEO',
    locationOrUrl: '',
    interviewer: '',
    notes: '',
  });

  // Queries
  const { data: categories } = useQuery({
    queryKey: ['job-categories'],
    queryFn: () => apiFetch<Array<any>>('/jobs/categories'),
  });

  const {
    data: jobsRes,
    isLoading: jobsLoading,
    isFetching: jobsFetching,
    isError: jobsError,
    refetch: refetchJobs,
  } = useQuery({
    queryKey: ['public-jobs', filters],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (filters.search) qs.set('search', filters.search);
      if (filters.category) qs.set('category', filters.category);
      if (filters.city) qs.set('city', filters.city);
      if (filters.jobType) qs.set('jobType', filters.jobType);
      if (filters.education) qs.set('education', filters.education);
      if (filters.experience) qs.set('experience', filters.experience);
      if (filters.salary) qs.set('salary', filters.salary);
      return apiFetch<{ items: Array<any>; meta: { total: number } }>(`/jobs?${qs.toString()}`);
    },
  });

  const { data: detailJob, isLoading: detailLoading } = useQuery({
    queryKey: ['job-detail-inline', detailJobId],
    queryFn: () => apiFetch<any>(`/jobs/${detailJobId}`),
    enabled: Boolean(detailJobId),
  });

  const { data: myApps, isLoading: appsLoading } = useQuery({
    queryKey: ['my-job-applications'],
    queryFn: () => apiFetch<Array<any>>('/jobs/applications/me'),
    enabled: Boolean(user),
  });

  const { data: myResumes, isLoading: resumesLoading } = useQuery({
    queryKey: ['my-resumes'],
    queryFn: () => apiFetch<Array<any>>('/jobs/resumes'),
    enabled: Boolean(user),
  });

  const { data: savedJobs, isLoading: savedLoading } = useQuery({
    queryKey: ['my-saved-jobs'],
    queryFn: () => apiFetch<Array<any>>('/jobs/saved'),
    enabled: Boolean(user),
  });

  const { data: member } = useQuery({
    queryKey: ['my-member-profile'],
    queryFn: () => apiFetch<any>('/members/me'),
    enabled: Boolean(user && (applyJob || activeTab === 'resume')),
  });

  const { data: candidate } = useQuery({
    queryKey: ['my-candidate-profile'],
    queryFn: () => apiFetch<any>('/jobs/candidate/me'),
    enabled: Boolean(user && (applyJob || activeTab === 'resume')),
  });

  const { data: myEmployer, isLoading: myEmpLoading } = useQuery({
    queryKey: ['my-employer-profile'],
    queryFn: () => apiFetch<any>('/jobs/employer/me'),
    enabled: Boolean(user && activeTab === 'hiring'),
  });

  const isVerifiedEmployerOrAdmin = canManageHiring || Boolean(myEmployer?.isVerified);

  const { data: hiringJobs, isLoading: hiringJobsLoading } = useQuery({
    queryKey: ['hiring-jobs'],
    queryFn: () => apiFetch<Array<any>>('/jobs/admin/all'),
    enabled: isVerifiedEmployerOrAdmin && activeTab === 'hiring',
  });

  const { data: hiringApps, isLoading: hiringAppsLoading } = useQuery({
    queryKey: ['hiring-applications', candJobFilter, candStatusFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (candJobFilter) qs.set('jobId', candJobFilter);
      if (candStatusFilter) qs.set('status', candStatusFilter);
      return apiFetch<Array<any>>(`/jobs/admin/applications?${qs.toString()}`);
    },
    enabled: isVerifiedEmployerOrAdmin && activeTab === 'hiring' && hiringSubTab === 'candidates',
  });

  useEffect(() => {
    if (candidate || member) {
      setCandForm({
        fullName: candidate?.fullName || member?.fullName || user?.fullName || '',
        headline: candidate?.headline || '',
        education: candidate?.education || member?.education || '',
        experienceYears: candidate?.experienceYears || '',
        previousCompany: candidate?.previousCompany || '',
        currentPosition: candidate?.currentPosition || '',
        skills: candidate?.skills || member?.skills || '',
        languages: candidate?.languages || '',
        preferredCity: candidate?.preferredCity || member?.city || '',
        portfolioUrl: candidate?.portfolioUrl || '',
        linkedinUrl: candidate?.linkedinUrl || '',
        careerSummary: candidate?.careerSummary || '',
      });
    }
  }, [candidate, member, user]);

  useEffect(() => {
    if (applyJob && (member || candidate || user)) {
      const defaultRes = myResumes?.find((r: any) => r.isDefault) || myResumes?.[0];
      setApplyForm({
        resumeId: defaultRes?.id || '',
        educationSummary: candidate?.education || member?.education || '',
        experienceSummary: candidate?.headline || member?.occupation || '',
        skillsSummary: candidate?.skills || member?.skills || '',
        contactPhone: member?.mobileNumber || '',
        contactEmail: user?.email || '',
        coverLetter: '',
      });
    }
  }, [applyJob, member, candidate, user, myResumes]);

  const savedJobIds = new Set((savedJobs || []).map((s: any) => s.jobId));
  const appliedByJobId = new Map((myApps || []).filter((a) => a.status !== 'WITHDRAWN').map((a) => [a.jobId, a]));

  const getCatName = (cat: any) =>
    locale === 'gu' ? cat.nameGu || cat.nameEn : locale === 'hi' ? cat.nameHi || cat.nameEn : cat.nameEn;

  const toneForStatus = (status: string) => {
    if (status === 'HIRED' || status === 'SELECTED' || status === 'PUBLISHED' || status === 'VERIFIED') return 'green';
    if (status === 'REJECTED' || status === 'WITHDRAWN' || status === 'CLOSED' || status === 'SUSPENDED') return 'red';
    if (
      status === 'SHORTLISTED' ||
      status === 'INTERVIEW_SCHEDULED' ||
      status === 'INTERVIEW_COMPLETED' ||
      status === 'PENDING_APPROVAL' ||
      status === 'PENDING'
    ) {
      return 'gold';
    }
    return 'navy';
  };

  async function toggleSaveJob(jobId: string) {
    if (!user) {
      toast('Sign in as a member to save jobs.', 'info');
      return;
    }
    try {
      if (savedJobIds.has(jobId)) {
        await apiFetch(`/jobs/${jobId}/save`, { method: 'DELETE' });
        toast('Removed from Saved Jobs.', 'info');
      } else {
        await apiFetch(`/jobs/${jobId}/save`, { method: 'POST', body: JSON.stringify({}) });
        toast('Job saved!', 'success');
      }
      qc.invalidateQueries({ queryKey: ['my-saved-jobs'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    }
  }

  async function handleSubmitApplication(e: React.FormEvent) {
    e.preventDefault();
    if (!applyJob || submittingApp) return;
    setSubmittingApp(true);
    setApplyError(null);
    setApplyUploadPct(resumeFile ? 0 : null);
    try {
      const fd = new FormData();
      if (applyForm.resumeId) fd.append('resumeId', applyForm.resumeId);
      fd.append('educationSummary', applyForm.educationSummary);
      fd.append('experienceSummary', applyForm.experienceSummary);
      fd.append('skillsSummary', applyForm.skillsSummary);
      fd.append('contactPhone', applyForm.contactPhone);
      fd.append('contactEmail', applyForm.contactEmail);
      fd.append('coverLetter', applyForm.coverLetter);
      if (resumeFile) fd.append('resume', resumeFile);

      if (resumeFile) {
        const task = uploadWithProgress(`/jobs/${applyJob.id}/apply`, fd, {
          fileName: resumeFile.name,
          fileSize: resumeFile.size,
          label: `Applying to ${applyJob.title}`,
          onProgress: (pct) => setApplyUploadPct(pct),
        });
        await task.promise;
      } else {
        await apiFetch(`/jobs/${applyJob.id}/apply`, { method: 'POST', body: fd });
      }
      toast('Job application submitted successfully!', 'success');
      setApplyJob(null);
      setResumeFile(null);
      setApplyUploadPct(null);
      qc.invalidateQueries({ queryKey: ['my-job-applications'] });
      qc.invalidateQueries({ queryKey: ['my-resumes'] });
      setActiveTab('applications');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Submission failed';
      setApplyError(msg);
      toast(msg, 'error');
    } finally {
      setSubmittingApp(false);
    }
  }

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
      toast('Application resume updated!', 'success');
      qc.invalidateQueries({ queryKey: ['my-job-applications'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  }

  async function handleUploadResumeVersion(e: React.FormEvent) {
    e.preventDefault();
    if (!newResumeFile) return;
    if (newResumeFile.size > 5 * 1024 * 1024) {
      toast('Resume must be under 5 MB.', 'error');
      return;
    }
    const fd = new FormData();
    fd.append('file', newResumeFile);
    if (newResumeTitle) fd.append('title', newResumeTitle);
    try {
      await apiFetch('/jobs/resumes', { method: 'POST', body: fd });
      toast('Resume uploaded securely.', 'success');
      setNewResumeFile(null);
      setNewResumeTitle('');
      qc.invalidateQueries({ queryKey: ['my-resumes'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    }
  }

  async function handleSetDefaultResume(id: string) {
    await apiFetch(`/jobs/resumes/${id}/default`, { method: 'PATCH' });
    toast('Default resume updated.', 'success');
    qc.invalidateQueries({ queryKey: ['my-resumes'] });
  }

  async function handleDeleteResume(id: string) {
    await apiFetch(`/jobs/resumes/${id}`, { method: 'DELETE' });
    toast('Resume removed.', 'info');
    qc.invalidateQueries({ queryKey: ['my-resumes'] });
  }

  async function handleReplaceResumeVersion(id: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast('Resume must be under 5 MB.', 'error');
      return;
    }
    const fd = new FormData();
    fd.append('file', file);
    try {
      await apiFetch(`/jobs/resumes/${id}/replace`, { method: 'PATCH', body: fd });
      toast('Resume file replaced safely.', 'success');
      qc.invalidateQueries({ queryKey: ['my-resumes'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Replace failed', 'error');
    }
  }

  async function handleShareJob(job: any) {
    const shareUrl = `${window.location.origin}/jobs/${job.slug || job.id}`;
    if (navigator.share) {
      await navigator.share({ title: job.title, url: shareUrl }).catch(() => {});
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl).catch(() => {});
      toast('Job link copied to clipboard.', 'success');
    }
  }

  async function handleReportJob(jobId: string) {
    if (!user) {
      toast('Sign in to report a job listing.', 'info');
      return;
    }
    const reason = window.prompt('Reason for reporting this job opening:');
    if (!reason || !reason.trim()) return;
    try {
      await apiFetch(`/jobs/${jobId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      toast('Job report submitted to the City Jobs Committee.', 'info');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Report failed', 'error');
    }
  }

  async function handleSaveCandidateProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/jobs/candidate/me', {
        method: 'PUT',
        body: JSON.stringify(candForm),
      });
      toast('Candidate skills & qualifications saved.', 'success');
      qc.invalidateQueries({ queryKey: ['my-candidate-profile'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Save failed', 'error');
    }
  }

  async function handleEmployerRegister(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(empRegForm).forEach(([k, v]) => {
      if (v) fd.append(k, v);
    });
    if (empLogo) fd.append('logo', empLogo);
    if (empDoc) fd.append('verificationDoc', empDoc);
    try {
      await apiFetch('/jobs/employer/register', { method: 'POST', body: fd });
      toast('Employer registration submitted for admin verification.', 'success');
      qc.invalidateQueries({ queryKey: ['my-employer-profile'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Registration failed', 'error');
    }
  }

  async function handlePostJob(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiFetch<any>('/jobs/admin', {
        method: 'POST',
        body: JSON.stringify({
          ...postJobForm,
          vacancies: Number(postJobForm.vacancies) || 1,
          applicationExpiry: postJobForm.applicationExpiry || undefined,
        }),
      });
      toast(
        created.status === 'PUBLISHED'
          ? 'Job published!'
          : 'Job submitted for admin approval before publication.',
        'success',
      );
      setPostJobForm({
        ...postJobForm,
        title: '',
        description: '',
        responsibilities: '',
        requirements: '',
        skillsRequired: '',
      });
      setHiringSubTab('listings');
      qc.invalidateQueries({ queryKey: ['hiring-jobs'] });
      qc.invalidateQueries({ queryKey: ['public-jobs'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to post job', 'error');
    }
  }

  async function handleModerateHiringJob(id: string, status: string) {
    try {
      await apiFetch(`/jobs/admin/${id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast(`Listing moved to ${status}.`, 'success');
      qc.invalidateQueries({ queryKey: ['hiring-jobs'] });
      qc.invalidateQueries({ queryKey: ['public-jobs'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    }
  }

  async function handleHiringStatus(appId: string, status: string) {
    try {
      await apiFetch(`/jobs/admin/applications/${appId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          employerNote: candNoteById[appId] || undefined,
        }),
      });
      toast(`Candidate marked ${status} & notified.`, 'success');
      qc.invalidateQueries({ queryKey: ['hiring-applications'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function handleScheduleInterview(e: React.FormEvent) {
    e.preventDefault();
    if (!interviewTargetId) return;
    try {
      await apiFetch(`/jobs/admin/applications/${interviewTargetId}/interview`, {
        method: 'POST',
        body: JSON.stringify(interviewForm),
      });
      toast('Interview scheduled & notification sent to candidate.', 'success');
      setInterviewTargetId(null);
      setInterviewForm({ scheduledAt: '', mode: 'ONLINE_VIDEO', locationOrUrl: '', interviewer: '', notes: '' });
      qc.invalidateQueries({ queryKey: ['hiring-applications'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Scheduling failed', 'error');
    }
  }

  async function handleUpdateInterviewStatus(appId: string, ivId: string, status: string) {
    try {
      await apiFetch(`/jobs/admin/applications/${appId}/interviews/${ivId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast(`Interview marked ${status}.`, 'success');
      qc.invalidateQueries({ queryKey: ['hiring-applications'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  }

  return (
    <div className="bg-[#F7F6F2] min-h-screen">
      {/* Compact Navy Header + Single-Page Module Navigation Tabs */}
      <section className="bg-[#101D35] text-white border-b-4 border-[#D6A84B]">
        <div className="mx-auto max-w-7xl px-4 pt-6 pb-4 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#D6A84B]">
                {dict.brand.name} • {dict.nav.jobs}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold mt-0.5">{dict.jobs.title}</h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">{dict.jobs.subtitle}</p>
            </div>
            {!user && (
              <Link href="/login">
                <Button variant="gold" size="sm">{dict.nav.login} to Apply &amp; Save</Button>
              </Link>
            )}
          </div>

          {/* Centralized Tabs inside /jobs */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveTab('browse')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                activeTab === 'browse' ? 'bg-[#D6A84B] text-[#101D35]' : 'bg-[#172744] text-slate-200 hover:text-white'
              }`}
            >
              <Search className="h-3.5 w-3.5" /> Find Jobs
            </button>
            {user && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('applications')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                    activeTab === 'applications' ? 'bg-[#D6A84B] text-[#101D35]' : 'bg-[#172744] text-slate-200 hover:text-white'
                  }`}
                >
                  <FileCheck className="h-3.5 w-3.5" /> {dict.jobs.myApplications} ({myApps?.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('resume')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                    activeTab === 'resume' ? 'bg-[#D6A84B] text-[#101D35]' : 'bg-[#172744] text-slate-200 hover:text-white'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" /> My Resume ({myResumes?.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('saved')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                    activeTab === 'saved' ? 'bg-[#D6A84B] text-[#101D35]' : 'bg-[#172744] text-slate-200 hover:text-white'
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" /> {dict.jobs.savedJobs} ({savedJobs?.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('hiring')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                    activeTab === 'hiring' ? 'bg-[#D6A84B] text-[#101D35]' : 'bg-[#172744] text-slate-200 hover:text-white'
                  }`}
                >
                  <Building2 className="h-3.5 w-3.5" /> {dict.jobs.employerDesk}
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-6 space-y-5">
        {/* TAB 1: FIND JOBS */}
        {activeTab === 'browse' && (
          <>
            {categories && categories.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setFilters({ ...filters, category: '' })}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                    filters.category === ''
                      ? 'bg-[#101D35] text-[#D6A84B]'
                      : 'bg-white border border-[#e5dfd0] text-[#17243A] hover:bg-[#efeae0]'
                  }`}
                >
                  {dict.jobs.allCategories}
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFilters({ ...filters, category: cat.slug })}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      filters.category === cat.slug
                        ? 'bg-[#101D35] text-[#D6A84B]'
                        : 'bg-white border border-[#e5dfd0] text-[#17243A] hover:bg-[#efeae0]'
                    }`}
                  >
                    {getCatName(cat)}
                  </button>
                ))}
              </div>
            )}

            <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
              <div className="lg:col-span-2 relative">
                <Search className="h-4 w-4 text-[#475569] absolute left-3 top-3" />
                <Input
                  className="pl-9"
                  placeholder={dict.jobs.searchPlaceholder}
                  value={filters.search}
                  onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                />
              </div>
              <Input placeholder="Location / City" value={filters.city} onChange={(e) => setFilters({ ...filters, city: e.target.value })} />
              <Input placeholder="Qualification (e.g. B.Tech)" value={filters.education} onChange={(e) => setFilters({ ...filters, education: e.target.value })} />
              <Input placeholder="Experience (e.g. 0-2 yrs)" value={filters.experience} onChange={(e) => setFilters({ ...filters, experience: e.target.value })} />
              <Input placeholder="Salary (e.g. 5 LPA)" value={filters.salary} onChange={(e) => setFilters({ ...filters, salary: e.target.value })} />
              <Select value={filters.jobType} onChange={(e) => setFilters({ ...filters, jobType: e.target.value })}>
                <option value="">{dict.jobs.allTypes}</option>
                <option value="FULL_TIME">Full Time</option>
                <option value="PART_TIME">Part Time</option>
                <option value="INTERNSHIP">Internship</option>
                <option value="REMOTE">Remote</option>
                <option value="CONTRACT">Contract</option>
                <option value="APPRENTICESHIP">Apprenticeship</option>
              </Select>
            </Card>

            {jobsLoading ? (
              <JobCardSkeleton count={4} />
            ) : jobsError ? (
              <ErrorState
                title="Unable to load job openings"
                onRetry={() => refetchJobs()}
              />
            ) : !jobsRes?.items?.length ? (
              <EmptyState title={dict.jobs.noJobs} />
            ) : (
              <>
              <SearchLoader active={jobsFetching} label="Updating job openings..." className="mb-2" />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {jobsRes.items.map((job) => {
                  const existingApp = appliedByJobId.get(job.id);
                  const isSaved = savedJobIds.has(job.id);
                  return (
                    <Card key={job.id} className="p-5 flex flex-col justify-between hover:border-[#D6A84B] transition-colors">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            <Badge tone="navy">{job.jobType.replace('_', ' ')}</Badge>
                            {job.isRemote && <Badge tone="green">Remote</Badge>}
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleSaveJob(job.id)}
                            aria-label={isSaved ? 'Unsave job' : 'Save job'}
                            className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                              isSaved
                                ? 'bg-[#D6A84B]/20 border-[#D6A84B] text-[#111F38]'
                                : 'bg-[#F7F6F2] border-[#cbd5e1] text-[#334155] hover:text-[#111F38]'
                            }`}
                          >
                            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-[#D6A84B] text-[#101D35]' : ''}`} />
                          </button>
                        </div>

                        <div>
                          <button
                            type="button"
                            onClick={() => setDetailJobId(job.id)}
                            className="text-left text-base font-bold text-[#101D35] hover:text-[#28745B] line-clamp-2 cursor-pointer"
                          >
                            {job.title}
                          </button>
                          <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                            <Building2 className="h-3.5 w-3.5 text-[#D6A84B] shrink-0" />
                            <span className="truncate">{job.employer?.companyName}</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-xs text-[#17243A] pt-1">
                          <span className="flex items-center gap-1 truncate"><MapPin className="h-3.5 w-3.5 text-[#28745B] shrink-0" /> {job.locationCity}</span>
                          <span className="flex items-center gap-1 truncate"><Briefcase className="h-3.5 w-3.5 text-[#475569] shrink-0" /> {job.experienceRange || 'Fresher / Open'}</span>
                          <span className="flex items-center gap-1 truncate"><GraduationCap className="h-3.5 w-3.5 text-[#475569] shrink-0" /> {job.minEducation || 'Any Graduate'}</span>
                          <span className="flex items-center gap-1 truncate"><Users className="h-3.5 w-3.5 text-[#475569] shrink-0" /> {job.vacancies || 1} {dict.jobs.vacancies}</span>
                        </div>
                        {job.salaryRange && <div className="text-xs font-semibold text-[#28745B]">{job.salaryRange}</div>}
                      </div>

                      <div className="mt-4 pt-3 border-t border-[#efeae0] flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#475569] flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {job.applicationExpiry ? new Date(job.applicationExpiry).toLocaleDateString() : 'Open'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setDetailJobId(job.id)}>Details</Button>
                          {existingApp ? (
                            <Badge tone="green">{existingApp.status}</Badge>
                          ) : (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => {
                                if (!user) {
                                  toast('Please login to apply for jobs.', 'info');
                                  return;
                                }
                                setApplyJob(job);
                              }}
                            >
                              {dict.jobs.applyNow}
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
              </>
            )}
          </>
        )}

        {/* TAB 2: MY APPLICATIONS */}
        {activeTab === 'applications' && user && (
          <div className="space-y-4">
            {appsLoading ? (
              <Skeleton className="h-48" />
            ) : !myApps?.length ? (
              <EmptyState title="You haven't applied to any jobs yet" />
            ) : (
              myApps.map((app) => (
                <Card key={app.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <button
                        type="button"
                        onClick={() => setDetailJobId(app.jobId)}
                        className="text-lg font-bold text-[#101D35] hover:underline text-left cursor-pointer"
                      >
                        {app.job?.title}
                      </button>
                      <p className="text-xs text-[#475569] mt-0.5">
                        {app.job?.employer?.companyName} • {app.job?.locationCity} • Applied {new Date(app.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge tone={toneForStatus(app.status)}>{app.status}</Badge>
                  </div>

                  {/* Application Workflow Progress */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1">
                    {['SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'SELECTED'].map((step) => (
                      <span
                        key={step}
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          app.status === step
                            ? 'bg-[#101D35] text-[#D6A84B]'
                            : 'bg-slate-100 text-[#475569]'
                        }`}
                      >
                        {step === 'SUBMITTED' ? 'APPLIED' : step.replace('_', ' ')}
                      </span>
                    ))}
                  </div>

                  {app.interviews?.length > 0 && (
                    <div className="rounded-xl bg-[#101D35]/5 border border-[#D6A84B]/40 p-3 text-xs space-y-1">
                      <div className="font-bold text-[#101D35] flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#D6A84B]" /> Scheduled Interview(s)
                      </div>
                      {app.interviews.map((iv: any) => (
                        <div key={iv.id} className="flex flex-wrap items-center justify-between gap-2 text-[#17243A]">
                          <span>
                            <strong>{new Date(iv.scheduledAt).toLocaleString()}</strong> • {iv.mode} • {iv.locationOrUrl || 'Details sent by email'}
                          </span>
                          <Badge tone={iv.status === 'COMPLETED' ? 'green' : 'gold'}>{iv.status || 'SCHEDULED'}</Badge>
                        </div>
                      ))}
                    </div>
                  )}

                  {app.employerNote && (
                    <div className="rounded-lg bg-[#F7F6F2] p-3 text-xs text-[#17243A]">
                      <strong>Hiring Team Update:</strong> {app.employerNote}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#efeae0]">
                    <div className="flex flex-wrap items-center gap-2">
                      {app.resumeUrl && (
                        <a href={app.resumeUrl} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> {app.resumeFileName || 'Resume'}</Button>
                        </a>
                      )}
                      {!['WITHDRAWN', 'HIRED', 'REJECTED'].includes(app.status) && (
                        <label className="inline-flex items-center gap-1 rounded-lg border border-[#e5dfd0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#101D35] cursor-pointer hover:bg-[#F7F6F2]">
                          <Upload className="h-3.5 w-3.5" /> {dict.jobs.updateResume}
                          <input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={(e) => handleUpdateResume(app.id, e)} />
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
              ))
            )}
          </div>
        )}

        {/* TAB 3: MY RESUME & QUALIFICATIONS */}
        {activeTab === 'resume' && user && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="p-5 lg:col-span-6 space-y-4">
              <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
                <FileText className="h-5 w-5 text-[#D6A84B]" /> Uploaded Resumes (PDF/DOCX)
              </h2>
              <form onSubmit={handleUploadResumeVersion} className="space-y-3 rounded-xl bg-[#F7F6F2] p-4 border border-[#e5dfd0]">
                <Input
                  placeholder="Resume Label (e.g., Software Developer 2026)"
                  value={newResumeTitle}
                  onChange={(e) => setNewResumeTitle(e.target.value)}
                />
                <input
                  type="file"
                  accept=".pdf,.doc,.docx"
                  required
                  onChange={(e) => setNewResumeFile(e.target.files?.[0] || null)}
                  className="text-xs w-full"
                />
                <Button type="submit" size="sm">
                  <Upload className="h-3.5 w-3.5" /> Upload Resume Version
                </Button>
              </form>

              {resumesLoading ? (
                <Skeleton className="h-32" />
              ) : !myResumes?.length ? (
                <EmptyState title="No resumes uploaded yet. Upload your PDF resume above for quick job applications." />
              ) : (
                <div className="space-y-2.5">
                  {myResumes.map((r: any) => (
                    <div key={r.id} className="rounded-xl border border-[#e5dfd0] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-[#101D35] truncate">{r.title}</div>
                        <div className="text-[#475569]">
                          {r.fileName} • {Math.round((r.sizeBytes || 0) / 1024)} KB
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {r.isDefault ? (
                          <Badge tone="green">Default</Badge>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => handleSetDefaultResume(r.id)}>
                            <Star className="h-3.5 w-3.5" /> Set Default
                          </Button>
                        )}
                        <a href={r.signedUrl} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /></Button>
                        </a>
                        <label className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc0] bg-white px-2 py-1 text-[11px] font-semibold text-[#101D35] cursor-pointer hover:bg-[#F7F6F2]">
                          Replace
                          <input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={(e) => handleReplaceResumeVersion(r.id, e)} />
                        </label>
                        <Button size="sm" variant="ghost" onClick={() => handleDeleteResume(r.id)} aria-label="Delete resume">
                          <Trash2 className="h-3.5 w-3.5 text-red-700" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 lg:col-span-6 space-y-4">
              <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-[#28745B]" /> Candidate Career Profile &amp; Skills
              </h2>
              <form onSubmit={handleSaveCandidateProfile} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Full Name</label>
                    <Input placeholder="Your full name" value={candForm.fullName} onChange={(e) => setCandForm({ ...candForm, fullName: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Career Headline</label>
                    <Input placeholder="e.g., Full-Stack React & Node Developer" value={candForm.headline} onChange={(e) => setCandForm({ ...candForm, headline: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Highest Education</label>
                    <Input value={candForm.education} onChange={(e) => setCandForm({ ...candForm, education: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Experience Years</label>
                    <Input placeholder="e.g., 2.5 years" value={candForm.experienceYears} onChange={(e) => setCandForm({ ...candForm, experienceYears: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Previous Company</label>
                    <Input placeholder="Previous employer name" value={candForm.previousCompany} onChange={(e) => setCandForm({ ...candForm, previousCompany: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Current Position</label>
                    <Input placeholder="Current job role" value={candForm.currentPosition} onChange={(e) => setCandForm({ ...candForm, currentPosition: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Preferred Work City</label>
                    <Input placeholder="e.g., Rajkot / Ahmedabad / Remote" value={candForm.preferredCity} onChange={(e) => setCandForm({ ...candForm, preferredCity: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Languages Known</label>
                    <Input placeholder="English, Gujarati, Hindi" value={candForm.languages} onChange={(e) => setCandForm({ ...candForm, languages: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Portfolio URL</label>
                    <Input type="url" placeholder="https://..." value={candForm.portfolioUrl} onChange={(e) => setCandForm({ ...candForm, portfolioUrl: e.target.value })} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">LinkedIn URL</label>
                    <Input type="url" placeholder="https://linkedin.com/in/..." value={candForm.linkedinUrl} onChange={(e) => setCandForm({ ...candForm, linkedinUrl: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Core Skills (comma-separated)</label>
                  <Textarea rows={2} placeholder="TypeScript, Accounting, Tally, Python..." value={candForm.skills} onChange={(e) => setCandForm({ ...candForm, skills: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Career Summary</label>
                  <Textarea rows={2} placeholder="Brief summary of career background and strengths..." value={candForm.careerSummary} onChange={(e) => setCandForm({ ...candForm, careerSummary: e.target.value })} />
                </div>
                <Button type="submit" size="sm">Save Candidate Profile</Button>
              </form>
            </Card>
          </div>
        )}

        {/* TAB 4: SAVED JOBS */}
        {activeTab === 'saved' && user && (
          <div className="space-y-4">
            {savedLoading ? (
              <Skeleton className="h-44" />
            ) : !savedJobs?.length ? (
              <EmptyState title="No saved jobs yet. Bookmark interesting openings from Find Jobs." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {savedJobs.map((s: any) => (
                  <Card key={s.id} className="p-5 flex flex-col justify-between space-y-3">
                    <div>
                      <Badge tone="navy">{s.job.jobType}</Badge>
                      <h3 className="text-base font-bold text-[#101D35] mt-2">{s.job.title}</h3>
                      <p className="text-xs text-[#475569] mt-0.5">{s.job.employer?.companyName} • {s.job.locationCity}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#efeae0]">
                      <Button size="sm" variant="outline" onClick={() => toggleSaveJob(s.jobId)}>Remove</Button>
                      <Button size="sm" variant="primary" onClick={() => setApplyJob(s.job)}>{dict.jobs.applyNow}</Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: EMPLOYER / HIRING PORTAL */}
        {activeTab === 'hiring' && user && (
          myEmpLoading ? (
            <Skeleton className="h-48" />
          ) : !isVerifiedEmployerOrAdmin ? (
            <Card className="p-6 max-w-3xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efeae0] pb-3">
                <div>
                  <h2 className="text-xl font-bold text-[#101D35]">Register as a Community Employer</h2>
                  <p className="text-xs text-[#475569]">
                    Submit your organization profile, company logo, and verification proof for admin authorization.
                  </p>
                </div>
                {myEmployer && (
                  <Badge tone={toneForStatus(myEmployer.verificationStatus)}>
                    Status: {myEmployer.verificationStatus}
                  </Badge>
                )}
              </div>

              {myEmployer?.verificationNote && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                  <strong>Verification Note:</strong> {myEmployer.verificationNote}
                </div>
              )}

              <form onSubmit={handleEmployerRegister} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input required placeholder="Employer / Owner Full Name *" value={empRegForm.employerFullName} onChange={(e) => setEmpRegForm({ ...empRegForm, employerFullName: e.target.value })} />
                  <Input required placeholder="Company Name *" value={empRegForm.companyName} onChange={(e) => setEmpRegForm({ ...empRegForm, companyName: e.target.value })} />
                  <Input required placeholder="Industry (e.g. IT, Manufacturing) *" value={empRegForm.industry} onChange={(e) => setEmpRegForm({ ...empRegForm, industry: e.target.value })} />
                  <Input required placeholder="City (e.g. Rajkot, Ahmedabad, Surat) *" value={empRegForm.city} onChange={(e) => setEmpRegForm({ ...empRegForm, city: e.target.value })} />
                  <Input placeholder="Business Address" value={empRegForm.businessAddress} onChange={(e) => setEmpRegForm({ ...empRegForm, businessAddress: e.target.value })} />
                  <Input placeholder="Website URL" value={empRegForm.website} onChange={(e) => setEmpRegForm({ ...empRegForm, website: e.target.value })} />
                  <Input type="email" placeholder="Official Contact Email" value={empRegForm.contactEmail} onChange={(e) => setEmpRegForm({ ...empRegForm, contactEmail: e.target.value })} />
                  <Input placeholder="Contact Phone" value={empRegForm.contactPhone} onChange={(e) => setEmpRegForm({ ...empRegForm, contactPhone: e.target.value })} />
                </div>
                <Textarea rows={2} placeholder="Company description & hiring areas..." value={empRegForm.description} onChange={(e) => setEmpRegForm({ ...empRegForm, description: e.target.value })} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-dashed border-[#e5dfd0] bg-[#F7F6F2] p-3">
                    <label className="block font-bold text-[#101D35] mb-1">Company Logo (JPG/PNG)</label>
                    <input type="file" accept=".jpg,.jpeg,.png,.webp" onChange={(e) => setEmpLogo(e.target.files?.[0] || null)} className="w-full" />
                  </div>
                  <div className="rounded-xl border border-dashed border-[#D6A84B] bg-[#F7F6F2] p-3">
                    <label className="block font-bold text-[#101D35] mb-1">Verification Document (GST/Reg PDF/Image)</label>
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setEmpDoc(e.target.files?.[0] || null)} className="w-full" />
                  </div>
                </div>
                <Button type="submit">{myEmployer ? 'Update Verification Submission' : 'Submit Employer Verification'}</Button>
              </form>
            </Card>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant={hiringSubTab === 'listings' ? 'primary' : 'outline'} onClick={() => setHiringSubTab('listings')}>
                  Manage Job Listings
                </Button>
                <Button size="sm" variant={hiringSubTab === 'post' ? 'gold' : 'outline'} onClick={() => setHiringSubTab('post')}>
                  <PlusCircle className="h-3.5 w-3.5" /> Post a Job
                </Button>
                <Button size="sm" variant={hiringSubTab === 'candidates' ? 'primary' : 'outline'} onClick={() => setHiringSubTab('candidates')}>
                  <Users className="h-3.5 w-3.5" /> View &amp; Review Applications
                </Button>
              </div>

              {hiringSubTab === 'post' && (
                <Card className="p-6">
                  <h2 className="text-lg font-bold text-[#101D35] mb-1">Post a Job Opening</h2>
                  <p className="text-xs text-[#475569] mb-4">
                    Authorized employer posts enter Admin Approval before going live publicly.
                  </p>
                  <form onSubmit={handlePostJob} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold mb-1">Job Title *</label>
                        <Input required value={postJobForm.title} onChange={(e) => setPostJobForm({ ...postJobForm, title: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Category</label>
                        <Select value={postJobForm.categorySlug} onChange={(e) => setPostJobForm({ ...postJobForm, categorySlug: e.target.value })}>
                          {categories?.map((cat) => (
                            <option key={cat.id} value={cat.slug}>{cat.nameEn}</option>
                          ))}
                        </Select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Employment Type</label>
                        <Select value={postJobForm.jobType} onChange={(e) => setPostJobForm({ ...postJobForm, jobType: e.target.value })}>
                          <option value="FULL_TIME">Full Time</option>
                          <option value="PART_TIME">Part Time</option>
                          <option value="INTERNSHIP">Internship</option>
                          <option value="REMOTE">Remote</option>
                          <option value="CONTRACT">Contract</option>
                        </Select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">City *</label>
                        <Input required value={postJobForm.locationCity} onChange={(e) => setPostJobForm({ ...postJobForm, locationCity: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Qualification</label>
                        <Input value={postJobForm.minEducation} onChange={(e) => setPostJobForm({ ...postJobForm, minEducation: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Experience</label>
                        <Input value={postJobForm.experienceRange} onChange={(e) => setPostJobForm({ ...postJobForm, experienceRange: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Salary Range</label>
                        <Input value={postJobForm.salaryRange} onChange={(e) => setPostJobForm({ ...postJobForm, salaryRange: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Company Display Name</label>
                        <Input placeholder="Optional override or subsidiary name" value={postJobForm.companyName} onChange={(e) => setPostJobForm({ ...postJobForm, companyName: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Work Address / Area</label>
                        <Input placeholder="e.g., 150ft Ring Road, Rajkot" value={postJobForm.workLocation} onChange={(e) => setPostJobForm({ ...postJobForm, workLocation: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">HR Contact Info</label>
                        <Input placeholder="HR phone or email" value={postJobForm.contactInfo} onChange={(e) => setPostJobForm({ ...postJobForm, contactInfo: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Closing Date</label>
                        <Input type="date" value={postJobForm.applicationExpiry} onChange={(e) => setPostJobForm({ ...postJobForm, applicationExpiry: e.target.value })} />
                      </div>
                    </div>
                    <Textarea required rows={3} placeholder="Job description *" value={postJobForm.description} onChange={(e) => setPostJobForm({ ...postJobForm, description: e.target.value })} />
                    <Textarea rows={2} placeholder="Key responsibilities" value={postJobForm.responsibilities} onChange={(e) => setPostJobForm({ ...postJobForm, responsibilities: e.target.value })} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input placeholder="Required skills (comma-separated)" value={postJobForm.skillsRequired} onChange={(e) => setPostJobForm({ ...postJobForm, skillsRequired: e.target.value })} />
                      <Input placeholder="Required documents (e.g. Resume, Degree Certificate)" value={postJobForm.requiredDocuments} onChange={(e) => setPostJobForm({ ...postJobForm, requiredDocuments: e.target.value })} />
                    </div>
                    <Button type="submit">Submit Job Posting</Button>
                  </form>
                </Card>
              )}

              {hiringSubTab === 'listings' && (
                hiringJobsLoading ? <Skeleton className="h-44" /> : !hiringJobs?.length ? <EmptyState title="No job listings found" /> : (
                  <div className="space-y-3">
                    {hiringJobs.map((j) => (
                      <Card key={j.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge tone={toneForStatus(j.status)}>{j.status}</Badge>
                            <span className="font-bold text-[#101D35]">{j.title}</span>
                          </div>
                          <p className="text-xs text-[#475569] mt-1">
                            {j.employer?.companyName} • {j.locationCity} • {j._count?.applications ?? 0} application(s)
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setCandJobFilter(j.id);
                              setHiringSubTab('candidates');
                            }}
                          >
                            Applications ({j._count?.applications ?? 0})
                          </Button>
                          {j.status === 'PUBLISHED' && (
                            <Button size="sm" variant="outline" onClick={() => handleModerateHiringJob(j.id, 'PAUSED')}>Pause</Button>
                          )}
                          {j.status !== 'CLOSED' && (
                            <Button size="sm" variant="outline" onClick={() => handleModerateHiringJob(j.id, 'CLOSED')}>Close</Button>
                          )}
                        </div>
                      </Card>
                    ))}
                  </div>
                )
              )}

              {hiringSubTab === 'candidates' && (
                <div className="space-y-4">
                  <Card className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select value={candJobFilter} onChange={(e) => setCandJobFilter(e.target.value)}>
                      <option value="">All Job Postings</option>
                      {hiringJobs?.map((j: any) => <option key={j.id} value={j.id}>{j.title}</option>)}
                    </Select>
                    <Select value={candStatusFilter} onChange={(e) => setCandStatusFilter(e.target.value)}>
                      <option value="">All Statuses</option>
                      <option value="SUBMITTED">Applied</option>
                      <option value="UNDER_REVIEW">Under Review</option>
                      <option value="SHORTLISTED">Shortlisted</option>
                      <option value="INTERVIEW_SCHEDULED">Interview Scheduled</option>
                      <option value="INTERVIEW_COMPLETED">Interview Completed</option>
                      <option value="SELECTED">Selected</option>
                      <option value="HIRED">Hired</option>
                      <option value="REJECTED">Rejected</option>
                    </Select>
                  </Card>

                  {interviewTargetId && (
                    <Card className="p-5 border-2 border-[#D6A84B] space-y-3">
                      <h3 className="text-sm font-bold text-[#101D35]">Schedule Candidate Interview</h3>
                      <form onSubmit={handleScheduleInterview} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                        <Input type="datetime-local" required value={interviewForm.scheduledAt} onChange={(e) => setInterviewForm({ ...interviewForm, scheduledAt: e.target.value })} />
                        <Select value={interviewForm.mode} onChange={(e) => setInterviewForm({ ...interviewForm, mode: e.target.value })}>
                          <option value="ONLINE_VIDEO">Online Video</option>
                          <option value="IN_PERSON">In Person</option>
                          <option value="PHONE">Phone Call</option>
                        </Select>
                        <Input placeholder="Meeting Link / Address" value={interviewForm.locationOrUrl} onChange={(e) => setInterviewForm({ ...interviewForm, locationOrUrl: e.target.value })} />
                        <Input placeholder="Interviewer Name" value={interviewForm.interviewer} onChange={(e) => setInterviewForm({ ...interviewForm, interviewer: e.target.value })} />
                        <div className="sm:col-span-4 flex gap-2">
                          <Button type="submit" size="sm">Confirm &amp; Notify Candidate</Button>
                          <Button type="button" size="sm" variant="outline" onClick={() => setInterviewTargetId(null)}>Cancel</Button>
                        </div>
                      </form>
                    </Card>
                  )}

                  {hiringAppsLoading ? <Skeleton className="h-44" /> : !hiringApps?.length ? <EmptyState title="No candidate applications match filter" /> : (
                    hiringApps.map((app) => (
                      <Card key={app.id} className="p-4 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[#101D35]">{app.member?.fullName}</span>
                              <Badge tone={toneForStatus(app.status)}>{app.status}</Badge>
                            </div>
                            <p className="text-xs text-[#475569] mt-0.5">
                              {app.job?.title} • Ed: {app.educationSummary || app.member?.education} • Skills: {app.skillsSummary || '-'}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            {(app.resumeUrl || app.resumeStorageKey || app.resumeFileName) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  try {
                                    const res = await apiFetch<{ signedUrl: string }>(
                                      `/jobs/applications/${app.id}/resume-download`,
                                    );
                                    if (res?.signedUrl) {
                                      window.open(res.signedUrl, '_blank', 'noopener,noreferrer');
                                    }
                                  } catch (err) {
                                    toast(err instanceof ApiError ? err.message : 'Download unauthorized', 'error');
                                  }
                                }}
                              >
                                <Download className="h-3.5 w-3.5" /> Resume
                              </Button>
                            )}
                            <Button size="sm" variant="gold" onClick={() => setInterviewTargetId(app.id)}>
                              <Calendar className="h-3.5 w-3.5" /> Schedule Interview
                            </Button>
                          </div>
                        </div>

                        {app.interviews?.length > 0 && (
                          <div className="rounded-lg bg-[#F7F6F2] p-2.5 text-xs space-y-1">
                            {app.interviews.map((iv: any) => (
                              <div key={iv.id} className="flex flex-wrap items-center justify-between gap-2">
                                <span>
                                  {new Date(iv.scheduledAt).toLocaleString()} • {iv.mode} • {iv.locationOrUrl || '-'}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <Badge tone={iv.status === 'COMPLETED' ? 'green' : 'gold'}>{iv.status}</Badge>
                                  {iv.status === 'SCHEDULED' && (
                                    <Button size="sm" variant="secondary" onClick={() => handleUpdateInterviewStatus(app.id, iv.id, 'COMPLETED')}>
                                      <CheckCircle2 className="h-3 w-3" /> Mark Completed
                                    </Button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#efeae0]">
                          <Input
                            className="sm:max-w-xs text-xs"
                            placeholder="Hiring note (sent in notification)..."
                            value={candNoteById[app.id] || ''}
                            onChange={(e) => setCandNoteById({ ...candNoteById, [app.id]: e.target.value })}
                          />
                          <div className="flex flex-wrap gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => handleHiringStatus(app.id, 'SHORTLISTED')}>Shortlist</Button>
                            <Button size="sm" variant="secondary" onClick={() => handleHiringStatus(app.id, 'SELECTED')}>
                              <UserCheck className="h-3.5 w-3.5" /> Select
                            </Button>
                            <Button size="sm" variant="primary" onClick={() => handleHiringStatus(app.id, 'HIRED')}>Hire</Button>
                            <Button size="sm" variant="danger" onClick={() => handleHiringStatus(app.id, 'REJECTED')}>Reject</Button>
                          </div>
                        </div>
                      </Card>
                    ))
                  )}
                </div>
              )}
            </div>
          )
        )}
      </div>

      {/* INLINE JOB DETAIL MODAL */}
      {detailJobId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto" onClick={() => setDetailJobId(null)}>
          <Card className="w-full max-w-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-[#efeae0] pb-3">
              <div>
                <Badge tone="navy">{detailJob?.jobType || 'JOB'}</Badge>
                <h2 className="text-xl font-bold text-[#101D35] mt-1">{detailJob?.title || 'Loading...'}</h2>
                <p className="text-xs text-[#475569]">
                  {detailJob?.employer?.companyName} • {detailJob?.locationCity}
                </p>
              </div>
              <button type="button" onClick={() => setDetailJobId(null)} className="p-1.5 rounded-lg bg-[#F7F6F2]"><X className="h-4 w-4" /></button>
            </div>
            {detailLoading ? <Skeleton className="h-40" /> : detailJob && (
              <div className="space-y-3 text-xs leading-relaxed">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#F7F6F2] p-3 rounded-xl">
                  <div><span className="text-[#475569] block">Salary</span><strong>{detailJob.salaryRange || '-'}</strong></div>
                  <div><span className="text-[#475569] block">Experience</span><strong>{detailJob.experienceRange || '-'}</strong></div>
                  <div><span className="text-[#475569] block">Qualification</span><strong>{detailJob.minEducation || '-'}</strong></div>
                  <div><span className="text-[#475569] block">Closing Date</span><strong>{detailJob.applicationExpiry ? new Date(detailJob.applicationExpiry).toLocaleDateString() : 'Open'}</strong></div>
                </div>
                <div><strong className="text-[#101D35] block mb-1">Role Description</strong><p className="whitespace-pre-line text-[#17243A]">{detailJob.description}</p></div>
                {detailJob.responsibilities && <div><strong className="text-[#101D35] block mb-1">Responsibilities</strong><p className="whitespace-pre-line text-[#17243A]">{detailJob.responsibilities}</p></div>}
                {detailJob.requirements && <div><strong className="text-[#101D35] block mb-1">Requirements</strong><p className="whitespace-pre-line text-[#17243A]">{detailJob.requirements}</p></div>}
                <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-[#efeae0]">
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="ghost" onClick={() => handleShareJob(detailJob)}>
                      <Share2 className="h-3.5 w-3.5" /> Share
                    </Button>
                    <Button size="sm" variant="ghost" className="text-red-700" onClick={() => handleReportJob(detailJob.id)}>
                      <Flag className="h-3.5 w-3.5" /> Report Job
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => toggleSaveJob(detailJob.id)}>
                      <Bookmark className="h-3.5 w-3.5" /> {savedJobIds.has(detailJob.id) ? dict.jobs.saved : dict.jobs.saveJob}
                    </Button>
                    {!appliedByJobId.has(detailJob.id) && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          const target = detailJob;
                          setDetailJobId(null);
                          if (!user) { toast('Sign in to apply.', 'info'); return; }
                          setApplyJob(target);
                        }}
                      >
                        {dict.jobs.applyNow}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* INLINE APPLY MODAL */}
      {applyJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto" onClick={() => setApplyJob(null)}>
          <Card className="w-full max-w-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div className="flex items-start justify-between border-b border-[#efeae0] pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#101D35]">Apply: {applyJob.title}</h2>
                <p className="text-xs text-[#475569]">{applyJob.employer?.companyName} • {applyJob.locationCity}</p>
              </div>
              <button type="button" onClick={() => setApplyJob(null)} className="p-1.5 rounded-lg bg-[#F7F6F2]"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleSubmitApplication} className="space-y-3">
              {myResumes && myResumes.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Select Saved Resume</label>
                  <Select value={applyForm.resumeId} onChange={(e) => setApplyForm({ ...applyForm, resumeId: e.target.value })}>
                    <option value="">-- Upload fresh resume below --</option>
                    {myResumes.map((r: any) => (
                      <option key={r.id} value={r.id}>{r.title} ({r.fileName}) {r.isDefault ? '★ Default' : ''}</option>
                    ))}
                  </Select>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Contact Phone *</label>
                  <Input required value={applyForm.contactPhone} onChange={(e) => setApplyForm({ ...applyForm, contactPhone: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Contact Email *</label>
                  <Input type="email" required value={applyForm.contactEmail} onChange={(e) => setApplyForm({ ...applyForm, contactEmail: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Qualification</label>
                  <Input value={applyForm.educationSummary} onChange={(e) => setApplyForm({ ...applyForm, educationSummary: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Experience</label>
                  <Input value={applyForm.experienceSummary} onChange={(e) => setApplyForm({ ...applyForm, experienceSummary: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Key Skills</label>
                <Input value={applyForm.skillsSummary} onChange={(e) => setApplyForm({ ...applyForm, skillsSummary: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Cover Note</label>
                <Textarea rows={2} value={applyForm.coverLetter} onChange={(e) => setApplyForm({ ...applyForm, coverLetter: e.target.value })} />
              </div>
              <div className="rounded-xl border border-dashed border-[#D6A84B] bg-[#F7F6F2] p-3">
                <label className="block text-xs font-bold text-[#101D35] mb-1">
                  <Upload className="h-3.5 w-3.5 inline mr-1" /> Or Upload New Resume (PDF/DOCX, max 5MB)
                </label>
                <input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} className="text-xs w-full" />
              </div>
              {submittingApp && resumeFile && (
                <UploadLoader
                  fileName={resumeFile.name}
                  fileSize={resumeFile.size}
                  progress={applyUploadPct}
                />
              )}
              <FormLoader
                loading={submittingApp && !resumeFile}
                loadingText="Submitting application..."
                errorMessage={applyError}
              />
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setApplyJob(null)}>Cancel</Button>
                <ButtonLoader type="submit" size="sm" loading={submittingApp} loadingText="Submitting Application...">
                  Submit Application
                </ButtonLoader>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function JobsDirectoryPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-8"><Skeleton className="h-96" /></div>}>
      <JobsHubContent />
    </Suspense>
  );
}
