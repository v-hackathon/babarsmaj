'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Edit3,
  History,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { AdminAvatar } from '@/components/admin/AdminAvatar';
import { WebsiteAdminProfileNav } from '@/components/admin/WebsiteAdminProfileNav';
import { ProfilePhotoCropperModal } from '@/components/shared/ProfilePhotoCropperModal';
import { ErrorState } from '@/components/loading';
import { Badge, Button, Card, Skeleton } from '@/components/ui/primitives';

export type WebsiteAdminDetailPayload = {
  id: string;
  userId: string;
  photoUrl: string | null;
  photoKey: string | null;
  fullName: string;
  designationEn: string;
  designationGu: string;
  designationHi: string;
  tier: string;
  roleCode: string;
  roles: string[];
  departmentCode: string;
  city: { id: string; code: string; name: string; state: string } | null;
  cityId: string | null;
  isActive: boolean;
  adminActive: boolean;
  userActive: boolean;
  appointedAt: string | null;
  joinedAt: string | null;
  deactivatedAt: string | null;
  responsibilityEn: string | null;
  biography: string | null;
  reportingTo: { id: string; fullName: string; email: string } | null;
  reportingToUserId: string | null;
  appointedBy: { id: string; fullName: string; email: string } | null;
  permissionsCount: number;
  personal: {
    fullName: string;
    memberId: string | null;
    memberNumber: string | null;
    email: string;
    mobileNumber: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    photoUrl: string | null;
    verificationStatus: string | null;
  };
  account: {
    username: string;
    loginEmail: string;
    emailVerified: boolean;
    createdAt: string;
    lastLoginAt: string | null;
    lastPasswordChangeAt: string | null;
    failedLoginAttempts: number;
    lockedUntil: string | null;
    twoFactorSupported: boolean;
    twoFactorEnabled: boolean;
  };
  options: {
    cities: Array<{ id: string; code: string; name: string; state: string }>;
    roles: Array<{ id: string; code: string; name: string; permissionCodes: string[] }>;
    reportingCandidates: Array<{ id: string; fullName: string; email: string }>;
  };
};

function fmtDate(iso?: string | null, includeTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return includeTime
    ? d.toLocaleString('en-IN')
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function ViewWebsiteAdminProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useApp();
  const qc = useQueryClient();
  const [photoCropOpen, setPhotoCropOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['website-admin-detail', id],
    queryFn: () => apiFetch<WebsiteAdminDetailPayload>(`/admin/website-admins/${id}`),
  });

  const { data: permPreview } = useQuery({
    queryKey: ['website-admin-permissions', id],
    queryFn: () =>
      apiFetch<{
        assignedPermissionCodes: string[];
        cityRestriction: string;
        departmentRestriction: string;
      }>(`/admin/website-admins/${id}/permissions`),
    enabled: Boolean(id),
  });

  const { data: historyPreview } = useQuery({
    queryKey: ['website-admin-history', id, 'ALL'],
    queryFn: () =>
      apiFetch<{
        timeline: Array<{
          id: string;
          action: string;
          description: string;
          createdAt: string;
        }>;
      }>(`/admin/website-admins/${id}/history?category=ALL`),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Unable to load administrator profile"
        onRetry={() => refetch()}
      />
    );
  }

  const base = `/admin/website-administration/${data.id}`;

  return (
    <div className="space-y-6">
      <WebsiteAdminProfileNav
        admin={data}
        sectionLabel="Overview"
        rightAction={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPhotoCropOpen(true)}
              className="bg-white/10 text-white border-white/25 hover:bg-white/20"
            >
              <Camera className="h-4 w-4" />
              Manage Photo
            </Button>
            <Link href={`${base}/edit`}>
              <Button variant="gold" size="sm">
                <Edit3 className="h-4 w-4" />
                Edit Profile
              </Button>
            </Link>
          </>
        }
      />

      {/* Personal & Administrative Information Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Personal Information */}
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <User className="h-4 w-4 text-[#D6AA48]" />
              Personal Information
            </h2>
            {data.personal.verificationStatus && (
              <Badge tone="green">{data.personal.verificationStatus}</Badge>
            )}
          </div>

          <div className="flex items-center gap-4 pb-2">
            <AdminAvatar fullName={data.personal.fullName} photoUrl={data.personal.photoUrl} size="xl" />
            <div className="space-y-1.5 min-w-0">
              <div className="text-sm font-bold text-[#101D35]">{data.personal.fullName}</div>
              <div className="text-xs text-[#475569]">
                Member ID:{' '}
                <strong className="text-[#101D35]">
                  {data.personal.memberNumber || 'Not linked'}
                </strong>
              </div>
              <Button size="sm" variant="outline" onClick={() => setPhotoCropOpen(true)}>
                <Camera className="h-3.5 w-3.5" />
                {data.personal.photoUrl ? 'Replace / Remove Photo' : 'Upload Photo'}
              </Button>
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-[#475569]">Full Name</dt>
              <dd className="font-semibold text-[#101D35]">{data.personal.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Member ID</dt>
              <dd className="font-semibold text-[#101D35]">{data.personal.memberNumber || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569] flex items-center gap-1">
                <Mail className="h-3 w-3" /> Email Address
              </dt>
              <dd className="font-semibold text-[#101D35] break-all">{data.personal.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569] flex items-center gap-1">
                <Phone className="h-3 w-3" /> Phone Number
              </dt>
              <dd className="font-semibold text-[#101D35]">{data.personal.mobileNumber || '—'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#475569] flex items-center gap-1">
                <MapPin className="h-3 w-3" /> Residential Address
              </dt>
              <dd className="font-semibold text-[#101D35]">{data.personal.address || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">City</dt>
              <dd className="font-semibold text-[#101D35]">{data.personal.city || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">State</dt>
              <dd className="font-semibold text-[#101D35]">{data.personal.state || '—'}</dd>
            </div>
          </dl>
        </Card>

        {/* Administrative Information */}
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#D6AA48]" />
              Administrative Information
            </h2>
            <Badge tone="gold">{data.permissionsCount} permission(s)</Badge>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-[#475569]">Administrative Designation</dt>
              <dd className="font-semibold text-[#237A5B]">{data.designationEn}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Assigned City</dt>
              <dd className="font-semibold text-[#101D35]">
                {data.city?.name || 'All Cities (Platform-Wide)'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Department</dt>
              <dd className="font-semibold text-[#101D35]">{data.departmentCode}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Reporting Administrator</dt>
              <dd className="font-semibold text-[#101D35]">
                {data.reportingTo
                  ? `${data.reportingTo.fullName}`
                  : data.appointedBy
                    ? `${data.appointedBy.fullName} (Appointing)`
                    : 'Main Website Administrator'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Joining Date</dt>
              <dd className="font-semibold text-[#101D35]">{fmtDate(data.joinedAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Appointment Date</dt>
              <dd className="font-semibold text-[#101D35]">{fmtDate(data.appointedAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Account Status</dt>
              <dd>
                <Badge tone={data.isActive ? 'green' : 'red'}>
                  {data.isActive ? 'Active' : 'Inactive / Deactivated'}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Role</dt>
              <dd>
                <Badge tone="navy">{data.roleCode}</Badge>
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#475569]">Responsibilities</dt>
              <dd className="text-xs sm:text-sm text-[#334155] leading-relaxed mt-0.5">
                {data.responsibilityEn || 'Manages assigned administrative and community operations.'}
              </dd>
            </div>
            {data.biography && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-[#475569]">Biography</dt>
                <dd className="text-xs sm:text-sm text-[#334155] leading-relaxed mt-0.5">
                  {data.biography}
                </dd>
              </div>
            )}
          </dl>
        </Card>
      </div>

      {/* Account Information Card */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#D6AA48]" />
            Account Information
          </h2>
          <Link href={`${base}/security`}>
            <Button variant="outline" size="sm">
              Open Security Settings
            </Button>
          </Link>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <dt className="text-xs text-[#475569]">Username</dt>
            <dd className="font-semibold text-[#101D35]">{data.account.username}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#475569]">Login Email</dt>
            <dd className="font-semibold text-[#101D35] break-all">{data.account.loginEmail}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#475569]">Account Creation Date</dt>
            <dd className="font-semibold text-[#101D35]">{fmtDate(data.account.createdAt)}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#475569]">Last Login</dt>
            <dd className="font-semibold text-[#101D35]">
              {fmtDate(data.account.lastLoginAt, true)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#475569]">Last Password Change Date</dt>
            <dd className="font-semibold text-[#101D35]">
              {fmtDate(data.account.lastPasswordChangeAt, true)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#475569]">Two-Factor Authentication Status</dt>
            <dd>
              <Badge tone="slate">
                {data.account.twoFactorEnabled ? 'Enabled' : 'Not Implemented / Disabled'}
              </Badge>
            </dd>
          </div>
        </dl>
      </Card>

      {/* Assigned Permissions & Activity History Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#D6AA48]" />
              Assigned Permissions ({permPreview?.assignedPermissionCodes?.length ?? data.permissionsCount})
            </h2>
            <Link href={`${base}/permissions`}>
              <Button variant="outline" size="sm">
                Manage Matrix
              </Button>
            </Link>
          </div>
          {permPreview && (
            <div className="text-xs text-[#475569] flex flex-wrap gap-2">
              <Badge tone="navy">{permPreview.cityRestriction}</Badge>
              <Badge tone="green">{permPreview.departmentRestriction}</Badge>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {(permPreview?.assignedPermissionCodes || []).slice(0, 14).map((code) => (
              <span
                key={code}
                className="inline-flex rounded-md border border-[#e7e1d3] bg-[#FDFCF9] px-2 py-0.5 text-[11px] font-mono text-[#101D35]"
              >
                {code}
              </span>
            ))}
            {(permPreview?.assignedPermissionCodes?.length || 0) > 14 && (
              <Link
                href={`${base}/permissions`}
                className="text-xs font-semibold text-[#237A5B] hover:underline self-center pl-1"
              >
                +{(permPreview?.assignedPermissionCodes?.length || 0) - 14} more
              </Link>
            )}
          </div>
        </Card>

        <Card className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <History className="h-4 w-4 text-[#D6AA48]" />
              Recent Activity History
            </h2>
            <Link href={`${base}/history`}>
              <Button variant="outline" size="sm">
                Full Timeline
              </Button>
            </Link>
          </div>
          {!historyPreview?.timeline?.length ? (
            <p className="text-xs text-[#475569]">No recent administrative activity logged.</p>
          ) : (
            <div className="space-y-2">
              {historyPreview.timeline.slice(0, 4).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-[#efeae0] bg-[#FDFCF9] px-3 py-2 text-xs flex items-center justify-between gap-2"
                >
                  <span className="truncate text-[#101D35] font-medium">
                    <strong className="text-[#237A5B]">{ev.action}</strong> — {ev.description}
                  </span>
                  <span className="text-[11px] text-[#475569] shrink-0">
                    {fmtDate(ev.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Bottom Dedicated Section Shortcuts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Link href={`${base}/permissions`}>
          <Card className="p-4 hover:border-[#D6AA48] transition-colors h-full">
            <KeyRound className="h-5 w-5 text-[#D6AA48] mb-2" />
            <div className="text-sm font-bold text-[#101D35]">Permissions</div>
            <div className="text-xs text-[#475569] mt-0.5">
              View &amp; configure module access controls
            </div>
          </Card>
        </Link>
        <Link href={`${base}/history`}>
          <Card className="p-4 hover:border-[#D6AA48] transition-colors h-full">
            <History className="h-5 w-5 text-[#D6AA48] mb-2" />
            <div className="text-sm font-bold text-[#101D35]">History</div>
            <div className="text-xs text-[#475569] mt-0.5">
              Appointment, city transfer &amp; audit timeline
            </div>
          </Card>
        </Link>
        <Link href={`${base}/security`}>
          <Card className="p-4 hover:border-[#D6AA48] transition-colors h-full">
            <Lock className="h-5 w-5 text-[#D6AA48] mb-2" />
            <div className="text-sm font-bold text-[#101D35]">Security</div>
            <div className="text-xs text-[#475569] mt-0.5">
              Password reset, sessions &amp; account status
            </div>
          </Card>
        </Link>
        <Link href={`${base}/edit`}>
          <Card className="p-4 hover:border-[#D6AA48] transition-colors h-full">
            <Edit3 className="h-5 w-5 text-[#D6AA48] mb-2" />
            <div className="text-sm font-bold text-[#101D35]">Edit Profile</div>
            <div className="text-xs text-[#475569] mt-0.5">
              Update photo, contact info, city &amp; bio
            </div>
          </Card>
        </Link>
      </div>

      <ProfilePhotoCropperModal
        open={photoCropOpen}
        memberId={data.id}
        memberName={data.fullName}
        uploadPath={`/admin/website-admins/${data.id}/photo`}
        removePath={`/admin/website-admins/${data.id}/photo`}
        currentPhotoUrl={data.photoUrl}
        onClose={() => setPhotoCropOpen(false)}
        onUploaded={() => {
          toast('Administrator photograph updated.', 'success');
          qc.invalidateQueries({ queryKey: ['website-admin-detail', id] });
          qc.invalidateQueries({ queryKey: ['admin-website-admins'] });
          qc.invalidateQueries({ queryKey: ['website-administration'] });
        }}
        onRemoved={() => {
          toast('Administrator photograph removed.', 'success');
          qc.invalidateQueries({ queryKey: ['website-admin-detail', id] });
          qc.invalidateQueries({ queryKey: ['admin-website-admins'] });
          qc.invalidateQueries({ queryKey: ['website-administration'] });
        }}
        onError={(msg) => toast(msg, 'error')}
      />
    </div>
  );
}
