'use client';

import React, { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Download, FileCheck, UserCheck } from 'lucide-react';
import { API_BASE, apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton } from '@/components/ui/primitives';

export default function AdminJobApplicationsPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const params = useSearchParams();
  const [jobIdFilter, setJobIdFilter] = useState(params.get('jobId') || '');
  const [cityIdFilter, setCityIdFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [interviewTarget, setInterviewTarget] = useState<string | null>(null);
  const [interviewForm, setInterviewForm] = useState({
    scheduledAt: '',
    mode: 'ONLINE_VIDEO',
    locationOrUrl: '',
    interviewer: '',
    notes: '',
  });
  const [noteById, setNoteById] = useState<Record<string, string>>({});

  const { data: jobs } = useQuery({
    queryKey: ['admin-jobs-filter'],
    queryFn: () => apiFetch<Array<any>>('/jobs/admin/all').catch(() => []),
  });

  const { data: cities = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['public-cities'],
    queryFn: () => apiFetch('/cities/public'),
  });

  const { data: applications, isLoading } = useQuery({
    queryKey: ['admin-job-applications', jobIdFilter, cityIdFilter, statusFilter, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (jobIdFilter) qs.set('jobId', jobIdFilter);
      if (cityIdFilter) qs.set('cityId', cityIdFilter);
      if (statusFilter) qs.set('status', statusFilter);
      if (search) qs.set('search', search);
      return apiFetch<Array<any>>(`/jobs/admin/applications?${qs.toString()}`);
    },
  });

  async function updateStatus(id: string, status: string) {
    try {
      await apiFetch(`/jobs/admin/applications/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          employerNote: noteById[id] || undefined,
        }),
      });
      toast(`Candidate marked as ${status}.`, 'success');
      qc.invalidateQueries({ queryKey: ['admin-job-applications'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Status update failed', 'error');
    }
  }

  async function scheduleInterview(e: React.FormEvent) {
    e.preventDefault();
    if (!interviewTarget) return;
    try {
      await apiFetch(`/jobs/admin/applications/${interviewTarget}/interview`, {
        method: 'POST',
        body: JSON.stringify(interviewForm),
      });
      toast('Interview scheduled & candidate notified.', 'success');
      setInterviewTarget(null);
      setInterviewForm({ scheduledAt: '', mode: 'ONLINE_VIDEO', locationOrUrl: '', interviewer: '', notes: '' });
      qc.invalidateQueries({ queryKey: ['admin-job-applications'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Interview scheduling failed', 'error');
    }
  }

  const toneForStatus = (status: string) => {
    if (status === 'HIRED' || status === 'SELECTED') return 'green';
    if (status === 'REJECTED' || status === 'WITHDRAWN') return 'red';
    if (status === 'SHORTLISTED' || status === 'INTERVIEW_SCHEDULED') return 'gold';
    return 'navy';
  };

  return (
    <div className="space-y-5">
      <p className="text-xs sm:text-sm text-[#475569]">
        Shortlist applicants, inspect resumes, schedule interviews, and record hiring decisions.
      </p>

      <Card className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <Input placeholder="Search candidate name, email, skills..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={cityIdFilter} onChange={(e) => setCityIdFilter(e.target.value)}>
          <option value="">All Accessible Cities</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Select value={jobIdFilter} onChange={(e) => setJobIdFilter(e.target.value)}>
          <option value="">All Job Listings</option>
          {jobs?.map((j: any) => (
            <option key={j.id} value={j.id}>{j.title}</option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="SHORTLISTED">Shortlisted</option>
          <option value="INTERVIEW_SCHEDULED">Interview Scheduled</option>
          <option value="SELECTED">Selected</option>
          <option value="HIRED">Hired</option>
          <option value="REJECTED">Rejected</option>
        </Select>
      </Card>

      {interviewTarget && (
        <Card className="p-5 border-2 border-[#D6A84B] space-y-3">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#D6A84B]" /> Schedule Candidate Interview
          </h2>
          <form onSubmit={scheduleInterview} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold mb-1">Date &amp; Time *</label>
              <Input
                type="datetime-local"
                required
                value={interviewForm.scheduledAt}
                onChange={(e) => setInterviewForm({ ...interviewForm, scheduledAt: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Interview Mode</label>
              <Select value={interviewForm.mode} onChange={(e) => setInterviewForm({ ...interviewForm, mode: e.target.value })}>
                <option value="ONLINE_VIDEO">Online Video</option>
                <option value="IN_PERSON">In Person</option>
                <option value="PHONE">Phone Call</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Meeting Link / Venue</label>
              <Input
                placeholder="https://meet... or Office Address"
                value={interviewForm.locationOrUrl}
                onChange={(e) => setInterviewForm({ ...interviewForm, locationOrUrl: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Interviewer</label>
              <Input
                placeholder="Panel Name"
                value={interviewForm.interviewer}
                onChange={(e) => setInterviewForm({ ...interviewForm, interviewer: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Input
                placeholder="Candidate instructions or notes..."
                value={interviewForm.notes}
                onChange={(e) => setInterviewForm({ ...interviewForm, notes: e.target.value })}
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm">Confirm Schedule</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setInterviewTarget(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : !applications?.length ? (
        <EmptyState title="No applications match the filter" />
      ) : (
        <div className="space-y-3">
          {applications.map((app) => (
            <Card key={app.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-[#101D35]">{app.member?.fullName}</h2>
                    <span className="text-xs font-mono text-[#475569]">({app.member?.memberNumber})</span>
                    <Badge tone={toneForStatus(app.status)}>{app.status}</Badge>
                  </div>
                  <p className="text-xs font-semibold text-[#28745B] mt-0.5">
                    Applied for: {app.job?.title} ({app.job?.employer?.companyName})
                  </p>
                  <p className="text-xs text-[#475569] mt-1">
                    Phone: {app.contactPhone || app.member?.mobileNumber} • Email: {app.contactEmail || app.member?.user?.email} • Ed: {app.educationSummary || app.member?.education}
                  </p>
                  {app.skillsSummary && (
                    <p className="text-xs text-[#17243A] mt-1"><strong>Skills:</strong> {app.skillsSummary}</p>
                  )}
                  {app.coverLetter && (
                    <p className="text-xs text-[#475569] mt-1 italic">&ldquo;{app.coverLetter}&rdquo;</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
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
                  <Button size="sm" variant="gold" onClick={() => setInterviewTarget(app.id)}>
                    <Calendar className="h-3.5 w-3.5" /> Schedule Interview
                  </Button>
                </div>
              </div>

              <div className="pt-2 border-t border-[#efeae0] flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                <Input
                  className="lg:max-w-sm text-xs"
                  placeholder="Optional feedback note to candidate..."
                  value={noteById[app.id] || ''}
                  onChange={(e) => setNoteById({ ...noteById, [app.id]: e.target.value })}
                />
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => updateStatus(app.id, 'UNDER_REVIEW')}>Reviewing</Button>
                  <Button size="sm" variant="outline" onClick={() => updateStatus(app.id, 'SHORTLISTED')}>Shortlist</Button>
                  <Button size="sm" variant="secondary" onClick={() => updateStatus(app.id, 'SELECTED')}>
                    <UserCheck className="h-3.5 w-3.5" /> Select
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => updateStatus(app.id, 'HIRED')}>Mark Hired</Button>
                  <Button size="sm" variant="danger" onClick={() => updateStatus(app.id, 'REJECTED')}>Reject</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
