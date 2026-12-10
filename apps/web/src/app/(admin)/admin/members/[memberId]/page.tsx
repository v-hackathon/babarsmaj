'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  Edit3,
  History,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  ADMIN_PERMISSION_MODULES,
  AdminPagePermissionDefinition,
  PAGE_PERMISSION_ACTIONS,
  PERMISSIONS,
  PagePermissionAction,
  PagePermissionMatrix,
  PagePermissionStatus,
  RoleCode,
  buildPagePermissionMatrix,
} from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission, isExecutiveUser } from '@/lib/rbac';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';
import { ButtonLoader, ErrorState } from '@/components/loading';
import { ProfilePhotoCropperModal } from '@/components/shared/ProfilePhotoCropperModal';
import { MemberRemovalModal } from '@/components/admin/MemberRemovalModal';

type FullMemberProfileResponse = {
  personal: {
    id: string;
    userId: string;
    memberNumber: string;
    photoUrl: string | null;
    fullName: string;
    fatherName: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    mobileNumber: string | null;
    email: string;
    address: string | null;
    addressLine1: string | null;
    city: string | null;
    state: string | null;
    nativeVillage: string | null;
    occupation: string | null;
    education: string | null;
    verificationStatus: string;
    accountActive: boolean;
    joinedAt: string;
  };
  administrative: {
    websiteAdminId: string | null;
    designation: string;
    assignedCityId: string | null;
    assignedCityName: string | null;
    departmentCode: string;
    roleCode: string;
    roles: string[];
    tier: string | null;
    reportingAdmin: { id: string; fullName: string; email: string } | null;
    reportingToUserId: string | null;
    appointedAt: string | null;
    joinedAt: string;
    accountActive: boolean;
    responsibilities: string | null;
    biography: string | null;
  };
  activity: {
    jobsManaged: number;
    jobApplicationsReviewed: number;
    eventsManaged: number;
    matrimonialModerated: number;
    memberVerifications: number;
    announcementsPublished: number;
    supportRequestsHandled: number;
    recentActivities: Array<{
      id: string;
      action: string;
      entityType: string;
      entityId: string | null;
      createdAt: string;
    }>;
  };
  permissions: {
    isSuperAdmin: boolean;
    pagePermissions: PagePermissionMatrix;
    rawPermissionCodes: string[];
    permissionHistory: Array<{
      id: string;
      action: string;
      entityType: string;
      createdAt: string;
      actor: { id: string; fullName: string; email: string } | null;
      metadata: Record<string, unknown> | null;
    }>;
    appointmentHistory: Array<{
      id: string;
      action: string;
      previousRoleCode: string | null;
      newRoleCode: string | null;
      reason: string | null;
      createdAt: string;
      actor: { id: string; fullName: string; email: string } | null;
    }>;
  };
  options: {
    cities: Array<{ id: string; code: string; name: string }>;
    roles: Array<{
      id: string;
      code: string;
      name: string;
      rolePermissions: Array<{ permission: { code: string } }>;
    }>;
    reportingCandidates: Array<{ id: string; fullName: string; email: string }>;
  };
};

const MODULE_GROUP_ORDER: AdminPagePermissionDefinition['moduleGroup'][] = [
  'Governance & Administration',
  'Community Portals',
  'Jobs & Recruitment',
  'Content & Media',
  'Finance',
];

const DEPARTMENT_OPTIONS = [
  'ALL',
  'JOBS',
  'EVENTS',
  'MATRIMONIAL',
  'CONVENTIONS',
  'SCHOLARSHIPS',
  'WELFARE',
  'MEMBERS',
  'SUPPORT',
  'REPORTS',
];

const TIER_OPTIONS = [
  { value: 'MAIN_WEBSITE_ADMIN', label: 'Main Website Administrator' },
  { value: 'CITY_ADMIN', label: 'City Administrator' },
  { value: 'ASSISTANT_CITY_ADMIN', label: 'Assistant City Administrator' },
  { value: 'CITY_TEAM_MANAGER', label: 'Department Manager / Team Member' },
];

const ROLE_OPTIONS = [
  { code: RoleCode.SUPER_ADMIN, label: 'Super Admin' },
  { code: RoleCode.MAIN_ADMIN, label: 'Main Website Admin' },
  { code: RoleCode.CITY_ADMIN, label: 'City Admin' },
  { code: RoleCode.ASSISTANT_CITY_ADMIN, label: 'Assistant City Admin' },
  { code: RoleCode.CITY_DEPARTMENT_MANAGER, label: 'Department Manager' },
  { code: RoleCode.CITY_STAFF, label: 'Team Staff' },
  { code: RoleCode.MEMBER, label: 'Community Member (No Admin Access)' },
];

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

function StatusBadge({ status }: { status: PagePermissionStatus }) {
  if (status === 'ALLOWED') {
    return (
      <span className="inline-flex items-center rounded-full bg-[#DCFCE7] border border-[#86EFAC] px-2 py-0.5 text-[10px] font-bold text-[#166534]">
        Allowed
      </span>
    );
  }
  if (status === 'RESTRICTED') {
    return (
      <span className="inline-flex items-center rounded-full bg-[#FEE2E2] border border-[#FECACA] px-2 py-0.5 text-[10px] font-bold text-[#991B1B]">
        Restricted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[#F1F5F9] border border-[#E2E8F0] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
      Not Assigned
    </span>
  );
}

function MemberProfileContent() {
  const { memberId } = useParams<{ memberId: string }>();
  const searchParams = useSearchParams();
  const { user: actor, toast, refreshUser } = useApp();
  const qc = useQueryClient();

  const canManageRolesAndPerms =
    isExecutiveUser(actor) ||
    hasAnyPermission(actor, [
      PERMISSIONS.WEBSITE_ADMIN_MANAGE,
      PERMISSIONS.ROLES_MANAGE,
      PERMISSIONS.PLATFORM_MANAGE,
    ]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['central-member-profile', memberId],
    queryFn: () => apiFetch<FullMemberProfileResponse>(`/members/admin/profile/${memberId}`),
    enabled: Boolean(memberId),
  });

  const isSuperAdminActor = Boolean(actor?.roles?.includes(RoleCode.SUPER_ADMIN));

  const [editMode, setEditMode] = useState(searchParams.get('edit') === '1');
  const [photoCropOpen, setPhotoCropOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [removeAccountOpen, setRemoveAccountOpen] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    fatherName: '',
    mobileNumber: '',
    gender: '',
    dateOfBirth: '',
    addressLine1: '',
    city: '',
    state: 'Gujarat',
    occupation: '',
    education: '',
    verificationStatus: 'VERIFIED',
    accountActive: true,
    designation: '',
    assignedCityId: '',
    departmentCode: 'ALL',
    roleCode: 'MEMBER',
    tier: 'CITY_TEAM_MANAGER',
    reportingToUserId: '',
    appointedAt: '',
    responsibilities: '',
    biography: '',
    reason: '',
  });
  const [editMatrix, setEditMatrix] = useState<PagePermissionMatrix>({});

  useEffect(() => {
    if (!data) return;
    setForm({
      fullName: data.personal.fullName || '',
      fatherName: data.personal.fatherName || '',
      mobileNumber: data.personal.mobileNumber || '',
      gender: data.personal.gender || '',
      dateOfBirth: data.personal.dateOfBirth ? data.personal.dateOfBirth.slice(0, 10) : '',
      addressLine1: data.personal.addressLine1 || '',
      city: data.personal.city || '',
      state: data.personal.state || 'Gujarat',
      occupation: data.personal.occupation || '',
      education: data.personal.education || '',
      verificationStatus: data.personal.verificationStatus || 'VERIFIED',
      accountActive: data.personal.accountActive,
      designation: data.administrative.designation || '',
      assignedCityId: data.administrative.assignedCityId || '',
      departmentCode:
        data.administrative.departmentCode === 'GENERAL'
          ? 'ALL'
          : data.administrative.departmentCode || 'ALL',
      roleCode: data.administrative.roleCode || 'MEMBER',
      tier: data.administrative.tier || 'CITY_TEAM_MANAGER',
      reportingToUserId: data.administrative.reportingToUserId || '',
      appointedAt: data.administrative.appointedAt
        ? data.administrative.appointedAt.slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      responsibilities: data.administrative.responsibilities || '',
      biography: data.administrative.biography || '',
      reason: '',
    });
    setEditMatrix(data.permissions.pagePermissions || {});
  }, [data]);

  const groupedModules = useMemo(() => {
    return MODULE_GROUP_ORDER.map((group) => ({
      group,
      pages: ADMIN_PERMISSION_MODULES.filter((p) => p.moduleGroup === group),
    }));
  }, []);

  function applyDepartmentPreset(
    preset: 'JOBS' | 'EVENTS' | 'MATRIMONIAL' | 'CONVENTIONS' | 'CITY_ADMIN' | 'CLEAR',
  ) {
    if (preset === 'CLEAR') {
      setEditMatrix(
        buildPagePermissionMatrix({
          departmentCode: 'ALL',
          permissionCodes: [],
        }),
      );
      setForm((prev) => ({ ...prev, roleCode: RoleCode.MEMBER }));
      return;
    }

    const presetConfigs: Record<
      Exclude<typeof preset, 'CLEAR'>,
      { dept: string; role: RoleCode; tier: string; codes: string[] }
    > = {
      JOBS: {
        dept: 'JOBS',
        role: RoleCode.CITY_DEPARTMENT_MANAGER,
        tier: 'CITY_TEAM_MANAGER',
        codes: [
          PERMISSIONS.CITIES_READ,
          PERMISSIONS.JOBS_MANAGE,
          PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
          PERMISSIONS.EMPLOYERS_MANAGE,
          PERMISSIONS.REPORTS_READ,
        ],
      },
      EVENTS: {
        dept: 'EVENTS',
        role: RoleCode.CITY_DEPARTMENT_MANAGER,
        tier: 'CITY_TEAM_MANAGER',
        codes: [
          PERMISSIONS.CITIES_READ,
          PERMISSIONS.EVENTS_MANAGE,
          PERMISSIONS.CONVENTIONS_MANAGE,
          PERMISSIONS.REPORTS_READ,
        ],
      },
      MATRIMONIAL: {
        dept: 'MATRIMONIAL',
        role: RoleCode.CITY_DEPARTMENT_MANAGER,
        tier: 'CITY_TEAM_MANAGER',
        codes: [
          PERMISSIONS.CITIES_READ,
          PERMISSIONS.MATRIMONIAL_READ,
          PERMISSIONS.MATRIMONIAL_MODERATE,
          PERMISSIONS.MATRIMONIAL_REPORTS_MANAGE,
          PERMISSIONS.REPORTS_READ,
        ],
      },
      CONVENTIONS: {
        dept: 'CONVENTIONS',
        role: RoleCode.CITY_DEPARTMENT_MANAGER,
        tier: 'CITY_TEAM_MANAGER',
        codes: [
          PERMISSIONS.CITIES_READ,
          PERMISSIONS.CONVENTIONS_MANAGE,
          PERMISSIONS.EVENTS_MANAGE,
          PERMISSIONS.REPORTS_READ,
        ],
      },
      CITY_ADMIN: {
        dept: 'ALL',
        role: RoleCode.CITY_ADMIN,
        tier: 'CITY_ADMIN',
        codes: [
          PERMISSIONS.CITIES_READ,
          PERMISSIONS.MEMBERS_READ,
          PERMISSIONS.MEMBERS_WRITE,
          PERMISSIONS.MEMBERS_VERIFY,
          PERMISSIONS.MATRIMONIAL_READ,
          PERMISSIONS.MATRIMONIAL_MODERATE,
          PERMISSIONS.JOBS_MANAGE,
          PERMISSIONS.JOBS_APPLICATIONS_MANAGE,
          PERMISSIONS.EMPLOYERS_MANAGE,
          PERMISSIONS.EVENTS_MANAGE,
          PERMISSIONS.CONVENTIONS_MANAGE,
          PERMISSIONS.SCHOLARSHIPS_MANAGE,
          PERMISSIONS.WELFARE_READ,
          PERMISSIONS.WELFARE_REVIEW,
          PERMISSIONS.ANNOUNCEMENTS_MANAGE,
          PERMISSIONS.REPORTS_READ,
        ],
      },
    };

    const cfg = presetConfigs[preset];
    setForm((prev) => ({
      ...prev,
      departmentCode: cfg.dept,
      roleCode: cfg.role,
      tier: cfg.tier,
    }));
    setEditMatrix(
      buildPagePermissionMatrix({
        departmentCode: cfg.dept,
        permissionCodes: cfg.codes,
      }),
    );
  }

  function toggleActionPermission(pageKey: string, action: PagePermissionAction) {
    setEditMatrix((prev) => {
      const currentRow = prev[pageKey] || {};
      const current = currentRow[action] || 'NOT_ASSIGNED';
      const next: PagePermissionStatus = current === 'ALLOWED' ? 'RESTRICTED' : 'ALLOWED';
      return {
        ...prev,
        [pageKey]: {
          ...currentRow,
          [action]: next,
        },
      };
    });
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        fullName: form.fullName,
        fatherName: form.fatherName,
        mobileNumber: form.mobileNumber,
        gender: form.gender || null,
        dateOfBirth: form.dateOfBirth || null,
        addressLine1: form.addressLine1,
        city: form.city,
        state: form.state,
        occupation: form.occupation,
        education: form.education,
        verificationStatus: form.verificationStatus,
      };
      if (canManageRolesAndPerms) {
        Object.assign(payload, {
          accountActive: form.accountActive,
          designation: form.designation,
          assignedCityId:
            form.tier === 'MAIN_WEBSITE_ADMIN' ? null : form.assignedCityId || null,
          departmentCode: form.departmentCode,
          roleCode: form.roleCode,
          tier: form.tier,
          reportingToUserId: form.reportingToUserId || null,
          appointedAt: form.appointedAt || null,
          responsibilities: form.responsibilities,
          biography: form.biography,
          pagePermissionsJson: editMatrix,
          reason: form.reason || 'Updated via Centralized Member Profile',
        });
      }
      return apiFetch<FullMemberProfileResponse>(`/members/admin/profile/${memberId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      toast('Member profile & access permissions updated.', 'success');
      setConfirmSaveOpen(false);
      setEditMode(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['central-member-profile', memberId] }),
        qc.invalidateQueries({ queryKey: ['central-admin-members'] }),
        qc.invalidateQueries({ queryKey: ['website-administration'] }),
      ]);
      if (data?.personal.userId === actor?.id) {
        await refreshUser();
      }
    },
    onError: (err) => {
      setConfirmSaveOpen(false);
      toast(err instanceof ApiError ? err.message : 'Failed to save changes', 'error');
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-64" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState title="Unable to load full member profile" onRetry={() => refetch()} />;
  }

  const { personal, administrative, activity, permissions, options } = data;
  const displayMatrix = editMode ? editMatrix : permissions.pagePermissions;

  // Show relevant activity cards dynamically based on department or global access
  const isGlobalOrAll =
    permissions.isSuperAdmin ||
    administrative.departmentCode === 'ALL' ||
    administrative.departmentCode === 'GENERAL';
  const activityCards = [
    {
      label: 'Jobs Managed',
      value: activity.jobsManaged,
      show: isGlobalOrAll || administrative.departmentCode === 'JOBS',
    },
    {
      label: 'Job Applications Reviewed',
      value: activity.jobApplicationsReviewed,
      show: isGlobalOrAll || administrative.departmentCode === 'JOBS',
    },
    {
      label: 'Events Managed',
      value: activity.eventsManaged,
      show:
        isGlobalOrAll ||
        administrative.departmentCode === 'EVENTS' ||
        administrative.departmentCode === 'CONVENTIONS',
    },
    {
      label: 'Matrimonial Moderated',
      value: activity.matrimonialModerated,
      show: isGlobalOrAll || administrative.departmentCode === 'MATRIMONIAL',
    },
    {
      label: 'Member Verifications',
      value: activity.memberVerifications,
      show:
        isGlobalOrAll ||
        administrative.departmentCode === 'MEMBERS' ||
        administrative.departmentCode === 'SUPPORT',
    },
    {
      label: 'Announcements Published',
      value: activity.announcementsPublished,
      show: true,
    },
    {
      label: 'Support / Requests Handled',
      value: activity.supportRequestsHandled,
      show: true,
    },
  ].filter((c) => c.show);

  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Admin Portal', href: '/admin' },
          { label: 'Members & Team Management', href: '/admin/members' },
          { label: personal.fullName },
        ]}
      />

      {/* Profile Header Strip */}
      <Card className="p-6 bg-[#101D35] text-white border-2 border-[#D6A84B]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="relative shrink-0">
              {personal.photoUrl ? (
                <img
                  src={personal.photoUrl}
                  alt={personal.fullName}
                  className="h-20 w-20 rounded-2xl object-cover border-2 border-[#D6A84B] bg-white"
                />
              ) : (
                <div
                  className="h-20 w-20 rounded-2xl bg-[#172744] border-2 border-[#D6A84B] flex items-center justify-center overflow-hidden"
                  aria-label={`${personal.fullName} default avatar`}
                >
                  <svg viewBox="0 0 64 64" className="h-14 w-14 text-[#D6A84B]" fill="none">
                    <circle cx="32" cy="23" r="11" fill="currentColor" opacity="0.92" />
                    <path
                      d="M14 54c1.5-10 9-16 18-16s16.5 6 18 16"
                      fill="currentColor"
                      opacity="0.86"
                    />
                  </svg>
                </div>
              )}
              <button
                type="button"
                onClick={() => setPhotoCropOpen(true)}
                title="Upload & Crop Photograph"
                className="absolute -bottom-1.5 -right-1.5 h-8 w-8 rounded-full bg-[#D6A84B] hover:bg-[#c59a3a] text-[#101D35] flex items-center justify-center shadow cursor-pointer"
              >
                <Camera className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="gold">{personal.memberNumber}</Badge>
                <Badge tone={personal.accountActive ? 'green' : 'red'}>
                  {personal.accountActive ? 'Account Active' : 'Account Inactive'}
                </Badge>
                <Badge tone="navy">{administrative.roleCode}</Badge>
              </div>
              <h1 className="text-2xl font-bold text-white">{personal.fullName}</h1>
              <p className="text-sm font-semibold text-[#D6A84B]">{administrative.designation}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#D6A84B]" />
                  {administrative.assignedCityName || personal.city || 'Platform-Wide'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3.5 w-3.5 text-[#D6A84B]" />
                  Department: {administrative.departmentCode}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5 text-[#D6A84B]" />
                  {personal.email}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <Link href="/admin/members">
              <Button variant="outline" size="sm" className="bg-white/10 text-white border-white/25 hover:bg-white/20">
                <ArrowLeft className="h-4 w-4" />
                Back to Directory
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={() => setPhotoCropOpen(true)} className="bg-white/10 text-white border-white/25 hover:bg-white/20">
              <Camera className="h-4 w-4" />
              Change Photo
            </Button>
            <Button
              variant="gold"
              size="sm"
              onClick={() => setEditMode((v) => !v)}
            >
              <Edit3 className="h-4 w-4" />
              {editMode ? 'Cancel Editing' : 'Edit Member & Permissions'}
            </Button>
            {isSuperAdminActor && actor?.id !== personal.userId && (
              <Button
                variant={personal.accountActive ? 'danger' : 'primary'}
                size="sm"
                onClick={() => setRemoveAccountOpen(true)}
              >
                <UserX className="h-4 w-4" />
                {personal.accountActive ? 'Remove Member Account' : 'Manage Suspended Account'}
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* SECTION A & B: PERSONAL + ADMINISTRATIVE INFORMATION (View or Edit Form) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* A. Personal Information */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-lg font-bold text-[#101D35]">A. Personal Information</h2>
            <Badge
              tone={
                personal.verificationStatus === 'VERIFIED'
                  ? 'green'
                  : personal.verificationStatus === 'REJECTED' ||
                      personal.verificationStatus === 'SUSPENDED'
                    ? 'red'
                    : 'gold'
              }
            >
              {personal.verificationStatus}
            </Badge>
          </div>

          {!editMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div><span className="text-xs text-[#475569] block">Full Name</span><strong>{personal.fullName}</strong></div>
              <div><span className="text-xs text-[#475569] block">Father&apos;s / Middle Name</span><strong>{personal.fatherName || '—'}</strong></div>
              <div><span className="text-xs text-[#475569] block">Member ID</span><strong>{personal.memberNumber}</strong></div>
              <div><span className="text-xs text-[#475569] block">Date of Birth</span><strong>{formatDate(personal.dateOfBirth)}</strong></div>
              <div><span className="text-xs text-[#475569] block">Gender</span><strong>{personal.gender || '—'}</strong></div>
              <div>
                <span className="text-xs text-[#475569] block">Mobile Number</span>
                <strong className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5 text-[#237A5B]" />
                  {personal.mobileNumber || '—'}
                </strong>
              </div>
              <div className="sm:col-span-2"><span className="text-xs text-[#475569] block">Email Address</span><strong>{personal.email}</strong></div>
              <div className="sm:col-span-2"><span className="text-xs text-[#475569] block">Full Address</span><strong>{personal.address || '—'}</strong></div>
              <div><span className="text-xs text-[#475569] block">City</span><strong>{personal.city || '—'}</strong></div>
              <div><span className="text-xs text-[#475569] block">State</span><strong>{personal.state || '—'}</strong></div>
              <div><span className="text-xs text-[#475569] block">Occupation</span><strong>{personal.occupation || '—'}</strong></div>
              <div><span className="text-xs text-[#475569] block">Education</span><strong>{personal.education || '—'}</strong></div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Father&apos;s / Middle Name</label>
                <Input value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Mobile Number</label>
                <Input value={form.mobileNumber} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Date of Birth</label>
                <Input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Gender</label>
                <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                  <option value="">Not specified</option>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                </Select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Verification Status</label>
                <Select value={form.verificationStatus} onChange={(e) => setForm({ ...form, verificationStatus: e.target.value })}>
                  <option value="PENDING">PENDING</option>
                  <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                  <option value="VERIFIED">VERIFIED</option>
                  <option value="REJECTED">REJECTED</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Street / Area Address</label>
                <Input value={form.addressLine1} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} />
              </div>
              <div>
                <label className="block font-semibold mb-1">City</label>
                <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div>
                <label className="block font-semibold mb-1">State</label>
                <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Profession / Occupation</label>
                <Input value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} />
              </div>
              <div>
                <label className="block font-semibold mb-1">Education</label>
                <Input value={form.education} onChange={(e) => setForm({ ...form, education: e.target.value })} />
              </div>
            </div>
          )}
        </Card>

        {/* B. Administrative Information */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-lg font-bold text-[#101D35]">B. Administrative Information</h2>
            <Badge tone={administrative.accountActive ? 'green' : 'red'}>
              {administrative.accountActive ? 'Enabled' : 'Disabled'}
            </Badge>
          </div>

          {!editMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div><span className="text-xs text-[#475569] block">Designation</span><strong>{administrative.designation}</strong></div>
              <div><span className="text-xs text-[#475569] block">Assigned City</span><strong>{administrative.assignedCityName || '—'}</strong></div>
              <div><span className="text-xs text-[#475569] block">Department</span><strong>{administrative.departmentCode}</strong></div>
              <div><span className="text-xs text-[#475569] block">Administrative Role</span><strong>{administrative.roleCode}</strong></div>
              <div><span className="text-xs text-[#475569] block">Reporting Administrator</span><strong>{administrative.reportingAdmin?.fullName || 'Super Admin / Central Desk'}</strong></div>
              <div><span className="text-xs text-[#475569] block">Appointment Date</span><strong>{formatDate(administrative.appointedAt)}</strong></div>
              <div><span className="text-xs text-[#475569] block">Joining Date</span><strong>{formatDate(administrative.joinedAt)}</strong></div>
              <div><span className="text-xs text-[#475569] block">Account Status</span><strong>{administrative.accountActive ? 'Active' : 'Inactive / Disabled'}</strong></div>
              <div className="sm:col-span-2">
                <span className="text-xs text-[#475569] block">Assigned Responsibilities</span>
                <p className="text-xs text-[#202938] mt-0.5 leading-relaxed">
                  {administrative.responsibilities || 'No administrative responsibilities assigned yet.'}
                </p>
              </div>
              <div className="sm:col-span-2">
                <span className="text-xs text-[#475569] block">Short Biography</span>
                <p className="text-xs text-[#202938] mt-0.5 leading-relaxed">
                  {administrative.biography || '—'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {!canManageRolesAndPerms && (
                <div className="sm:col-span-2 rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-amber-900">
                  Role, city, account status, and permission edits require Super Admin or Main Website Admin privileges.
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Designation</label>
                <Input
                  disabled={!canManageRolesAndPerms}
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Administrative Role</label>
                <Select
                  disabled={!canManageRolesAndPerms}
                  value={form.roleCode}
                  onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Tier Classification</label>
                <Select
                  disabled={!canManageRolesAndPerms}
                  value={form.tier}
                  onChange={(e) => setForm({ ...form, tier: e.target.value })}
                >
                  {TIER_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Assigned City</label>
                <Select
                  disabled={!canManageRolesAndPerms || form.tier === 'MAIN_WEBSITE_ADMIN'}
                  value={form.tier === 'MAIN_WEBSITE_ADMIN' ? '' : form.assignedCityId}
                  onChange={(e) => setForm({ ...form, assignedCityId: e.target.value })}
                >
                  <option value="">
                    {form.tier === 'MAIN_WEBSITE_ADMIN' ? 'All Cities (Platform-Wide)' : 'Select city...'}
                  </option>
                  {options.cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Department Scope</label>
                <Select
                  disabled={!canManageRolesAndPerms}
                  value={form.departmentCode}
                  onChange={(e) => setForm({ ...form, departmentCode: e.target.value })}
                >
                  {DEPARTMENT_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Reporting Administrator</label>
                <Select
                  disabled={!canManageRolesAndPerms}
                  value={form.reportingToUserId}
                  onChange={(e) => setForm({ ...form, reportingToUserId: e.target.value })}
                >
                  <option value="">Super Admin / Central Desk</option>
                  {options.reportingCandidates
                    .filter((rc) => rc.id !== personal.userId)
                    .map((rc) => (
                      <option key={rc.id} value={rc.id}>
                        {rc.fullName} ({rc.email})
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Appointment Date</label>
                <Input
                  type="date"
                  disabled={!canManageRolesAndPerms}
                  value={form.appointedAt}
                  onChange={(e) => setForm({ ...form, appointedAt: e.target.value })}
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageRolesAndPerms}
                    checked={form.accountActive}
                    onChange={(e) => setForm({ ...form, accountActive: e.target.checked })}
                  />
                  <span>Account Active (Allow Login)</span>
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Assigned Responsibilities</label>
                <Textarea
                  rows={2}
                  disabled={!canManageRolesAndPerms}
                  value={form.responsibilities}
                  onChange={(e) => setForm({ ...form, responsibilities: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Short Biography</label>
                <Textarea
                  rows={2}
                  disabled={!canManageRolesAndPerms}
                  value={form.biography}
                  onChange={(e) => setForm({ ...form, biography: e.target.value })}
                />
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* SECTION C: MEMBER ACTIVITY */}
      <Card className="p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efeae0] pb-3">
          <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#237A5B]" />
            C. Member Administrative Activity
          </h2>
          <span className="text-xs text-[#475569]">
            Scoped to {administrative.departmentCode} department &amp; assigned city
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {activityCards.map((c) => (
            <div key={c.label} className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-3.5">
              <div className="text-[11px] font-semibold text-[#475569]">{c.label}</div>
              <div className="text-2xl font-bold text-[#101D35] mt-1">{c.value}</div>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[#475569]">
            Recent Administrative Activities
          </div>
          {activity.recentActivities.length === 0 ? (
            <p className="text-xs text-[#475569]">No recent administrative actions recorded yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {activity.recentActivities.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#efeae0] px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-[#101D35]">{log.action}</span>
                    <span className="text-[#475569] ml-2">({log.entityType})</span>
                  </div>
                  <span className="text-[#475569]">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* SECTION D: ROLE & ACCESS PERMISSIONS (BOTTOM OF EVERY FULL PROFILE) */}
      <Card id="role-access-permissions" className="p-6 space-y-5 border-2 border-[#D6AA48]/50">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#efeae0] pb-4">
          <div>
            <h2 className="text-xl font-bold text-[#101D35] flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#D6AA48]" />
              Role &amp; Access Permissions
            </h2>
            <p className="text-xs text-[#475569] mt-1">
              Exact module pages and actions permitted for {personal.fullName}. Controlled by Super Admin and enforced on backend endpoints.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <StatusBadge status="ALLOWED" />
            <StatusBadge status="RESTRICTED" />
            <StatusBadge status="NOT_ASSIGNED" />
          </div>
        </div>

        {editMode && canManageRolesAndPerms && (
          <div className="rounded-xl bg-[#F7F6F2] border border-[#e5dfd0] p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[#101D35]">
              Department Permission Presets (Click to apply quick template)
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => applyDepartmentPreset('CITY_ADMIN')}>
                City Admin Preset
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => applyDepartmentPreset('JOBS')}>
                Jobs Manager Preset
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => applyDepartmentPreset('EVENTS')}>
                Events Manager Preset
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => applyDepartmentPreset('MATRIMONIAL')}>
                Matrimonial Manager Preset
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => applyDepartmentPreset('CONVENTIONS')}>
                Conventions Manager Preset
              </Button>
              <Button type="button" size="sm" variant="danger" onClick={() => applyDepartmentPreset('CLEAR')}>
                Restrict All (Member Only)
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-6">
          {groupedModules.map(({ group, pages }) => (
            <div key={group} className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#101D35] uppercase tracking-wider border-l-4 border-[#D6AA48] pl-2.5">
                {group}
              </h3>

              <div className="overflow-x-auto rounded-xl border border-[#e5dfd0]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#101D35] text-white">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold min-w-[200px]">Module Page</th>
                      {PAGE_PERMISSION_ACTIONS.map((action) => (
                        <th key={action} className="px-2.5 py-2.5 font-semibold text-center capitalize">
                          {action}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efeae0] bg-white">
                    {pages.map((page) => {
                      const row = displayMatrix[page.key] || {};
                      return (
                        <tr key={page.key} className="hover:bg-[#FDFCF9]">
                          <td className="px-3.5 py-2.5">
                            <div className="font-semibold text-[#101D35]">{page.label}</div>
                            <div className="text-[10px] text-[#475569]">{page.route}</div>
                          </td>
                          {PAGE_PERMISSION_ACTIONS.map((action) => {
                            const hasAction = Boolean(page.actionPermissions[action]);
                            const status: PagePermissionStatus = hasAction
                              ? row[action] || 'NOT_ASSIGNED'
                              : 'NOT_ASSIGNED';

                            return (
                              <td key={action} className="px-2.5 py-2.5 text-center">
                                {!hasAction ? (
                                  <span className="text-[10px] text-slate-300">—</span>
                                ) : editMode && canManageRolesAndPerms ? (
                                  <label className="inline-flex items-center justify-center gap-1 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      disabled={form.roleCode === RoleCode.SUPER_ADMIN}
                                      checked={
                                        form.roleCode === RoleCode.SUPER_ADMIN ||
                                        status === 'ALLOWED'
                                      }
                                      onChange={() => toggleActionPermission(page.key, action)}
                                      className="h-4 w-4 accent-[#101D35]"
                                    />
                                  </label>
                                ) : (
                                  <StatusBadge status={status} />
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>

        {editMode && (
          <div className="rounded-xl bg-[#F7F6F2] border border-[#D6AA48]/60 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex-1 min-w-[240px]">
              <label className="block text-xs font-bold text-[#101D35] mb-1">
                Audit Reason / Note for Changes
              </label>
              <Input
                placeholder="e.g. Assigned Rajkot Jobs Manager permissions"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
              />
            </div>

            <div className="flex gap-2 shrink-0">
              <Button type="button" variant="outline" onClick={() => setEditMode(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="gold"
                onClick={() => {
                  if (canManageRolesAndPerms) {
                    setConfirmSaveOpen(true);
                  } else {
                    saveMutation.mutate();
                  }
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                Save Member &amp; Permissions
              </Button>
            </div>
          </div>
        )}

        {/* Security & Audit Log History for this Member */}
        <div className="pt-4 border-t border-[#efeae0] space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#101D35] flex items-center gap-1.5">
            <History className="h-4 w-4 text-[#D6AA48]" />
            Permission, Role &amp; Account Change Audit Logs
          </div>
          {permissions.permissionHistory.length === 0 ? (
            <p className="text-xs text-[#475569]">No permission or role changes logged yet.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {permissions.permissionHistory.map((h) => (
                <div
                  key={h.id}
                  className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <Badge tone="navy">{h.action}</Badge>
                    <span className="ml-2 text-[#475569]">
                      By {h.actor?.fullName || 'System'} ({h.actor?.email || 'system'})
                    </span>
                    {typeof h.metadata?.reason === 'string' && h.metadata.reason.trim() && (
                      <p className="mt-1 text-[11px] text-[#334155]">
                        Reason: {h.metadata.reason}
                      </p>
                    )}
                  </div>
                  <span className="text-[#475569]">
                    {new Date(h.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Confirmation Modal for Sensitive Role / Permission Changes */}
      {confirmSaveOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setConfirmSaveOpen(false)}
        >
          <Card
            className="w-full max-w-md p-6 space-y-4 bg-white border-2 border-[#D6AA48]"
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#101D35] text-[#D6AA48] flex items-center justify-center shrink-0">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#101D35]">
                  Confirm Member &amp; Permission Update
                </h3>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  You are updating administrative access for <strong>{personal.fullName}</strong> (Role:{' '}
                  <strong>{form.roleCode}</strong>, Department: <strong>{form.departmentCode}</strong>,
                  Status: <strong>{form.accountActive ? 'Active' : 'Disabled'}</strong>). These
                  permissions take effect immediately on the backend and are recorded in the Audit Log.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setConfirmSaveOpen(false)}>
                Review Changes
              </Button>
              <ButtonLoader
                type="button"
                variant="gold"
                loading={saveMutation.isPending}
                loadingText="Applying Permissions..."
                onClick={() => saveMutation.mutate()}
              >
                Confirm &amp; Apply
              </ButtonLoader>
            </div>
          </Card>
        </div>
      )}

      {/* Photo Upload & Cropper Modal */}
      <ProfilePhotoCropperModal
        open={photoCropOpen}
        memberId={personal.id}
        memberName={personal.fullName}
        onClose={() => setPhotoCropOpen(false)}
        onUploaded={() => {
          toast('Member photograph cropped and saved.', 'success');
          qc.invalidateQueries({ queryKey: ['central-member-profile', memberId] });
          qc.invalidateQueries({ queryKey: ['central-admin-members'] });
          qc.invalidateQueries({ queryKey: ['website-administration'] });
        }}
        onError={(msg) => toast(msg, 'error')}
      />

      {isSuperAdminActor && (
        <MemberRemovalModal
          targetUserId={removeAccountOpen ? personal.userId : null}
          onClose={() => setRemoveAccountOpen(false)}
          onCompleted={() => refetch()}
        />
      )}
    </div>
  );
}

export default function AdminFullMemberProfilePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <MemberProfileContent />
    </Suspense>
  );
}
