'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, BarChart3, Briefcase, Building2, Calendar, FileCheck, Flag } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, EmptyState, Select, Skeleton } from '@/components/ui/primitives';

export default function AdminRecruitmentReportsPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [cityIdFilter, setCityIdFilter] = useState('');

  const { data: cities = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['public-cities'],
    queryFn: () => apiFetch('/cities/public'),
  });

  const { data: report, isLoading } = useQuery({
    queryKey: ['admin-recruitment-reports', cityIdFilter],
    queryFn: () =>
      apiFetch<any>(`/jobs/admin/reports${cityIdFilter ? `?cityId=${cityIdFilter}` : ''}`),
  });

  const { data: reportedJobs = [] } = useQuery({
    queryKey: ['admin-reported-jobs', cityIdFilter],
    queryFn: () =>
      apiFetch<Array<any>>(`/jobs/admin/reported-jobs${cityIdFilter ? `?cityId=${cityIdFilter}` : ''}`),
  });

  const resolveReportMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      status: 'RESOLVED' | 'DISMISSED';
      suspendJob?: boolean;
      suspendEmployer?: boolean;
    }) =>
      apiFetch(`/jobs/admin/reported-jobs/${payload.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      toast('Reported job action saved.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-reported-jobs'] });
      qc.invalidateQueries({ queryKey: ['admin-jobs'] });
      qc.invalidateQueries({ queryKey: ['admin-employers'] });
    },
    onError: (err: Error) => toast(err instanceof ApiError ? err.message : 'Failed', 'error'),
  });

  if (isLoading) return <Skeleton className="h-72" />;

  const jobsByStatus = report?.jobsByStatus || {};
  const appsByStatus = report?.appsByStatus || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-[#475569]">
          City-scoped hiring funnel breakdown, verified employers, and reported job moderation.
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Published Jobs</span>
            <Briefcase className="h-4 w-4 text-[#28745B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">{jobsByStatus.PUBLISHED || 0}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Total Employers</span>
            <Building2 className="h-4 w-4 text-[#D6A84B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">{report?.employersCount || 0}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Scheduled Interviews</span>
            <Calendar className="h-4 w-4 text-[#101D35]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#101D35]">{report?.interviewsCount || 0}</div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Hired Candidates</span>
            <FileCheck className="h-4 w-4 text-[#28745B]" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[#28745B]">{appsByStatus.HIRED || 0}</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <h2 className="text-base font-bold text-[#101D35]">Jobs by Status</h2>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {Object.entries(jobsByStatus).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between rounded-lg bg-[#F7F6F2] p-2.5">
                <span className="font-semibold text-[#17243A]">{k}</span>
                <Badge tone="navy">{String(v)}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-base font-bold text-[#101D35]">Applications Funnel</h2>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {Object.entries(appsByStatus).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between rounded-lg bg-[#F7F6F2] p-2.5">
                <span className="font-semibold text-[#17243A]">{k}</span>
                <Badge tone={k === 'HIRED' || k === 'SELECTED' ? 'green' : 'gold'}>{String(v)}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
          <Flag className="h-4 w-4 text-red-700" /> Reported Job Listings ({reportedJobs.length})
        </h2>
        {reportedJobs.length === 0 ? (
          <EmptyState title="No job reports submitted" />
        ) : (
          <div className="space-y-2.5">
            {reportedJobs.map((rep: any) => (
              <div key={rep.id} className="rounded-xl border border-[#e5dfd0] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-[#101D35] flex flex-wrap items-center gap-2">
                    <span>{rep.job?.title} ({rep.job?.employer?.companyName})</span>
                    <Badge tone={rep.status === 'RESOLVED' ? 'green' : rep.status === 'DISMISSED' ? 'slate' : 'red'}>
                      {rep.status}
                    </Badge>
                    {rep.isFallbackAssigned && <Badge tone="gold">Fallback Assigned</Badge>}
                  </div>
                  <div className="text-[#475569] mt-0.5">
                    Reason: <strong>{rep.reason}</strong> • Reporter: {rep.reporter?.fullName} • {rep.details || 'No extra details'}
                  </div>
                </div>
                {rep.status === 'PENDING' && (
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => resolveReportMutation.mutate({ id: rep.id, status: 'RESOLVED' })}
                    >
                      Resolve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => resolveReportMutation.mutate({ id: rep.id, status: 'RESOLVED', suspendJob: true })}
                    >
                      Pause Job &amp; Resolve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => resolveReportMutation.mutate({ id: rep.id, status: 'DISMISSED' })}
                    >
                      Dismiss
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#D6A84B]" /> Recent Recruitment Activity
        </h2>
        <div className="space-y-2">
          {report?.recentActivities?.map((act: any) => (
            <div key={act.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F7F6F2] px-3 py-2 text-xs">
              <span>
                <strong className="text-[#101D35]">{act.action}</strong> — {act.details}
              </span>
              <span className="text-[#475569]">{new Date(act.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
