'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Building2, CheckCircle, PauseCircle, PlusCircle, Trash2, Users, XCircle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, EmptyState, Input, Select } from '@/components/ui/primitives';
import {
  ButtonLoader,
  ErrorState,
  SearchLoader,
  TableSkeleton,
} from '@/components/loading';

export default function AdminJobsPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [cityIdFilter, setCityIdFilter] = useState('');
  const [search, setSearch] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const { data: cities = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['public-cities'],
    queryFn: () => apiFetch('/cities/public'),
  });

  const { data: jobs, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ['admin-jobs', statusFilter, cityIdFilter, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (cityIdFilter) qs.set('cityId', cityIdFilter);
      if (search) qs.set('search', search);
      return apiFetch<Array<any>>(`/jobs/admin/all?${qs.toString()}`);
    },
  });

  async function moderateJob(id: string, status: string) {
    const key = `${id}:${status}`;
    if (busyKey === key) return;
    setBusyKey(key);
    try {
      await apiFetch(`/jobs/admin/${id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast(`Job marked as ${status}.`, 'success');
      qc.invalidateQueries({ queryKey: ['admin-jobs'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function deleteJob(id: string) {
    if (!window.confirm('Delete this job posting permanently?')) return;
    const key = `${id}:DELETE`;
    setBusyKey(key);
    try {
      await apiFetch(`/jobs/admin/${id}`, { method: 'DELETE' });
      toast('Job deleted.', 'info');
      qc.invalidateQueries({ queryKey: ['admin-jobs'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  const toneForStatus = (s: string) => {
    if (s === 'PUBLISHED' || s === 'APPROVED') return 'green';
    if (s === 'PAUSED' || s === 'PENDING_APPROVAL') return 'gold';
    if (s === 'CLOSED' || s === 'REJECTED' || s === 'EXPIRED') return 'red';
    return 'slate';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5dfd0] pb-3.5">
        <p className="text-xs sm:text-sm text-[#475569]">
          Publish, moderate, pause, or close job openings across verified community employers.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/jobs/applications">
            <Button size="sm" variant="outline"><Users className="h-4 w-4" /> Applications</Button>
          </Link>
          <Link href="/admin/jobs/employers">
            <Button size="sm" variant="outline"><Building2 className="h-4 w-4" /> Employers</Button>
          </Link>
          <Link href="/admin/jobs/create">
            <Button size="sm" variant="gold"><PlusCircle className="h-4 w-4" /> Post New Job</Button>
          </Link>
        </div>
      </div>

      <Card className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
        <Input
          placeholder="Search job title, city, company..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select value={cityIdFilter} onChange={(e) => setCityIdFilter(e.target.value)}>
          <option value="">All Accessible Cities</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="PUBLISHED">Published</option>
          <option value="DRAFT">Draft</option>
          <option value="PAUSED">Paused</option>
          <option value="EXPIRED">Expired</option>
          <option value="CLOSED">Closed</option>
          <option value="REJECTED">Rejected</option>
        </Select>
        <Link href="/admin/jobs/reports" className="inline-flex items-center justify-end text-xs font-semibold text-[#28745B] hover:underline">
          Reports &amp; Flagged Jobs →
        </Link>
      </Card>

      {isLoading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : isError ? (
        <ErrorState title="Unable to load job postings" onRetry={() => refetch()} />
      ) : !jobs?.length ? (
        <EmptyState title="No jobs match the current filter" />
      ) : (
        <div className="space-y-3">
          <SearchLoader active={isFetching && !isLoading} label="Updating job postings..." />
          {jobs.map((job) => (
            <Card key={job.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={toneForStatus(job.status)}>{job.status}</Badge>
                  <Badge tone="navy">{job.jobType}</Badge>
                  {job.isFallbackAssigned && <Badge tone="gold">Fallback Assigned</Badge>}
                  <span className="text-xs text-[#475569]">{job.jobCategory?.nameEn || job.category}</span>
                </div>
                <h2 className="text-base font-bold text-[#101D35] truncate">{job.title}</h2>
                <p className="text-xs text-[#475569]">
                  {job.employer?.companyName} • {job.locationCity} • {job.vacancies} vacancy(ies) •{' '}
                  <strong className="text-[#101D35]">{job._count?.applications ?? 0} application(s)</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link href={`/admin/jobs/applications?jobId=${job.id}`}>
                  <Button size="sm" variant="outline">Review Candidates</Button>
                </Link>
                {job.status === 'PENDING_APPROVAL' && (
                  <ButtonLoader
                    size="sm"
                    variant="outline"
                    loading={busyKey === `${job.id}:APPROVED`}
                    loadingText="Processing..."
                    onClick={() => moderateJob(job.id, 'APPROVED')}
                  >
                    Approve
                  </ButtonLoader>
                )}
                {job.status !== 'PUBLISHED' && (
                  <ButtonLoader
                    size="sm"
                    variant="secondary"
                    loading={busyKey === `${job.id}:PUBLISHED`}
                    loadingText="Publishing..."
                    onClick={() => moderateJob(job.id, 'PUBLISHED')}
                  >
                    <CheckCircle className="h-3.5 w-3.5" /> Publish
                  </ButtonLoader>
                )}
                {job.status === 'PUBLISHED' && (
                  <ButtonLoader
                    size="sm"
                    variant="outline"
                    loading={busyKey === `${job.id}:PAUSED`}
                    loadingText="Pausing..."
                    onClick={() => moderateJob(job.id, 'PAUSED')}
                  >
                    <PauseCircle className="h-3.5 w-3.5" /> Pause
                  </ButtonLoader>
                )}
                {job.status !== 'CLOSED' && (
                  <ButtonLoader
                    size="sm"
                    variant="outline"
                    loading={busyKey === `${job.id}:CLOSED`}
                    loadingText="Closing..."
                    onClick={() => moderateJob(job.id, 'CLOSED')}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Close
                  </ButtonLoader>
                )}
                <ButtonLoader
                  size="sm"
                  variant="danger"
                  loading={busyKey === `${job.id}:DELETE`}
                  loadingText="Deleting..."
                  onClick={() => deleteJob(job.id)}
                  aria-label="Delete job"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </ButtonLoader>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
