'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Briefcase, PlusCircle, ShieldCheck, Users } from 'lucide-react';
import { PERMISSIONS } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { ADMIN_NAV_GROUPS, hasStrictItemAccess } from '@/components/admin/layout/admin-navigation';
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

  if (!canReadAdminDashboard) {
    const permittedModules = ADMIN_NAV_GROUPS.flatMap((g) => g.items).filter((item) =>
      hasStrictItemAccess(user, item),
    );
    return (
      <div className="space-y-5" data-testid="scoped-admin-modules">
        <Card className="p-5 bg-[#101D35] text-white border-[#D6A84B]">
          <div className="flex items-center gap-2 text-[#D6A84B] text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="h-4 w-4" />
            <span>Authorized Admin Workspace</span>
          </div>
          <h2 className="mt-1 text-xl font-bold">{user?.fullName}</h2>
          <p className="mt-1 text-sm text-slate-200">
            Showing only administrative modules permitted for your assigned roles.
          </p>
        </Card>

        {permittedModules.length === 0 ? (
          <Card className="p-6 text-center text-sm text-[#475569]">
            No administrative modules are currently assigned to your role. Contact your Super Admin.
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {permittedModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <Link key={mod.id} href={mod.href}>
                  <Card className="p-5 h-full hover:border-[#D6A84B] transition-colors">
                    <div className="flex items-center gap-2.5 text-[#101D35] font-bold">
                      <Icon className="h-5 w-5 text-[#28745B]" />
                      <span>{mod.label}</span>
                    </div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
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

  const uniqueCities = Array.from(
    new Set(
      (user?.cityAssignments || [])
        .map((c) => c.cityName || c.cityCode)
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const cityLabel =
    uniqueCities.length > 0 ? uniqueCities.join(', ') : 'Platform-Wide Access';

  const pendingApprovals = [
    {
      label: 'Pending Member Reviews',
      count: data?.pendingMembers ?? 0,
      href: '/admin/members',
      allowed: hasAnyPermission(user, [PERMISSIONS.MEMBERS_READ, PERMISSIONS.MEMBERS_VERIFY]),
    },
    {
      label: 'Matrimonial Pending',
      count: data?.matrimonialPending ?? 0,
      href: '/admin/matrimonial',
      allowed: hasAnyPermission(user, [PERMISSIONS.MATRIMONIAL_READ, PERMISSIONS.MATRIMONIAL_MODERATE]),
    },
    {
      label: 'Welfare Requests Pending',
      count: data?.welfarePending ?? 0,
      href: '/admin/welfare',
      allowed: hasAnyPermission(user, [PERMISSIONS.WELFARE_READ, PERMISSIONS.WELFARE_REVIEW]),
    },
    {
      label: 'Job Applications',
      count: data?.jobApplicationsCount ?? 0,
      href: '/admin/jobs/applications',
      allowed: hasAnyPermission(user, [PERMISSIONS.JOBS_MANAGE, PERMISSIONS.JOBS_APPLICATIONS_MANAGE]),
    },
  ].filter((q) => q.allowed);

  const permittedMobileModules = ADMIN_NAV_GROUPS.flatMap((g) => g.items).filter(
    (item) => item.id !== 'overview' && hasStrictItemAccess(user, item),
  );

  return (
    <div className="space-y-6">
      {/* Dedicated Mobile Admin Experience (< 768px) */}
      <div className="md:hidden space-y-4" data-testid="mobile-admin-dashboard">
        <Card className="p-4 bg-[#101D38] text-white border-[#D6AD4B] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#18294A] border border-[#D6AD4B]/50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#D6AD4B]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{user?.roles?.[0] || 'ADMIN'}</span>
            </span>
            <span className="text-[11px] font-medium text-slate-200 truncate">{cityLabel}</span>
          </div>
          <div className="text-lg font-extrabold text-white truncate">{user?.fullName}</div>
          <div className="flex flex-wrap gap-2 pt-1">
            {hasAnyPermission(user, [PERMISSIONS.JOBS_MANAGE]) && (
              <Link href="/admin/jobs/create" className="flex-1">
                <Button variant="gold" size="sm" className="w-full min-h-[44px]">
                  <PlusCircle className="h-4 w-4" /> Post Job
                </Button>
              </Link>
            )}
            <Link href="/admin/settings" className="flex-1">
              <Button variant="outlineDark" size="sm" className="w-full min-h-[44px]">
                Settings
              </Button>
            </Link>
          </div>
        </Card>

        {pendingApprovals.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#23785B]">
              Pending Approvals &amp; Queues
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {pendingApprovals.map((q) => (
                <Link key={q.href} href={q.href} className="block">
                  <Card className="p-3.5 border-[#D6AD4B]/70 bg-white active:bg-[#F7F6F1] h-full">
                    <div className="text-2xl font-extrabold text-[#101D38]">{q.count}</div>
                    <div className="mt-1 text-xs font-semibold text-[#475569] leading-snug">
                      {q.label}
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#101D38]">
            Platform Metrics
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            {kpis.slice(0, 8).map((k) => (
              <Link key={k.label} href={k.href} className="block">
                <Card className="p-3.5 h-full">
                  <div className="text-[11px] font-semibold text-[#475569]">{k.label}</div>
                  <div className="mt-1 text-lg font-extrabold text-[#101D38] truncate">{k.value}</div>
                </Card>
              </Link>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#101D38]">
            Authorized Management Modules
          </h2>
          <div className="grid grid-cols-2 gap-2.5">
            {permittedMobileModules.slice(0, 8).map((mod) => {
              const Icon = mod.icon;
              return (
                <Link key={mod.id} href={mod.href}>
                  <Card className="p-3.5 h-full flex items-center gap-2.5 min-h-[56px] active:bg-[#F7F6F1]">
                    <Icon className="h-4 w-4 text-[#23785B] shrink-0" />
                    <span className="text-xs font-bold text-[#101D38] leading-tight line-clamp-2">
                      {mod.label}
                    </span>
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>

        {data?.recentActivity?.length > 0 && (
          <Card className="p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-[#101D38]">Recent Audit Activity</h2>
            <div className="divide-y divide-[#efeae0]">
              {data.recentActivity.slice(0, 5).map((log: any) => (
                <div key={log.id} className="py-2.5 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <Badge tone="navy">{log.action}</Badge>
                    <span className="text-[11px] text-[#475569]">
                      {new Date(log.createdAt).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <div className="text-[#17243A] font-medium truncate">
                    {log.entityType} {log.actor ? `• ${log.actor.fullName}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      {/* Preserved Desktop Admin Dashboard (>= 768px) */}
      <div className="hidden md:block space-y-6">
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
    </div>
  );
}
