'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Briefcase, PlusCircle, Users } from 'lucide-react';
import { PERMISSIONS } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { DashboardSkeleton, ErrorState } from '@/components/loading';

export default function AdminDashboardPage() {
  const { user } = useApp();
  const canReadAdminDashboard = hasAnyPermission(user, [PERMISSIONS.REPORTS_READ]);
  const canManageJobs = hasAnyPermission(user, [PERMISSIONS.JOBS_MANAGE, PERMISSIONS.JOBS_APPLICATIONS_MANAGE]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiFetch<any>('/admin/dashboard'),
    enabled: canReadAdminDashboard,
  });

  const { data: jobReports, isLoading: jobsLoading } = useQuery({
    queryKey: ['admin-recruitment-reports'],
    queryFn: () => apiFetch<any>('/jobs/admin/reports'),
    enabled: !canReadAdminDashboard && canManageJobs,
  });

  if (canReadAdminDashboard && isLoading) return <DashboardSkeleton />;
  if (canReadAdminDashboard && isError) {
    return (
      <ErrorState
        title="Unable to load Admin Dashboard"
        onRetry={() => refetch()}
      />
    );
  }
  if (!canReadAdminDashboard && canManageJobs && jobsLoading) return <DashboardSkeleton />;

  if (!canReadAdminDashboard && canManageJobs) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#101D35]">Recruiter &amp; Employer Overview</h2>
            <p className="text-xs text-[#475569]">Manage your community job postings, candidate shortlisting, and interviews</p>
          </div>
          <Link href="/admin/jobs/create">
            <Button variant="gold" size="sm"><PlusCircle className="h-4 w-4" /> Post New Job</Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-5">
            <div className="text-xs font-semibold text-[#475569]">Published Jobs</div>
            <div className="mt-2 text-2xl font-bold text-[#101D35]">{jobReports?.jobsByStatus?.PUBLISHED ?? 0}</div>
          </Card>
          <Card className="p-5">
            <div className="text-xs font-semibold text-[#475569]">Scheduled Interviews</div>
            <div className="mt-2 text-2xl font-bold text-[#101D35]">{jobReports?.interviewsCount ?? 0}</div>
          </Card>
          <Card className="p-5">
            <div className="text-xs font-semibold text-[#475569]">Hired Candidates</div>
            <div className="mt-2 text-2xl font-bold text-[#28745B]">{jobReports?.appsByStatus?.HIRED ?? 0}</div>
          </Card>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href="/admin/jobs"><Button variant="outline"><Briefcase className="h-4 w-4" /> Manage Jobs</Button></Link>
          <Link href="/admin/jobs/applications"><Button variant="primary"><Users className="h-4 w-4" /> Review Applications</Button></Link>
        </div>
      </div>
    );
  }

  const kpis = [
    { label: 'Total Members', value: data?.totalMembers ?? 0, href: '/admin/members' },
    { label: 'Verified Members', value: data?.verifiedMembers ?? 0, href: '/admin/members' },
    { label: 'Pending Member Reviews', value: data?.pendingMembers ?? 0, href: '/admin/members' },
    { label: 'Matrimonial (Pending)', value: `${data?.matrimonialTotal ?? 0} (${data?.matrimonialPending ?? 0})`, href: '/admin/matrimonial' },
    { label: 'Convention Registrations', value: data?.conventionRegistrationsCount ?? 0, href: '/admin/events' },
    { label: 'Scholarship Applications', value: data?.scholarshipApplicationsCount ?? 0, href: '/admin/education' },
    { label: 'Welfare Pending Review', value: data?.welfarePending ?? 0, href: '/admin/welfare' },
    { label: 'Published Jobs', value: data?.publishedJobsCount ?? 0, href: '/admin/jobs' },
    { label: 'Job Applications', value: data?.jobApplicationsCount ?? 0, href: '/admin/jobs/applications' },
    { label: 'Gallery Media Items', value: data?.galleryMediaCount ?? 0, href: '/admin/gallery' },
    { label: 'Donations Collected (INR)', value: `₹${(data?.totalDonationsAmount ?? 0).toLocaleString('en-IN')}`, href: '/admin/finance' },
    { label: 'Approved Expenses (INR)', value: `₹${(data?.totalApprovedExpenses ?? 0).toLocaleString('en-IN')}`, href: '/admin/finance' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-[#475569]">
          Real-time operational metrics synchronized directly from PostgreSQL.
        </p>
        {hasAnyPermission(user, [PERMISSIONS.JOBS_MANAGE]) && (
          <Link href="/admin/jobs/create">
            <Button variant="gold" size="sm"><PlusCircle className="h-4 w-4" /> Post New Job</Button>
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="block">
            <Card className="p-4 hover:border-[#D6A84B] transition-colors h-full">
              <div className="text-xs font-semibold text-[#475569]">{k.label}</div>
              <div className="mt-1.5 text-2xl font-bold text-[#101D35]">{k.value}</div>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="p-5">
        <h2 className="text-base font-bold text-[#101D35] mb-3">Recent Audited Platform Activity</h2>
        <div className="divide-y divide-[#efeae0]">
          {data?.recentActivity?.map((log: any) => (
            <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <Badge tone="navy">{log.action}</Badge>
                <span className="ml-2 font-medium text-[#17243A]">{log.entityType}</span>
                {log.actor && <span className="ml-2 text-[#475569]">by {log.actor.fullName}</span>}
              </div>
              <span className="text-[#475569]">{new Date(log.createdAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
