'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Card, EmptyState, Input, Select, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, TableSkeleton } from '@/components/loading';
import { useApiLoading } from '@/hooks/useLoading';

export default function AdminEducationPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [cityIdFilter, setCityIdFilter] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const createScholReq = useApiLoading({ label: 'Publishing scholarship' });

  const { data: cities = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['public-cities'],
    queryFn: () => apiFetch('/cities/public'),
  });

  const { data: apps, isLoading: appsLoading } = useQuery({
    queryKey: ['admin-scholarship-apps', cityIdFilter],
    queryFn: () =>
      apiFetch<Array<any>>(`/scholarships/admin/applications${cityIdFilter ? `?cityId=${cityIdFilter}` : ''}`),
  });
  const { data: jobs, isLoading: jobsLoading } = useQuery({
    queryKey: ['admin-jobs', cityIdFilter],
    queryFn: () => apiFetch<Array<any>>(`/jobs/admin/all${cityIdFilter ? `?cityId=${cityIdFilter}` : ''}`),
  });
  const { data: mentorships = [], isLoading: mentorshipsLoading } = useQuery({
    queryKey: ['admin-mentorships'],
    queryFn: () => apiFetch<Array<any>>('/careers/admin/mentorships'),
  });

  const [schForm, setSchForm] = useState({
    code: '',
    title: '',
    description: '',
    eligibility: '',
    amountPerStudent: '10000',
    academicYear: '2026-27',
    deadline: '2026-12-31',
  });

  async function createScholarship(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createScholReq.run(() =>
        apiFetch('/scholarships', {
          method: 'POST',
          body: JSON.stringify({ ...schForm, amountPerStudent: Number(schForm.amountPerStudent) }),
        }),
      );
      toast('Scholarship published.', 'success');
      setSchForm({ code: '', title: '', description: '', eligibility: '', amountPerStudent: '10000', academicYear: '2026-27', deadline: '2026-12-31' });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function reviewApp(id: string, status: string) {
    const key = `app:${id}:${status}`;
    setBusyKey(key);
    try {
      await apiFetch(`/scholarships/admin/applications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast(`Application ${status}.`, 'success');
      qc.invalidateQueries({ queryKey: ['admin-scholarship-apps'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function moderateJob(id: string, status: string) {
    const key = `job:${id}:${status}`;
    setBusyKey(key);
    try {
      await apiFetch(`/jobs/admin/${id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast(`Job ${status}.`, 'success');
      qc.invalidateQueries({ queryKey: ['admin-jobs'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Moderation failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function moderateMentorship(id: string, status: string) {
    const key = `mentor:${id}:${status}`;
    setBusyKey(key);
    try {
      await apiFetch(`/careers/admin/mentorships/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast(`Mentorship updated to ${status}.`, 'success');
      qc.invalidateQueries({ queryKey: ['admin-mentorships'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-[#475569]">
          Manage educational scholarships, student verifications, and career mentorship reviews.
        </p>
        <div className="w-56">
          <Select value={cityIdFilter} onChange={(e) => setCityIdFilter(e.target.value)}>
            <option value="">All Accessible Cities</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>
      </div>

      <Card className="p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#101D35]">Publish New Scholarship</h2>
        <form onSubmit={createScholarship} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Input required placeholder="Code (e.g. BC-EDU-2026)" value={schForm.code} onChange={(e) => setSchForm({ ...schForm, code: e.target.value })} />
            <Input required placeholder="Scholarship Title" value={schForm.title} onChange={(e) => setSchForm({ ...schForm, title: e.target.value })} />
            <Input type="number" required placeholder="Amount" value={schForm.amountPerStudent} onChange={(e) => setSchForm({ ...schForm, amountPerStudent: e.target.value })} />
            <Input type="date" required value={schForm.deadline} onChange={(e) => setSchForm({ ...schForm, deadline: e.target.value })} />
          </div>
          <Input required placeholder="Eligibility requirements" value={schForm.eligibility} onChange={(e) => setSchForm({ ...schForm, eligibility: e.target.value })} />
          <Textarea rows={2} required placeholder="Description" value={schForm.description} onChange={(e) => setSchForm({ ...schForm, description: e.target.value })} />
          <ButtonLoader
            type="submit"
            status={createScholReq.status}
            loadingText="Publishing..."
            successText="Published"
          >
            Publish Scholarship
          </ButtonLoader>
        </form>
      </Card>

      <Card className="p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#101D35]">Scholarship Applications &amp; Uploaded Documents</h2>
        {appsLoading ? (
          <TableSkeleton rows={4} cols={3} />
        ) : !apps?.length ? <EmptyState title="No scholarship applications yet" /> : apps.map((a) => (
          <div key={a.id} className="rounded-lg bg-[#F7F6F2] p-3.5 text-sm space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <strong>{a.member?.fullName}</strong> ({a.applicationNumber}) — {a.scholarship?.title} ({a.percentageOrGpa})
                {a.assignedCity?.name && <span className="text-xs text-[#475569]"> • Team: {a.assignedCity.name}</span>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {a.isFallbackAssigned && <Badge tone="gold">Fallback Assigned</Badge>}
                <Badge tone="gold">{a.status}</Badge>
                <ButtonLoader
                  size="sm"
                  variant="secondary"
                  loading={busyKey === `app:${a.id}:APPROVED`}
                  loadingText="Processing..."
                  onClick={() => reviewApp(a.id, 'APPROVED')}
                >
                  Approve
                </ButtonLoader>
                <ButtonLoader
                  size="sm"
                  variant="outline"
                  loading={busyKey === `app:${a.id}:REJECTED`}
                  loadingText="Processing..."
                  onClick={() => reviewApp(a.id, 'REJECTED')}
                >
                  Reject
                </ButtonLoader>
              </div>
            </div>
            {a.documents && a.documents.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {a.documents.map((doc: any) => (
                  <a
                    key={doc.key}
                    href={doc.signedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#e5dfd0] bg-white px-2.5 py-1 text-xs font-medium text-[#111D35] hover:border-[#D6AA48]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#1A5C46]" />
                    {doc.name}
                    <ExternalLink className="h-3 w-3 text-[#475569]" />
                  </a>
                ))}
              </div>
            )}
          </div>
        ))}
      </Card>

      <Card className="p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#101D35]">Career Mentorship Requests &amp; Mentors</h2>
        {mentorshipsLoading ? (
          <TableSkeleton rows={3} cols={3} />
        ) : !mentorships.length ? (
          <EmptyState title="No mentorship entries yet" />
        ) : mentorships.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F7F6F2] p-3 text-sm">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Badge tone="gold">{m.domain}</Badge>
                <strong>{m.topic}</strong>
              </div>
              <div className="text-xs text-[#475569] mt-0.5">
                Mentor: {m.mentorMember?.fullName}
                {m.menteeName ? ` • Request by: ${m.menteeName}` : ''}
                {m.requestMessage ? ` — "${m.requestMessage}"` : ''}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="navy">{m.status}</Badge>
              <ButtonLoader
                size="sm"
                variant="secondary"
                loading={busyKey === `mentor:${m.id}:ACTIVE`}
                onClick={() => moderateMentorship(m.id, 'ACTIVE')}
              >
                Activate
              </ButtonLoader>
              <ButtonLoader
                size="sm"
                variant="outline"
                loading={busyKey === `mentor:${m.id}:COMPLETED`}
                onClick={() => moderateMentorship(m.id, 'COMPLETED')}
              >
                Complete
              </ButtonLoader>
            </div>
          </div>
        ))}
      </Card>

      <Card className="p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#101D35]">Job Listing Moderation</h2>
        {jobsLoading ? (
          <TableSkeleton rows={4} cols={3} />
        ) : jobs?.map((j) => (
          <div key={j.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#F7F6F2] p-3 text-sm">
            <div>
              <strong>{j.title}</strong> — {j.employer?.companyName} ({j.locationCity})
            </div>
            <div className="flex items-center gap-2">
              <Badge tone="navy">{j.status}</Badge>
              <ButtonLoader
                size="sm"
                variant="secondary"
                loading={busyKey === `job:${j.id}:PUBLISHED`}
                loadingText="Publishing..."
                onClick={() => moderateJob(j.id, 'PUBLISHED')}
              >
                Publish
              </ButtonLoader>
              <ButtonLoader
                size="sm"
                variant="danger"
                loading={busyKey === `job:${j.id}:REJECTED`}
                loadingText="Rejecting..."
                onClick={() => moderateJob(j.id, 'REJECTED')}
              >
                Reject
              </ButtonLoader>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
