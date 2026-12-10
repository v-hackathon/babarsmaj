'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { AuthProviderStatus, AuthSettingsConfig, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { Badge, Button, Card, Input, Skeleton, Textarea } from '@/components/ui/primitives';

function StatusBadge({ status }: { status: AuthProviderStatus }) {
  if (status === 'ENABLED') return <Badge tone="green">Enabled</Badge>;
  if (status === 'DISABLED') return <Badge tone="red">Disabled</Badge>;
  return <Badge tone="gold">Pending Configuration</Badge>;
}

function BoolBadge({ enabled }: { enabled: boolean }) {
  return <Badge tone={enabled ? 'green' : 'red'}>{enabled ? 'Enabled' : 'Disabled'}</Badge>;
}

export default function AdminAuthSettingsPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();

  const canView = hasAnyPermission(user, [
    PERMISSIONS.SETTINGS_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);
  const isSuperAdmin = Boolean(user?.roles.includes(RoleCode.SUPER_ADMIN));

  const { data, isLoading } = useQuery({
    queryKey: ['admin-auth-settings'],
    queryFn: () => apiFetch<AuthSettingsConfig>('/admin/auth-settings'),
    enabled: canView,
  });

  const [form, setForm] = useState({
    loginEnabled: true,
    emailPasswordLoginEnabled: true,
    googleLoginEnabled: true,
    forgotPasswordEnabled: true,
    otpLoginEnabled: true,
    rememberMeEnabled: true,
    loginDisabledMessage: '',
    invalidCredentialsMessage: '',
    accountLockedMessage: '',
    accountSuspendedMessage: '',
    publicRegistrationEnabled: true,
    emailRegistrationEnabled: true,
    googleRegistrationEnabled: true,
    emailVerificationRequired: true,
    adminApprovalRequired: true,
    autoAccountActivation: false,
    registrationDisabledMessage: '',
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      loginEnabled: data.loginEnabled,
      emailPasswordLoginEnabled: data.emailPasswordLoginEnabled,
      googleLoginEnabled: data.googleLoginEnabled,
      forgotPasswordEnabled: data.forgotPasswordEnabled,
      otpLoginEnabled: data.otpLoginEnabled,
      rememberMeEnabled: data.rememberMeEnabled,
      loginDisabledMessage: data.loginDisabledMessage,
      invalidCredentialsMessage: data.invalidCredentialsMessage,
      accountLockedMessage: data.accountLockedMessage,
      accountSuspendedMessage: data.accountSuspendedMessage,
      publicRegistrationEnabled: data.publicRegistrationEnabled,
      emailRegistrationEnabled: data.emailRegistrationEnabled,
      googleRegistrationEnabled: data.googleRegistrationEnabled,
      emailVerificationRequired: data.emailVerificationRequired,
      adminApprovalRequired: data.adminApprovalRequired,
      autoAccountActivation: data.autoAccountActivation,
      registrationDisabledMessage: data.registrationDisabledMessage,
    });
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<AuthSettingsConfig>('/admin/auth-settings', {
        method: 'PATCH',
        body: JSON.stringify(form),
      }),
    onSuccess: async () => {
      toast('Global Login & Registration settings saved.', 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-auth-settings'] }),
        qc.invalidateQueries({ queryKey: ['auth-config'] }),
      ]);
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Failed to update authentication settings', 'error'),
  });

  if (!canView) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }

  if (isLoading) return <Skeleton className="h-96" />;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Administration &amp; Security • Global Access Control
          </span>
          <p className="text-sm text-[#475569]">
            Control authentication methods, public account registration, verification workflows, custom error notices, and Google OAuth 2.0 integration dynamically.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <Link href="/login" target="_blank">
            <Button size="sm" variant="outline">
              Preview Login Page
            </Button>
          </Link>
          <Link href="/register" target="_blank">
            <Button size="sm" variant="outline">
              Preview Registration Page
            </Button>
          </Link>
        </div>
      </div>

      {!isSuperAdmin && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
          <span>
            Read-only view: Only the <strong>Super Admin</strong> is authorized to modify global Login &amp; Registration authentication settings.
          </span>
        </div>
      )}

      {/* 1. Google OAuth 2.0 Configuration Status Banner */}
      <Card className="p-5 sm:p-6 space-y-4 border-2 border-[#D6AA48]/50">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeae0] pb-3">
          <div>
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#D6AA48]" />
              Google OAuth 2.0 / OpenID Connect Configuration Status
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Secrets are strictly stored in server environment variables and never exposed to client code.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={data?.googleOAuthConfigured ? 'green' : 'gold'}>
              {data?.googleOAuthConfigured ? 'Credentials Configured' : 'Pending Configuration'}
            </Badge>
            {data && <StatusBadge status={data.googleLoginStatus} />}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3">
            <div className="text-[#475569]">GOOGLE_CLIENT_ID</div>
            <div className="mt-1 font-bold text-[#101D35]">
              {data?.googleClientIdConfigured ? 'Configured on Server' : 'Pending Configuration'}
            </div>
          </div>
          <div className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3">
            <div className="text-[#475569]">GOOGLE_CLIENT_SECRET</div>
            <div className="mt-1 font-bold text-[#101D35]">
              {data?.googleClientSecretConfigured ? 'Configured on Server (Protected)' : 'Pending Configuration'}
            </div>
          </div>
          <div className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3">
            <div className="text-[#475569] flex items-center justify-between">
              <span>Authorized Callback URL</span>
              <button
                type="button"
                className="text-[#237A5B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                onClick={() => {
                  if (data?.googleCallbackUrl) {
                    navigator.clipboard?.writeText(data.googleCallbackUrl);
                    toast('Callback URL copied.', 'info');
                  }
                }}
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            </div>
            <div className="mt-1 font-mono text-[11px] text-[#101D35] break-all">
              {data?.googleCallbackUrl}
            </div>
          </div>
        </div>
      </Card>

      {/* 2. Login Settings & Registration Settings Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Login Settings */}
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#D6AA48]" />
              Login Settings
            </h2>
            <BoolBadge enabled={form.loginEnabled} />
          </div>

          <div className="space-y-2.5 text-sm">
            {[
              {
                key: 'loginEnabled' as const,
                title: 'Enable Login System',
                desc: 'Master switch controlling member authentication across the platform.',
                status: <BoolBadge enabled={form.loginEnabled} />,
              },
              {
                key: 'emailPasswordLoginEnabled' as const,
                title: 'Enable Email & Password Login',
                desc: 'Standard Argon2id email and password sign-in tab.',
                status: <BoolBadge enabled={form.emailPasswordLoginEnabled} />,
              },
              {
                key: 'googleLoginEnabled' as const,
                title: 'Enable Google Login',
                desc: 'Show "Continue with Google" OAuth 2.0 sign-in option on /login.',
                status: data ? (
                  <StatusBadge
                    status={
                      !form.googleLoginEnabled
                        ? 'DISABLED'
                        : data.googleOAuthConfigured
                          ? 'ENABLED'
                          : 'PENDING_CONFIGURATION'
                    }
                  />
                ) : (
                  <BoolBadge enabled={form.googleLoginEnabled} />
                ),
              },
              {
                key: 'otpLoginEnabled' as const,
                title: 'Enable OTP Login',
                desc: 'Allow passwordless 6-digit email OTP verification login.',
                status: <BoolBadge enabled={form.otpLoginEnabled} />,
              },
              {
                key: 'forgotPasswordEnabled' as const,
                title: 'Enable Forgot Password',
                desc: 'Show password recovery link & allow OTP password resets.',
                status: <BoolBadge enabled={form.forgotPasswordEnabled} />,
              },
              {
                key: 'rememberMeEnabled' as const,
                title: 'Enable Remember Me',
                desc: 'Allow 30-day persistent refresh sessions on login.',
                status: <BoolBadge enabled={form.rememberMeEnabled} />,
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 cursor-pointer"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={form[item.key]}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-[#D6AA48] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#101D35] text-xs sm:text-sm">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[#475569]">{item.desc}</div>
                  </div>
                </div>
                <div className="shrink-0">{item.status}</div>
              </label>
            ))}
          </div>
        </Card>

        {/* Registration Settings */}
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[#D6AA48]" />
              Registration Settings
            </h2>
            <BoolBadge enabled={form.publicRegistrationEnabled} />
          </div>

          <div className="space-y-2.5 text-sm">
            {[
              {
                key: 'publicRegistrationEnabled' as const,
                title: 'Enable Public Registration',
                desc: 'Master toggle. When disabled, visitors cannot create new accounts; existing users can still sign in.',
                status: <BoolBadge enabled={form.publicRegistrationEnabled} />,
              },
              {
                key: 'emailRegistrationEnabled' as const,
                title: 'Enable Email Registration',
                desc: 'Allow new member sign-ups using email and password form.',
                status: <BoolBadge enabled={form.emailRegistrationEnabled} />,
              },
              {
                key: 'googleRegistrationEnabled' as const,
                title: 'Enable Google Registration',
                desc: 'Allow new members to register via Google one-click OAuth.',
                status: data ? (
                  <StatusBadge
                    status={
                      !form.publicRegistrationEnabled || !form.googleRegistrationEnabled
                        ? 'DISABLED'
                        : data.googleOAuthConfigured
                          ? 'ENABLED'
                          : 'PENDING_CONFIGURATION'
                    }
                  />
                ) : (
                  <BoolBadge enabled={form.googleRegistrationEnabled} />
                ),
              },
              {
                key: 'emailVerificationRequired' as const,
                title: 'Require Email Verification (OTP)',
                desc: 'Send 6-digit verification OTP after email registration.',
                status: <BoolBadge enabled={form.emailVerificationRequired} />,
              },
              {
                key: 'adminApprovalRequired' as const,
                title: 'Require Admin Approval for New Members',
                desc: 'Hold new member profiles in Pending queue for City/Main Admin verification.',
                status: <BoolBadge enabled={form.adminApprovalRequired} />,
              },
              {
                key: 'autoAccountActivation' as const,
                title: 'Automatic Account Activation',
                desc: 'Automatically mark member profiles Verified upon sign-up when Admin Approval is off.',
                status: <BoolBadge enabled={form.autoAccountActivation} />,
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 cursor-pointer"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={form[item.key]}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-[#D6AA48] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#101D35] text-xs sm:text-sm">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[#475569]">{item.desc}</div>
                  </div>
                </div>
                <div className="shrink-0">{item.status}</div>
              </label>
            ))}
          </div>
        </Card>
      </div>

      {/* 3. Custom Authentication Error Messages */}
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#efeae0] pb-3">
          <h2 className="text-base font-bold text-[#101D35]">
            Configurable Login &amp; Registration Messages
          </h2>
          <p className="text-xs text-[#475569]">
            Customize clear, respectful community messages shown when login or registration policies block access or credentials fail.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Login Disabled Message
            </label>
            <Textarea
              rows={2}
              value={form.loginDisabledMessage}
              disabled={!isSuperAdmin}
              onChange={(e) => setForm({ ...form, loginDisabledMessage: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Registration Disabled Message
            </label>
            <Textarea
              rows={2}
              value={form.registrationDisabledMessage}
              disabled={!isSuperAdmin}
              onChange={(e) => setForm({ ...form, registrationDisabledMessage: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Invalid Credentials Message
            </label>
            <Input
              value={form.invalidCredentialsMessage}
              disabled={!isSuperAdmin}
              onChange={(e) => setForm({ ...form, invalidCredentialsMessage: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Account Locked Message
            </label>
            <Input
              value={form.accountLockedMessage}
              disabled={!isSuperAdmin}
              onChange={(e) => setForm({ ...form, accountLockedMessage: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Account Deactivated / Suspended Message
            </label>
            <Input
              value={form.accountSuspendedMessage}
              disabled={!isSuperAdmin}
              onChange={(e) => setForm({ ...form, accountSuspendedMessage: e.target.value })}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#efeae0]">
          <span className="text-xs text-[#475569]">
            {data?.updatedAt
              ? `Last saved ${new Date(data.updatedAt).toLocaleString('en-IN')} by ${
                  data.updatedByName || 'Super Admin'
                }`
              : 'Default platform authentication policy active'}
          </span>
          {isSuperAdmin && (
            <ButtonLoader
              type="button"
              variant="gold"
              loading={saveMutation.isPending}
              loadingText="Saving Policy..."
              onClick={() => saveMutation.mutate()}
            >
              <CheckCircle2 className="h-4 w-4" />
              Save Authentication Settings
            </ButtonLoader>
          )}
        </div>
      </Card>
    </div>
  );
}
