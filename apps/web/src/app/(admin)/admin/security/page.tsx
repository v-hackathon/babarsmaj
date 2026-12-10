'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { Badge, Button, Card, Input, Skeleton } from '@/components/ui/primitives';

type GlobalSecurityPayload = {
  summary: {
    totalAdmins: number;
    activeAdmins: number;
    lockedAccounts: number;
    unverifiedEmails: number;
    totalActiveSessions: number;
  };
  administrators: Array<{
    id: string;
    userId: string;
    fullName: string;
    designationEn: string;
    roleCode: string;
    tier: string;
    cityName: string;
    isActive: boolean;
    userActive: boolean;
    email: string;
    emailVerified: boolean;
    failedLoginAttempts: number;
    lockedUntil: string | null;
    lastLoginAt: string | null;
    activeSessionsCount: number;
  }>;
  ownSessions: Array<{
    id: string;
    userAgent: string | null;
    ipAddress: string | null;
    createdAt: string;
    expiresAt: string;
  }>;
  securityAuditEvents: Array<{
    id: string;
    action: string;
    createdAt: string;
    actor?: { fullName: string; email: string } | null;
  }>;
};

export default function AdminGlobalSecurityPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canAccess = hasAnyPermission(user, [
    PERMISSIONS.AUDIT_READ,
    PERMISSIONS.PLATFORM_MANAGE,
    PERMISSIONS.WEBSITE_ADMIN_MANAGE,
  ]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-global-security'],
    queryFn: () => apiFetch<GlobalSecurityPayload>('/admin/security/overview'),
    enabled: canAccess,
  });

  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });

  const changePwdMutation = useMutation({
    mutationFn: () =>
      apiFetch('/auth/password/change', {
        method: 'POST',
        body: JSON.stringify(pwdForm),
      }),
    onSuccess: () => {
      toast('Your administrator password has been updated.', 'success');
      setPwdForm({ currentPassword: '', newPassword: '' });
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Password update failed', 'error'),
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: string) =>
      apiFetch(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Session revoked.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-global-security'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Revoke failed', 'error'),
  });

  if (!canAccess) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }
  if (isLoading) return <Skeleton className="h-96" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Administration &amp; Security
          </span>
          <p className="text-sm text-[#475569]">
            Monitor administrator account health, active sessions, failed sign-in protections, and manage your personal security credentials.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <Link href="/admin/security/auth">
            <Button size="sm" variant="outline">
              <KeyRound className="h-4 w-4" />
              Login &amp; Registration Settings
            </Button>
          </Link>
          <Link href="/admin/audit-logs">
            <Button size="sm" variant="gold">
              View Audit Logs
            </Button>
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="p-4 border-l-4 border-[#101D35]">
          <div className="text-xs text-[#475569]">Total Administrators</div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {data?.summary.totalAdmins ?? 0}
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-[#237A5B]">
          <div className="text-xs text-[#475569]">Active Accounts</div>
          <div className="text-2xl font-bold text-[#237A5B] mt-1">
            {data?.summary.activeAdmins ?? 0}
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-[#D6AA48]">
          <div className="text-xs text-[#475569]">Active Refresh Sessions</div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {data?.summary.totalActiveSessions ?? 0}
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-red-600">
          <div className="text-xs text-[#475569]">Locked Accounts</div>
          <div className="text-2xl font-bold text-red-700 mt-1">
            {data?.summary.lockedAccounts ?? 0}
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-amber-500">
          <div className="text-xs text-[#475569]">Unverified Emails</div>
          <div className="text-2xl font-bold text-amber-700 mt-1">
            {data?.summary.unverifiedEmails ?? 0}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Change Own Password */}
        <Card className="p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2 border-b border-[#efeae0] pb-3">
            <Lock className="h-4 w-4 text-[#D6AA48]" />
            Change My Password
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              changePwdMutation.mutate();
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Current Password *
              </label>
              <Input
                type="password"
                required
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                New Strong Password (8+ chars, uppercase, lowercase, number) *
              </label>
              <Input
                type="password"
                required
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
              />
            </div>
            <ButtonLoader
              type="submit"
              variant="gold"
              loading={changePwdMutation.isPending}
              loadingText="Updating..."
            >
              Update My Password
            </ButtonLoader>
          </form>
        </Card>

        {/* Active Sessions for Logged-in Admin */}
        <Card className="p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2 border-b border-[#efeae0] pb-3">
            <ShieldAlert className="h-4 w-4 text-[#D6AA48]" />
            My Active Sessions ({data?.ownSessions?.length ?? 0})
          </h2>
          {!data?.ownSessions?.length ? (
            <p className="text-xs text-[#475569]">No active refresh sessions recorded.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {data.ownSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#101D35] truncate">
                      {sess.userAgent || 'Browser Session'}
                    </div>
                    <div className="text-[#475569]">
                      IP: {sess.ipAddress || '—'} • Created:{' '}
                      {new Date(sess.createdAt).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => revokeSessionMutation.mutate(sess.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
                    Revoke
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Administrator Security Status Directory */}
      <Card className="p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[#101D35]">
          All Administrator Accounts Security Posture
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#efeae0] text-[#475569]">
                <th className="py-2 pr-3">Administrator</th>
                <th className="py-2 pr-3">City / Scope</th>
                <th className="py-2 pr-3">Account</th>
                <th className="py-2 pr-3">Last Login</th>
                <th className="py-2 pr-3">Failed Attempts</th>
                <th className="py-2 pr-3">Sessions</th>
                <th className="py-2 text-right">Security Console</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efeae0]">
              {(data?.administrators || []).map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-bold text-[#101D35]">{a.fullName}</div>
                    <div className="text-[#475569]">{a.email}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div>{a.cityName}</div>
                    <Badge tone="slate">{a.roleCode}</Badge>
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={a.isActive && a.userActive ? 'green' : 'red'}>
                      {a.isActive && a.userActive ? 'Active' : 'Disabled'}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3 text-[#475569]">
                    {a.lastLoginAt ? new Date(a.lastLoginAt).toLocaleString('en-IN') : 'Never'}
                  </td>
                  <td className="py-2.5 pr-3 font-mono">{a.failedLoginAttempts}</td>
                  <td className="py-2.5 pr-3 font-mono">{a.activeSessionsCount}</td>
                  <td className="py-2.5 text-right">
                    <Link href={`/admin/website-administration/${a.id}/security`}>
                      <Button size="sm" variant="outline">
                        Manage Security
                      </Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
