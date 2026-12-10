'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import {
  WebsiteAdminNavProfile,
  WebsiteAdminProfileNav,
} from '@/components/admin/WebsiteAdminProfileNav';
import { ButtonLoader, ErrorState } from '@/components/loading';
import { Badge, Button, Card, Skeleton } from '@/components/ui/primitives';

type SecurityPayload = {
  profile: WebsiteAdminNavProfile & { userId: string };
  security: {
    loginEmail: string;
    username: string;
    accountStatus: 'ACTIVE' | 'DISABLED';
    adminProfileActive: boolean;
    userAccountActive: boolean;
    emailVerified: boolean;
    lastLoginAt: string | null;
    failedLoginAttempts: number;
    lockedUntil: string | null;
    passwordLastChangedAt: string | null;
    twoFactorSupported: boolean;
    twoFactorEnabled: boolean;
    accountCreatedAt: string;
    activeSessions: Array<{
      id: string;
      userAgent: string | null;
      ipAddress: string | null;
      createdAt: string;
      expiresAt: string;
    }>;
    securityEvents: Array<{
      id: string;
      action: string;
      createdAt: string;
      actor: { id: string; fullName: string; email: string } | null;
      metadata: Record<string, unknown> | null;
    }>;
  };
};

function fmtDateTime(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN');
}

export default function WebsiteAdminSecurityPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useApp();
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['website-admin-security', id],
    queryFn: () => apiFetch<SecurityPayload>(`/admin/website-admins/${id}/security`),
  });

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['website-admin-security', id] }),
      qc.invalidateQueries({ queryKey: ['website-admin-detail', id] }),
      qc.invalidateQueries({ queryKey: ['website-admin-history', id] }),
      qc.invalidateQueries({ queryKey: ['admin-website-admins'] }),
    ]);
  };

  const resetLinkMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ sent: boolean; email: string }>(
        `/admin/website-admins/${id}/security/password-reset`,
        { method: 'POST' },
      ),
    onSuccess: async (res) => {
      toast(`Secure password reset verification sent to ${res.email}.`, 'success');
      await invalidateAll();
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to send reset link', 'error'),
  });

  const forceChangeMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ forced: boolean }>(
        `/admin/website-admins/${id}/security/force-password-change`,
        { method: 'POST' },
      ),
    onSuccess: async () => {
      toast('Mandatory password reset initiated and active sessions revoked.', 'success');
      await invalidateAll();
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to force password change', 'error'),
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ revokedCount: number }>(
        `/admin/website-admins/${id}/security/revoke-sessions`,
        { method: 'POST' },
      ),
    onSuccess: async (res) => {
      toast(`Revoked ${res.revokedCount} active session(s).`, 'success');
      await invalidateAll();
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to revoke sessions', 'error'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (nextActive: boolean) =>
      apiFetch(`/admin/website-admins/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          isActive: nextActive,
          reason: nextActive
            ? 'Account enabled from Administrator Security page'
            : 'Account disabled from Administrator Security page',
        }),
      }),
    onSuccess: async () => {
      toast('Administrator account status updated.', 'success');
      await invalidateAll();
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Status update failed', 'error'),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState title="Unable to load administrator security settings" onRetry={() => refetch()} />
    );
  }

  const { profile, security } = data;
  const isActive = security.accountStatus === 'ACTIVE';

  return (
    <div className="space-y-6">
      <WebsiteAdminProfileNav admin={profile} sectionLabel="Security" />

      {/* Account Security Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#D6AA48]" />
              Security &amp; Authentication Status
            </h2>
            <Badge tone={isActive ? 'green' : 'red'}>{security.accountStatus}</Badge>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-[#475569]">Login Email</dt>
              <dd className="font-semibold text-[#101D35] break-all">{security.loginEmail}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Username / Member Code</dt>
              <dd className="font-semibold text-[#101D35]">{security.username}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Account Status</dt>
              <dd className="font-semibold text-[#101D35]">
                {isActive ? 'Active & Permitted' : 'Disabled / Suspended'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Email Verification</dt>
              <dd>
                <Badge tone={security.emailVerified ? 'green' : 'gold'}>
                  {security.emailVerified ? 'Verified' : 'Pending Verification'}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Last Login</dt>
              <dd className="font-semibold text-[#101D35]">{fmtDateTime(security.lastLoginAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Failed Login Attempts</dt>
              <dd className="font-semibold text-[#101D35]">
                {security.failedLoginAttempts}
                {security.lockedUntil ? ` (Locked until ${fmtDateTime(security.lockedUntil)})` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Password Last Changed</dt>
              <dd className="font-semibold text-[#101D35]">
                {fmtDateTime(security.passwordLastChangedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#475569]">Account Creation Date</dt>
              <dd className="font-semibold text-[#101D35]">
                {fmtDateTime(security.accountCreatedAt)}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#475569]">Two-Factor Authentication (2FA)</dt>
              <dd className="mt-0.5 flex flex-wrap items-center gap-2">
                <Badge tone="slate">
                  {security.twoFactorEnabled ? 'Enabled' : 'Disabled (Platform-Wide Not Implemented)'}
                </Badge>
                <span className="text-xs text-[#475569]">
                  Accounts use Argon2id password hashing + OTP email verification + refresh-token rotation.
                </span>
              </dd>
            </div>
          </dl>
        </Card>

        {/* Authorized Security Actions */}
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#D6AA48]" />
              Authorized Security Controls
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Passwords are always Argon2id-hashed and never readable or displayed anywhere. Actions below execute secure resets and session revocations.
            </p>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#101D35] flex items-center gap-1.5">
                  <Mail className="h-4 w-4 text-[#D6AA48]" /> Send Password Reset Link / Code
                </div>
                <div className="text-xs text-[#475569]">
                  Emails a secure 15-minute single-use password reset code to {security.loginEmail}.
                </div>
              </div>
              <ButtonLoader
                size="sm"
                variant="outline"
                loading={resetLinkMutation.isPending}
                loadingText="Sending..."
                onClick={() => resetLinkMutation.mutate()}
              >
                Send Reset Link
              </ButtonLoader>
            </div>

            <div className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#101D35] flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-[#D6AA48]" /> Force Password Change
                </div>
                <div className="text-xs text-[#475569]">
                  Revokes all active sessions immediately and notifies the administrator to reset their password.
                </div>
              </div>
              <ButtonLoader
                size="sm"
                variant="gold"
                loading={forceChangeMutation.isPending}
                loadingText="Processing..."
                onClick={() => forceChangeMutation.mutate()}
              >
                Force Password Change
              </ButtonLoader>
            </div>

            <div className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#101D35] flex items-center gap-1.5">
                  <LogOut className="h-4 w-4 text-[#D6AA48]" /> Revoke Active Sessions
                </div>
                <div className="text-xs text-[#475569]">
                  Invalidate all refresh sessions ({security.activeSessions.length} currently active).
                </div>
              </div>
              <ButtonLoader
                size="sm"
                variant="outline"
                loading={revokeSessionsMutation.isPending}
                loadingText="Revoking..."
                onClick={() => revokeSessionsMutation.mutate()}
              >
                Revoke All Sessions
              </ButtonLoader>
            </div>

            <div className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#101D35] flex items-center gap-1.5">
                  {isActive ? (
                    <UserX className="h-4 w-4 text-[#991B1B]" />
                  ) : (
                    <UserCheck className="h-4 w-4 text-[#237A5B]" />
                  )}
                  {isActive ? 'Disable Administrator Account' : 'Enable Administrator Account'}
                </div>
                <div className="text-xs text-[#475569]">
                  {isActive
                    ? 'Prevents sign-in and suspends administrative portal access.'
                    : 'Restores sign-in and administrative portal access.'}
                </div>
              </div>
              <Button
                size="sm"
                variant={isActive ? 'danger' : 'gold'}
                disabled={toggleStatusMutation.isPending}
                onClick={() => toggleStatusMutation.mutate(!isActive)}
              >
                {isActive ? 'Disable Account' : 'Enable Account'}
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              Security Notice: Existing passwords are never stored in plaintext or exposed in responses, UI views, or audit logs.
            </span>
          </div>
        </Card>
      </div>

      {/* Active Sessions */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#D6AA48]" />
            Active Refresh Sessions ({security.activeSessions.length})
          </h2>
        </div>

        {security.activeSessions.length === 0 ? (
          <p className="text-xs text-[#475569]">
            No active persistent refresh sessions recorded for this account.
          </p>
        ) : (
          <div className="space-y-2">
            {security.activeSessions.map((sess) => (
              <div
                key={sess.id}
                className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#101D35] break-all">
                    {sess.userAgent || 'Browser / API Session'}
                  </div>
                  <div className="text-[#475569] mt-0.5">
                    IP: {sess.ipAddress || 'Unknown'} • Created: {fmtDateTime(sess.createdAt)}
                  </div>
                </div>
                <Badge tone="green">Expires {fmtDateTime(sess.expiresAt)}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Recent Security & Login Audit Logs */}
      <Card className="p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[#101D35]">Recent Security &amp; Login Events</h2>
        {security.securityEvents.length === 0 ? (
          <p className="text-xs text-[#475569]">No recent login or password audit events recorded.</p>
        ) : (
          <div className="space-y-2">
            {security.securityEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <Badge tone="navy">{ev.action}</Badge>
                  <span className="ml-2 text-[#475569]">
                    Actor: {ev.actor?.fullName || 'System'} ({ev.actor?.email || 'system'})
                  </span>
                </div>
                <span className="text-[#475569]">{fmtDateTime(ev.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
