'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Crown,
  Eye,
  History,
  Lock,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { RoleCode } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Pagination,
  Select,
  Textarea,
} from '@/components/ui/primitives';
import { ButtonLoader, ErrorState, TableSkeleton } from '@/components/loading';
import { AdminAvatar } from '@/components/admin/AdminAvatar';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { MemberRemovalModal } from '@/components/admin/MemberRemovalModal';
import { ERROR_CATALOG } from '@/lib/error-catalog';

type SuperAdminItem = {
  userId: string;
  memberId: string | null;
  memberNumber: string | null;
  fullName: string;
  email: string;
  mobileNumber: string | null;
  city: string | null;
  photoUrl: string | null;
  assignedRole: string;
  allRoles: string[];
  previousRoles: string[];
  accountActive: boolean;
  emailVerified: boolean;
  verificationStatus: string | null;
  promotedAt: string;
  promotedBy: { id: string; fullName: string; email: string } | null;
  lastLoginAt: string | null;
  activeSessionsCount: number;
  isCurrentActor: boolean;
};

type SuperAdminsResponse = {
  summary: {
    totalSuperAdmins: number;
    activeSuperAdmins: number;
    suspendedSuperAdmins: number;
    eligibleVerifiedMembers: number;
    historyEventsCount: number;
  };
  actorCapability: {
    requiresPasswordConfirmation: boolean;
    canManage: boolean;
  };
  items: SuperAdminItem[];
};

type EligibleMemberItem = {
  userId: string;
  memberId: string | null;
  memberNumber: string | null;
  fullName: string;
  email: string;
  mobileNumber: string | null;
  city: string | null;
  occupation: string | null;
  photoUrl: string | null;
  accountActive: boolean;
  emailVerified: boolean;
  verificationStatus: string | null;
  verifiedAt: string | null;
  joinedAt: string;
  roles: string[];
  alreadySuperAdmin: boolean;
  eligible: boolean;
  ineligibleReason: string | null;
};

type SuperAdminHistoryItem = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  createdAt: string;
  targetMember: {
    userId: string | null;
    memberId: string | null;
    memberNumber: string | null;
    fullName: string;
    email: string | null;
  };
  previousRole: string;
  newRole: string;
  performedBy: {
    id: string | null;
    fullName: string;
    email: string | null;
  };
  reason: string;
  result: string;
  immutable: boolean;
};

type TabKey = 'super-admins' | 'promote' | 'history';

const ACTION_BADGE_MAP: Record<string, { label: string; tone: 'green' | 'gold' | 'red' | 'navy' }> = {
  SUPER_ADMIN_PROMOTED: { label: 'Promoted to Super Admin', tone: 'green' },
  SUPER_ADMIN_DEMOTED: { label: 'Super Admin Removed', tone: 'gold' },
  MEMBER_ACCOUNT_SUSPENDED: { label: 'Member Suspended', tone: 'red' },
  MEMBER_ACCOUNT_SOFT_DELETED: { label: 'Member Soft-Deleted', tone: 'red' },
  MEMBER_ACCOUNT_REACTIVATED: { label: 'Account Reactivated', tone: 'green' },
  RBAC_ROLE_ASSIGNED: { label: 'Role Assigned', tone: 'navy' },
  RBAC_ROLE_REVOKED: { label: 'Role Revoked', tone: 'gold' },
};

export default function SuperAdminManagementPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();

  const isSuperAdmin = Boolean(user?.roles?.includes(RoleCode.SUPER_ADMIN));

  const [tab, setTab] = useState<TabKey>('super-admins');

  // Search eligible members state
  const [memberSearch, setMemberSearch] = useState('');
  const [verificationFilter, setVerificationFilter] = useState<'VERIFIED' | 'ALL'>('VERIFIED');
  const [memberPage, setMemberPage] = useState(1);

  // History filters state
  const [historySearch, setHistorySearch] = useState('');
  const [historyAction, setHistoryAction] = useState('');
  const [historyTargetUserId, setHistoryTargetUserId] = useState('');
  const [historyDateFrom, setHistoryDateFrom] = useState('');
  const [historyDateTo, setHistoryDateTo] = useState('');
  const [historyPage, setHistoryPage] = useState(1);

  // Confirmation dialogs state
  const [promoteTarget, setPromoteTarget] = useState<EligibleMemberItem | null>(null);
  const [promoteReason, setPromoteReason] = useState('');
  const [promotePassword, setPromotePassword] = useState('');
  const [promoteConfirmText, setPromoteConfirmText] = useState('');

  const [demoteTarget, setDemoteTarget] = useState<SuperAdminItem | null>(null);
  const [demoteReason, setDemoteReason] = useState('');
  const [demotePassword, setDemotePassword] = useState('');
  const [demoteConfirmText, setDemoteConfirmText] = useState('');

  const [removeTargetUserId, setRemoveTargetUserId] = useState<string | null>(null);

  const {
    data: listRes,
    isLoading: loadingList,
    isError: listError,
    refetch: refetchList,
  } = useQuery<SuperAdminsResponse>({
    queryKey: ['super-admins'],
    queryFn: () => apiFetch<SuperAdminsResponse>('/admin/super-admins'),
    enabled: isSuperAdmin,
  });

  const {
    data: eligibleRes,
    isLoading: loadingEligible,
    isFetching: fetchingEligible,
  } = useQuery<{
    items: EligibleMemberItem[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }>({
    queryKey: ['super-admin-eligible', memberSearch, verificationFilter, memberPage],
    queryFn: () => {
      const qs = new URLSearchParams({
        verificationFilter,
        page: String(memberPage),
        limit: '12',
      });
      if (memberSearch.trim()) qs.set('search', memberSearch.trim());
      return apiFetch(`/admin/super-admins/eligible-members?${qs.toString()}`);
    },
    enabled: isSuperAdmin && tab === 'promote',
  });

  const {
    data: historyRes,
    isLoading: loadingHistory,
  } = useQuery<{
    items: SuperAdminHistoryItem[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }>({
    queryKey: [
      'super-admin-history',
      historySearch,
      historyAction,
      historyTargetUserId,
      historyDateFrom,
      historyDateTo,
      historyPage,
    ],
    queryFn: () => {
      const qs = new URLSearchParams({
        page: String(historyPage),
        limit: '20',
      });
      if (historySearch.trim()) qs.set('search', historySearch.trim());
      if (historyAction) qs.set('action', historyAction);
      if (historyTargetUserId) qs.set('targetUserId', historyTargetUserId);
      if (historyDateFrom) qs.set('dateFrom', historyDateFrom);
      if (historyDateTo) qs.set('dateTo', historyDateTo);
      return apiFetch(`/admin/super-admins/history?${qs.toString()}`);
    },
    enabled: isSuperAdmin && tab === 'history',
  });

  const requiresPassword = listRes?.actorCapability?.requiresPasswordConfirmation ?? true;
  const activeSuperAdminsCount = listRes?.summary?.activeSuperAdmins ?? 0;

  const promoteMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/super-admins/promote', {
        method: 'POST',
        body: JSON.stringify({
          userId: promoteTarget?.userId,
          reason: promoteReason.trim() || undefined,
          confirmPassword: promotePassword || undefined,
          confirmationText: promoteConfirmText || undefined,
        }),
      }),
    onSuccess: () => {
      toast(`${promoteTarget?.fullName} promoted to Super Admin cleanly.`, 'success');
      setPromoteTarget(null);
      setPromoteReason('');
      setPromotePassword('');
      setPromoteConfirmText('');
      qc.invalidateQueries({ queryKey: ['super-admins'] });
      qc.invalidateQueries({ queryKey: ['super-admin-eligible'] });
      qc.invalidateQueries({ queryKey: ['super-admin-history'] });
      qc.invalidateQueries({ queryKey: ['central-admin-members'] });
      setTab('super-admins');
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const demoteMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ restoredRoles?: string[] }>('/admin/super-admins/demote', {
        method: 'POST',
        body: JSON.stringify({
          userId: demoteTarget?.userId,
          reason: demoteReason.trim(),
          confirmPassword: demotePassword || undefined,
          confirmationText: demoteConfirmText || undefined,
        }),
      }),
    onSuccess: (res: { restoredRoles?: string[] }) => {
      toast(
        `Super Admin access removed. Member account restored to ${res?.restoredRoles?.join(', ') || 'MEMBER'}.`,
        'info',
      );
      setDemoteTarget(null);
      setDemoteReason('');
      setDemotePassword('');
      setDemoteConfirmText('');
      qc.invalidateQueries({ queryKey: ['super-admins'] });
      qc.invalidateQueries({ queryKey: ['super-admin-eligible'] });
      qc.invalidateQueries({ queryKey: ['super-admin-history'] });
      qc.invalidateQueries({ queryKey: ['central-admin-members'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const historyTargetLabel = useMemo(() => {
    if (!historyTargetUserId) return null;
    const found = listRes?.items.find((i) => i.userId === historyTargetUserId);
    return found ? `${found.fullName} (${found.memberNumber || found.email})` : historyTargetUserId;
  }, [historyTargetUserId, listRes?.items]);

  if (!isSuperAdmin) {
    return (
      <AdminErrorView
        descriptor={ERROR_CATALOG['admin-permission-denied']}
        customMessage="Super Admin Management is strictly restricted to active Super Administrators."
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Sub-header & Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            User &amp; Admin Management
          </span>
          <p className="text-sm text-[#475569]">
            Promote verified community members to Super Admin, revoke Super Admin privileges cleanly
            while preserving member accounts, manage account suspensions, and inspect immutable audit
            logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link href="/admin/members">
            <Button variant="outline" size="sm">
              All Members
            </Button>
          </Link>
          <Link href="/admin/roles">
            <Button variant="outline" size="sm">
              Member Roles &amp; Permissions
            </Button>
          </Link>
          <Button
            variant="gold"
            size="sm"
            onClick={() => setTab('promote')}
          >
            <UserPlus className="h-4 w-4" />
            Make Super Admin
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
            Active Super Admins
          </div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {listRes?.summary.activeSuperAdmins ?? '—'}
          </div>
        </Card>
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#237A5B]">
            Eligible Verified Members
          </div>
          <div className="text-2xl font-bold text-[#237A5B] mt-1">
            {listRes?.summary.eligibleVerifiedMembers ?? '—'}
          </div>
        </Card>
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#9A6B12]">
            Audit Events Tracked
          </div>
          <div className="text-2xl font-bold text-[#9A6B12] mt-1">
            {listRes?.summary.historyEventsCount ?? '—'}
          </div>
        </Card>
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
            Safeguard Policy
          </div>
          <div className="text-xs font-semibold text-[#101D35] mt-1.5 flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[#237A5B]" />
            Step-Up Auth &amp; Last Admin Lock
          </div>
        </Card>
      </div>

      {/* Primary Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#e5dfd0] pb-3">
        <button
          type="button"
          onClick={() => setTab('super-admins')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            tab === 'super-admins'
              ? 'bg-[#101D35] text-white'
              : 'bg-white border border-[#e5dfd0] text-[#101D35] hover:border-[#D6AA48]'
          }`}
        >
          <ShieldCheck className="h-4 w-4 text-[#D6AA48]" />
          Super Admin Directory ({listRes?.items.length ?? 0})
        </button>

        <button
          type="button"
          onClick={() => setTab('promote')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            tab === 'promote'
              ? 'bg-[#101D35] text-white'
              : 'bg-white border border-[#e5dfd0] text-[#101D35] hover:border-[#D6AA48]'
          }`}
        >
          <UserPlus className="h-4 w-4 text-[#D6AA48]" />
          Add / Promote Member
        </button>

        <button
          type="button"
          onClick={() => setTab('history')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
            tab === 'history'
              ? 'bg-[#101D35] text-white'
              : 'bg-white border border-[#e5dfd0] text-[#101D35] hover:border-[#D6AA48]'
          }`}
        >
          <History className="h-4 w-4 text-[#D6AA48]" />
          Super Admin Activity History
        </button>
      </div>

      {/* TAB 1: Active Super Admins Directory */}
      {tab === 'super-admins' && (
        <div className="space-y-4">
          {loadingList ? (
            <TableSkeleton rows={4} />
          ) : listError ? (
            <ErrorState
              title="Unable to load Super Admins"
              description="Failed to fetch current Super Admin accounts from the server."
              onRetry={() => {
                void refetchList();
              }}
            />
          ) : !listRes?.items.length ? (
            <EmptyState
              title="No Super Admins Found"
              description="Promote a verified member account to grant Super Admin access."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {listRes.items.map((sa) => {
                const isLastActive = sa.accountActive && activeSuperAdminsCount <= 1;
                const disableDemote = sa.isCurrentActor || isLastActive;
                const demoteTooltip = sa.isCurrentActor
                  ? 'You cannot remove your own Super Admin access.'
                  : isLastActive
                    ? 'Cannot remove the last active Super Admin.'
                    : 'Revoke Super Admin privileges and restore prior role';

                return (
                  <Card key={sa.userId} className="p-4 sm:p-5 border-[#e5dfd0]">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                      {/* Profile Details */}
                      <div className="flex items-start gap-3.5 min-w-0">
                        <AdminAvatar fullName={sa.fullName} photoUrl={sa.photoUrl} size="lg" />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-bold text-[#101D35] break-words">
                              {sa.fullName}
                            </h2>
                            <Badge tone="gold">{sa.assignedRole}</Badge>
                            <Badge tone={sa.accountActive ? 'green' : 'red'}>
                              {sa.accountActive ? 'ACTIVE' : 'SUSPENDED'}
                            </Badge>
                            {sa.isCurrentActor && <Badge tone="navy">Current Session</Badge>}
                          </div>

                          <div className="text-xs text-[#475569] flex flex-wrap gap-x-4 gap-y-1">
                            <span>{sa.email}</span>
                            {sa.memberNumber && (
                              <span className="font-semibold text-[#101D35]">
                                Member ID: {sa.memberNumber}
                              </span>
                            )}
                            {sa.mobileNumber && <span>{sa.mobileNumber}</span>}
                            {sa.city && <span>{sa.city}</span>}
                          </div>

                          <div className="text-[11px] text-[#475569] flex flex-wrap gap-x-4 gap-y-1 pt-0.5">
                            <span>
                              Date Promoted:{' '}
                              <strong className="text-[#101D35]">
                                {new Date(sa.promotedAt).toLocaleString()}
                              </strong>
                            </span>
                            {sa.promotedBy && (
                              <span>
                                Promoted By:{' '}
                                <strong className="text-[#101D35]">
                                  {sa.promotedBy.fullName}
                                </strong>
                              </span>
                            )}
                            <span>
                              Previous Role:{' '}
                              <strong className="text-[#101D35]">
                                {sa.previousRoles.length ? sa.previousRoles.join(', ') : 'MEMBER'}
                              </strong>
                            </span>
                            <span>
                              Active Sessions:{' '}
                              <strong className="text-[#101D35]">{sa.activeSessionsCount}</strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 shrink-0">
                        {sa.memberId && (
                          <Link href={`/admin/members/${sa.memberId}`}>
                            <Button variant="outline" size="sm" className="w-full sm:w-auto">
                              <Eye className="h-3.5 w-3.5" />
                              View Profile
                            </Button>
                          </Link>
                        )}

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setHistoryTargetUserId(sa.userId);
                            setHistoryPage(1);
                            setTab('history');
                          }}
                        >
                          <History className="h-3.5 w-3.5" />
                          View Permission History
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          disabled={disableDemote}
                          title={demoteTooltip}
                          onClick={() => {
                            setDemoteTarget(sa);
                            setDemoteReason('');
                            setDemotePassword('');
                            setDemoteConfirmText('');
                          }}
                          className="border-amber-300 text-amber-900 hover:bg-amber-50 disabled:opacity-50"
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Remove Super Admin Access
                        </Button>

                        <Button
                          variant="danger"
                          size="sm"
                          disabled={disableDemote}
                          title={demoteTooltip}
                          onClick={() => setRemoveTargetUserId(sa.userId)}
                          className="disabled:opacity-50"
                        >
                          <UserX className="h-3.5 w-3.5" />
                          Remove Member Account
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Search & Promote Registered Members */}
      {tab === 'promote' && (
        <div className="space-y-4">
          <Card className="p-4 space-y-3 border-[#e5dfd0]">
            <div className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  className="pl-9"
                  value={memberSearch}
                  onChange={(e) => {
                    setMemberSearch(e.target.value);
                    setMemberPage(1);
                  }}
                  placeholder="Search member by name, email, mobile number, or Member ID (e.g. BC-2026-...)..."
                  aria-label="Search registered members"
                />
              </div>

              <div className="w-full md:w-64">
                <Select
                  value={verificationFilter}
                  onChange={(e) => {
                    setVerificationFilter(e.target.value as 'VERIFIED' | 'ALL');
                    setMemberPage(1);
                  }}
                  aria-label="Filter by verification eligibility"
                >
                  <option value="VERIFIED">Eligible Verified Members Only</option>
                  <option value="ALL">All Registered Members</option>
                </Select>
              </div>
            </div>

            <div className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F1] px-3.5 py-2.5 text-xs text-[#101D35] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#237A5B] shrink-0" />
              <span>
                Security Policy: Only active accounts with verified email addresses and{' '}
                <strong>VERIFIED</strong> community membership are eligible for promotion to Super
                Admin.
              </span>
            </div>
          </Card>

          {loadingEligible ? (
            <TableSkeleton rows={5} />
          ) : !eligibleRes?.items.length ? (
            <EmptyState
              title="No Matching Members"
              description="Try searching with a different member name, email, mobile number, or Member ID."
            />
          ) : (
            <div className="space-y-3">
              {fetchingEligible && (
                <div className="text-xs text-[#475569]">Refreshing member results...</div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {eligibleRes.items.map((m) => (
                  <Card key={m.userId} className="p-4 border-[#e5dfd0] flex flex-col justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <AdminAvatar fullName={m.fullName} photoUrl={m.photoUrl} size="md" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-bold text-[#101D35] truncate">{m.fullName}</h3>
                          {m.alreadySuperAdmin && <Badge tone="gold">Already Super Admin</Badge>}
                          <Badge tone={m.verificationStatus === 'VERIFIED' ? 'green' : 'gold'}>
                            {m.verificationStatus || 'PENDING'}
                          </Badge>
                          <Badge tone={m.emailVerified ? 'green' : 'red'}>
                            {m.emailVerified ? 'Email Verified' : 'Email Unverified'}
                          </Badge>
                        </div>

                        <div className="text-xs text-[#475569] truncate">
                          {m.memberNumber || 'No Member ID'} • {m.email}
                        </div>
                        <div className="text-xs text-[#475569] flex flex-wrap gap-x-3 gap-y-0.5">
                          {m.mobileNumber && <span>{m.mobileNumber}</span>}
                          {m.city && <span>{m.city}</span>}
                          {m.occupation && <span>{m.occupation}</span>}
                        </div>

                        <div className="flex flex-wrap gap-1 pt-1">
                          {m.roles.map((r) => (
                            <Badge key={r} tone="navy">
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#e5dfd0] flex flex-wrap items-center justify-between gap-2">
                      {m.memberId ? (
                        <Link href={`/admin/members/${m.memberId}`}>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-3.5 w-3.5" />
                            View Profile
                          </Button>
                        </Link>
                      ) : (
                        <span />
                      )}

                      <div className="flex flex-wrap gap-2">
                        {m.eligible ? (
                          <Button
                            variant="gold"
                            size="sm"
                            onClick={() => {
                              setPromoteTarget(m);
                              setPromoteReason('');
                              setPromotePassword('');
                              setPromoteConfirmText('');
                            }}
                          >
                            <Crown className="h-3.5 w-3.5" />
                            Make Super Admin
                          </Button>
                        ) : (
                          <span className="text-[11px] font-medium text-[#9A6B12] px-2 py-1 rounded bg-amber-50 border border-amber-200">
                            {m.ineligibleReason}
                          </span>
                        )}

                        <Button
                          variant="outline"
                          size="sm"
                          disabled={m.userId === user?.id}
                          onClick={() => setRemoveTargetUserId(m.userId)}
                          className="border-red-200 text-[#991B1B] hover:bg-red-50"
                        >
                          <UserX className="h-3.5 w-3.5" />
                          Remove Account
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>

              {eligibleRes.meta.totalPages > 1 && (
                <Pagination
                  page={eligibleRes.meta.page}
                  totalPages={eligibleRes.meta.totalPages}
                  onPageChange={setMemberPage}
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Immutable Super Admin Activity History */}
      {tab === 'history' && (
        <div className="space-y-4">
          <Card className="p-4 space-y-3 border-[#e5dfd0]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#237A5B]">
                <Lock className="h-3.5 w-3.5" />
                Protected Audit Trail — Read-Only &amp; Tamper-Evident
              </div>
              {historyTargetLabel && (
                <div className="inline-flex items-center gap-2 rounded-full bg-[#101D35] text-white text-xs px-3 py-1">
                  <span>Filtered: {historyTargetLabel}</span>
                  <button
                    type="button"
                    onClick={() => setHistoryTargetUserId('')}
                    aria-label="Clear target administrator filter"
                    className="text-[#D6AA48] hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  className="pl-9"
                  value={historySearch}
                  onChange={(e) => {
                    setHistorySearch(e.target.value);
                    setHistoryPage(1);
                  }}
                  placeholder="Search actor, action, ID..."
                />
              </div>

              <Select
                value={historyAction}
                onChange={(e) => {
                  setHistoryAction(e.target.value);
                  setHistoryPage(1);
                }}
                aria-label="Filter by audit action"
              >
                <option value="">All Super Admin &amp; Role Actions</option>
                <option value="SUPER_ADMIN_PROMOTED">Promoted to Super Admin</option>
                <option value="SUPER_ADMIN_DEMOTED">Super Admin Access Removed</option>
                <option value="MEMBER_ACCOUNT_SUSPENDED">Member Account Suspended</option>
                <option value="MEMBER_ACCOUNT_SOFT_DELETED">Member Account Soft-Deleted</option>
                <option value="MEMBER_ACCOUNT_REACTIVATED">Member Account Reactivated</option>
                <option value="RBAC_ROLE_ASSIGNED">Role Assigned</option>
                <option value="RBAC_ROLE_REVOKED">Role Revoked</option>
              </Select>

              <Input
                type="date"
                value={historyDateFrom}
                onChange={(e) => {
                  setHistoryDateFrom(e.target.value);
                  setHistoryPage(1);
                }}
                aria-label="From date"
              />

              <Input
                type="date"
                value={historyDateTo}
                onChange={(e) => {
                  setHistoryDateTo(e.target.value);
                  setHistoryPage(1);
                }}
                aria-label="To date"
              />
            </div>
          </Card>

          {loadingHistory ? (
            <TableSkeleton rows={6} />
          ) : !historyRes?.items.length ? (
            <EmptyState
              title="No Super Admin History Found"
              description="Administrative promotions, role removals, and member account actions appear here."
            />
          ) : (
            <Card className="overflow-hidden border-[#e5dfd0]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#101D35] text-white">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Action Performed</th>
                      <th className="px-4 py-3 font-semibold">Target Member</th>
                      <th className="px-4 py-3 font-semibold">Previous Role</th>
                      <th className="px-4 py-3 font-semibold">New Role</th>
                      <th className="px-4 py-3 font-semibold">Performed By</th>
                      <th className="px-4 py-3 font-semibold">Date &amp; Time</th>
                      <th className="px-4 py-3 font-semibold">Reason</th>
                      <th className="px-4 py-3 font-semibold">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dfd0] bg-white">
                    {historyRes.items.map((row) => {
                      const badgeMeta = ACTION_BADGE_MAP[row.action] || {
                        label: row.action,
                        tone: 'navy' as const,
                      };
                      return (
                        <tr key={row.id} className="hover:bg-[#F7F6F1]/70">
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge tone={badgeMeta.tone}>{badgeMeta.label}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#101D35]">
                              {row.targetMember.fullName}
                            </div>
                            <div className="text-[11px] text-[#475569]">
                              {row.targetMember.memberNumber || row.targetMember.email || row.entityId}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-medium text-[#475569]">
                            {row.previousRole}
                          </td>
                          <td className="px-4 py-3 font-bold text-[#101D35]">{row.newRole}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#101D35]">
                              {row.performedBy.fullName}
                            </div>
                            <div className="text-[11px] text-[#475569]">
                              {row.performedBy.email}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-[#475569]">
                            {new Date(row.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 max-w-xs break-words text-[#475569]">
                            {row.reason}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge tone="green">{row.result}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {historyRes.meta.totalPages > 1 && (
                <div className="p-4 border-t border-[#e5dfd0]">
                  <Pagination
                    page={historyRes.meta.page}
                    totalPages={historyRes.meta.totalPages}
                    onPageChange={setHistoryPage}
                  />
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* PROMOTE TO SUPER ADMIN CONFIRMATION MODAL */}
      {promoteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="promote-super-admin-title"
        >
          <Card className="w-full max-w-lg bg-white border-[#e5dfd0] shadow-2xl overflow-hidden my-auto">
            <div className="bg-[#101D35] px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-white">
                <Crown className="h-5 w-5 text-[#D6AA48]" />
                <h2 id="promote-super-admin-title" className="text-base font-bold">
                  Confirm Promotion to Super Admin
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPromoteTarget(null)}
                aria-label="Close promote confirmation"
                className="text-slate-300 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-[#e5dfd0] bg-[#F7F6F1] p-3.5">
                <AdminAvatar fullName={promoteTarget.fullName} photoUrl={promoteTarget.photoUrl} size="md" />
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[#101D35] truncate">
                    {promoteTarget.fullName}
                  </div>
                  <div className="text-xs text-[#475569] truncate">
                    {promoteTarget.memberNumber || 'No Member ID'} • {promoteTarget.email}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    <Badge tone="green">Verified Member</Badge>
                    <Badge tone="navy">
                      Current Role: {promoteTarget.roles.join(', ') || 'MEMBER'}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-[#78350F] space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-amber-700" />
                  High-Privilege Role Assignment
                </div>
                <p>
                  This member will immediately receive full Super Admin access across all cities,
                  CMS modules, financial reports, member records, and Super Admin governance. Their
                  prior role (<strong>{promoteTarget.roles.join(', ') || 'MEMBER'}</strong>) will be
                  saved for clean rollback if removed later.
                </p>
              </div>

              <div>
                <label
                  htmlFor="promote-reason"
                  className="block text-xs font-bold text-[#101D35] mb-1"
                >
                  Appointment / Approval Note (Optional)
                </label>
                <Textarea
                  id="promote-reason"
                  rows={2}
                  value={promoteReason}
                  onChange={(e) => setPromoteReason(e.target.value)}
                  placeholder="e.g. Appointed Central Committee Super Administrator..."
                />
              </div>

              {requiresPassword ? (
                <div>
                  <label
                    htmlFor="promote-password"
                    className="block text-xs font-bold text-[#101D35] mb-1 flex items-center gap-1.5"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#D6AA48]" />
                    Enter Your Super Admin Password *
                  </label>
                  <Input
                    id="promote-password"
                    type="password"
                    value={promotePassword}
                    onChange={(e) => setPromotePassword(e.target.value)}
                    placeholder="Current Super Admin password"
                  />
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="promote-confirm-text"
                    className="block text-xs font-bold text-[#101D35] mb-1"
                  >
                    Type CONFIRM to Authorize Promotion *
                  </label>
                  <Input
                    id="promote-confirm-text"
                    value={promoteConfirmText}
                    onChange={(e) => setPromoteConfirmText(e.target.value)}
                    placeholder="CONFIRM"
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#e5dfd0] bg-[#F7F6F1] flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setPromoteTarget(null)}>
                Cancel
              </Button>
              <ButtonLoader
                type="button"
                variant="gold"
                size="sm"
                loading={promoteMutation.isPending}
                loadingText="Promoting..."
                disabled={
                  promoteMutation.isPending ||
                  (requiresPassword ? !promotePassword.trim() : !promoteConfirmText.trim())
                }
                onClick={() => promoteMutation.mutate()}
              >
                <CheckCircle2 className="h-4 w-4" />
                Confirm Make Super Admin
              </ButtonLoader>
            </div>
          </Card>
        </div>
      )}

      {/* REMOVE SUPER ADMIN ACCESS CONFIRMATION MODAL */}
      {demoteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="demote-super-admin-title"
        >
          <Card className="w-full max-w-lg bg-white border-[#e5dfd0] shadow-2xl overflow-hidden my-auto">
            <div className="bg-[#101D35] px-5 py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-white">
                <ShieldOff className="h-5 w-5 text-[#D6AA48]" />
                <h2 id="demote-super-admin-title" className="text-base font-bold">
                  Confirm Remove Super Admin Access
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDemoteTarget(null)}
                aria-label="Close remove Super Admin dialog"
                className="text-slate-300 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-[#e5dfd0] bg-[#F7F6F1] p-3.5">
                <AdminAvatar fullName={demoteTarget.fullName} photoUrl={demoteTarget.photoUrl} size="md" />
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[#101D35] truncate">
                    {demoteTarget.fullName}
                  </div>
                  <div className="text-xs text-[#475569] truncate">
                    {demoteTarget.memberNumber || 'No Member ID'} • {demoteTarget.email}
                  </div>
                  <div className="text-xs text-[#237A5B] font-semibold mt-1">
                    Restores to previous role:{' '}
                    {demoteTarget.previousRoles.length
                      ? demoteTarget.previousRoles.join(', ')
                      : 'MEMBER'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-[#78350F] space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4 text-amber-700" />
                  Privilege Revocation Without Deleting Member Account
                </div>
                <p>
                  This user will immediately lose all Super Admin privileges and return to their
                  previous valid role. Their community member profile, applications, and login
                  account will remain intact and active.
                </p>
              </div>

              <div>
                <label
                  htmlFor="demote-reason"
                  className="block text-xs font-bold text-[#101D35] mb-1"
                >
                  Reason for Removing Super Admin Access *
                </label>
                <Textarea
                  id="demote-reason"
                  rows={2}
                  value={demoteReason}
                  onChange={(e) => setDemoteReason(e.target.value)}
                  placeholder="Specify committee rotation, term completion, or governance reason..."
                />
              </div>

              {requiresPassword ? (
                <div>
                  <label
                    htmlFor="demote-password"
                    className="block text-xs font-bold text-[#101D35] mb-1 flex items-center gap-1.5"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#D6AA48]" />
                    Enter Your Super Admin Password *
                  </label>
                  <Input
                    id="demote-password"
                    type="password"
                    value={demotePassword}
                    onChange={(e) => setDemotePassword(e.target.value)}
                    placeholder="Current Super Admin password"
                  />
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="demote-confirm-text"
                    className="block text-xs font-bold text-[#101D35] mb-1"
                  >
                    Type CONFIRM to Authorize Revocation *
                  </label>
                  <Input
                    id="demote-confirm-text"
                    value={demoteConfirmText}
                    onChange={(e) => setDemoteConfirmText(e.target.value)}
                    placeholder="CONFIRM"
                  />
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#e5dfd0] bg-[#F7F6F1] flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setDemoteTarget(null)}>
                Cancel
              </Button>
              <ButtonLoader
                type="button"
                variant="danger"
                size="sm"
                loading={demoteMutation.isPending}
                loadingText="Revoking..."
                disabled={
                  demoteMutation.isPending ||
                  demoteReason.trim().length < 5 ||
                  (requiresPassword ? !demotePassword.trim() : !demoteConfirmText.trim())
                }
                onClick={() => demoteMutation.mutate()}
              >
                Confirm Remove Super Admin Access
              </ButtonLoader>
            </div>
          </Card>
        </div>
      )}

      {/* SHARED MEMBER ACCOUNT REMOVAL / SUSPENSION MODAL */}
      <MemberRemovalModal
        targetUserId={removeTargetUserId}
        requiresPasswordConfirmation={requiresPassword}
        onClose={() => setRemoveTargetUserId(null)}
      />
    </div>
  );
}
