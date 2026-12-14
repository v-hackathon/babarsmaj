'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  CheckCircle2,
  ExternalLink,
  Globe,
  KeyRound,
  Mail,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Wrench,
} from 'lucide-react';
import { PERMISSIONS, RoleCode } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { AppVersionCard } from '@/components/pwa/AppVersionCard';
import { Badge, Button, Card, Input, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { PageLayout } from '@/components/admin/layout/PageLayout';

type SettingsSection = 'general' | 'website' | 'email' | 'notifications' | 'system';

type MaintenanceConfig = {
  enabled: boolean;
  announcement: string;
  expectedCompletionAt: string | null;
  updatedAt: string | null;
  updatedByName: string | null;
};

type ErrorLogsPayload = {
  recent: Array<{
    referenceId: string;
    requestId: string;
    errorType: string;
    errorCode: string;
    statusCode: number;
    route: string;
    module: string;
    frequency: number;
    summary: string;
    timestamp: string;
  }>;
  frequencies: Array<{
    count: number;
    lastSeenAt: string;
    module: string;
    statusCode: number;
    errorType: string;
    route: string;
  }>;
};

type NotificationPref = {
  channel: string;
  category: string;
  isEnabled: boolean;
};

const SECTION_TABS: Array<{
  key: SettingsSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'general', label: 'General Settings', icon: SlidersHorizontal },
  { key: 'website', label: 'Website Settings', icon: Globe },
  { key: 'email', label: 'Email Settings', icon: Mail },
  { key: 'notifications', label: 'Notification Settings', icon: Bell },
  { key: 'system', label: 'System Settings', icon: Activity },
];

const NOTIF_CATEGORIES = [
  { code: 'MEMBERSHIP_STATUS', label: 'Membership Verification Alerts' },
  { code: 'ADMIN_ROLE_CHANGED', label: 'Role & Privilege Change Alerts' },
  { code: 'SUPER_ADMIN_SECURITY_ALERT', label: 'Super Admin Security Alerts' },
  { code: 'ACCOUNT_STATUS', label: 'Account Suspension / Reactivation' },
  { code: 'COMMUNITY_BROADCAST', label: 'Community Broadcast Announcements' },
];

function SettingsWorkspaceContent() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawSection = (searchParams.get('section') || 'general') as SettingsSection;
  const activeSection: SettingsSection = SECTION_TABS.some((t) => t.key === rawSection)
    ? rawSection
    : 'general';

  const canManageSettings = hasAnyPermission(user, [
    PERMISSIONS.SETTINGS_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);
  const canBroadcast = hasAnyPermission(user, [
    PERMISSIONS.NOTIFICATIONS_SEND,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);
  const canConfigureMaintenance = Boolean(
    user?.roles.includes(RoleCode.SUPER_ADMIN) ||
      user?.roles.includes(RoleCode.MAIN_ADMIN) ||
      user?.permissions.includes(PERMISSIONS.SETTINGS_MANAGE),
  );
  const canReadErrors = hasAnyPermission(user, [
    PERMISSIONS.AUDIT_READ,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () =>
      apiFetch<Array<{ id: string; key: string; description?: string; value: string }>>(
        '/admin/settings',
      ),
    enabled: canManageSettings,
  });

  const { data: maintenanceData } = useQuery({
    queryKey: ['admin-maintenance'],
    queryFn: () => apiFetch<MaintenanceConfig>('/admin/maintenance'),
    enabled: canManageSettings,
  });

  const { data: errorLogs } = useQuery({
    queryKey: ['admin-error-logs'],
    queryFn: () => apiFetch<ErrorLogsPayload>('/admin/error-logs?limit=25'),
    enabled: canReadErrors && activeSection === 'system',
  });

  const { data: notifPrefs = [] } = useQuery<NotificationPref[]>({
    queryKey: ['admin-notification-preferences'],
    queryFn: () => apiFetch<NotificationPref[]>('/notifications/preferences'),
    enabled: activeSection === 'notifications',
  });

  const [generalForm, setGeneralForm] = useState({
    platformName: 'Babar Community',
    supportEmail: 'support@babarcommunity.org',
    supportPhone: '',
    defaultLocale: 'gu',
    timezone: 'Asia/Kolkata',
  });

  const [emailForm, setEmailForm] = useState({
    senderName: 'Babar Community',
    senderEmail: 'noreply@babarcommunity.org',
    replyTo: 'support@babarcommunity.org',
    dailyDigestEnabled: true,
    transactionalEmailsEnabled: true,
  });

  const [maintForm, setMaintForm] = useState({
    enabled: false,
    announcement: '',
    expectedCompletionAt: '',
  });

  const [broadcastForm, setBroadcastForm] = useState({
    title: '',
    body: '',
    linkUrl: '/announcements',
  });

  const [rawParamForm, setRawParamForm] = useState({
    key: '',
    valueJson: '{}',
    description: '',
  });

  useEffect(() => {
    if (!settings) return;
    const parseSetting = (k: string) => {
      const found = settings.find((s) => s.key === k);
      if (!found) return null;
      try {
        return typeof found.value === 'string' ? JSON.parse(found.value) : found.value;
      } catch {
        return null;
      }
    };
    const gen = parseSetting('platform_general_settings') as Record<string, string> | null;
    if (gen) {
      setGeneralForm((prev) => ({ ...prev, ...gen }));
    }
    const mail = parseSetting('platform_email_settings') as Record<string, unknown> | null;
    if (mail) {
      setEmailForm((prev) => ({
        ...prev,
        senderName: String(mail.senderName ?? prev.senderName),
        senderEmail: String(mail.senderEmail ?? prev.senderEmail),
        replyTo: String(mail.replyTo ?? prev.replyTo),
        dailyDigestEnabled: Boolean(mail.dailyDigestEnabled ?? prev.dailyDigestEnabled),
        transactionalEmailsEnabled: Boolean(
          mail.transactionalEmailsEnabled ?? prev.transactionalEmailsEnabled,
        ),
      }));
    }
  }, [settings]);

  useEffect(() => {
    if (!maintenanceData) return;
    setMaintForm({
      enabled: Boolean(maintenanceData.enabled),
      announcement: maintenanceData.announcement || '',
      expectedCompletionAt: maintenanceData.expectedCompletionAt
        ? maintenanceData.expectedCompletionAt.slice(0, 16)
        : '',
    });
  }, [maintenanceData]);

  const saveConfigMutation = useMutation({
    mutationFn: (payload: { key: string; value: unknown; description: string }) =>
      apiFetch('/admin/settings', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      toast('Configuration saved cleanly.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Failed to save configuration', 'error'),
  });

  const maintMutation = useMutation({
    mutationFn: (nextEnabled?: boolean) =>
      apiFetch<MaintenanceConfig>('/admin/maintenance', {
        method: 'PATCH',
        body: JSON.stringify({
          enabled: nextEnabled !== undefined ? nextEnabled : maintForm.enabled,
          announcement: maintForm.announcement,
          expectedCompletionAt: maintForm.expectedCompletionAt || null,
        }),
      }),
    onSuccess: async (res) => {
      toast(
        res.enabled
          ? 'Maintenance Mode enabled for public visitors.'
          : 'Maintenance Mode disabled. Platform is live.',
        res.enabled ? 'info' : 'success',
      );
      await qc.invalidateQueries({ queryKey: ['admin-maintenance'] });
      await qc.invalidateQueries({ queryKey: ['admin-settings'] });
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Failed to update maintenance settings', 'error'),
  });

  const prefMutation = useMutation({
    mutationFn: (body: { channel: string; category: string; isEnabled: boolean }) =>
      apiFetch('/notifications/preferences', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast('Notification preference updated.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-notification-preferences'] });
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Failed to update preference', 'error'),
  });

  const broadcastMutation = useMutation({
    mutationFn: () =>
      apiFetch('/notifications/broadcast', {
        method: 'POST',
        body: JSON.stringify(broadcastForm),
      }),
    onSuccess: () => {
      toast('Broadcast notification dispatched to verified members.', 'success');
      setBroadcastForm({ title: '', body: '', linkUrl: '/announcements' });
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Failed to send broadcast', 'error'),
  });

  if (!canManageSettings) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }

  function switchSection(section: SettingsSection) {
    router.replace(`/admin/settings?section=${section}`);
  }

  function isPrefEnabled(channel: string, category: string): boolean {
    const found = notifPrefs.find((p) => p.channel === channel && p.category === category);
    return found ? found.isEnabled : true;
  }

  return (
    <PageLayout
      title="Platform Settings Hub"
      description="Consolidated configuration for general preferences, website modules, email delivery, notifications, and system operations."
      loading={isLoading}
    >
      {/* Consolidated Settings Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {SECTION_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeSection === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => switchSection(t.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0B1324] text-white border border-[#0B1324]'
                  : 'bg-white border border-slate-200 text-slate-700 hover:border-[#F97316]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#FB923C]' : 'text-slate-500'}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* SECTION 1: GENERAL SETTINGS */}
      {activeSection === 'general' && (
        <Card className="p-5 sm:p-6 space-y-4 max-w-4xl">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">General Platform Preferences</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Core identity defaults stored in the database for support channels and default regional display.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Platform Display Name
              </label>
              <Input
                value={generalForm.platformName}
                onChange={(e) => setGeneralForm({ ...generalForm, platformName: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Official Support Email
              </label>
              <Input
                type="email"
                value={generalForm.supportEmail}
                onChange={(e) => setGeneralForm({ ...generalForm, supportEmail: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Support Phone / Helpline
              </label>
              <Input
                value={generalForm.supportPhone}
                onChange={(e) => setGeneralForm({ ...generalForm, supportPhone: e.target.value })}
                placeholder="+91 ..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Default Public Locale
              </label>
              <Select
                value={generalForm.defaultLocale}
                onChange={(e) => setGeneralForm({ ...generalForm, defaultLocale: e.target.value })}
              >
                <option value="gu">Gujarati (ગુજરાતી)</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="en">English</option>
              </Select>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <ButtonLoader
              type="button"
              variant="primary"
              loading={saveConfigMutation.isPending}
              loadingText="Saving..."
              onClick={() =>
                saveConfigMutation.mutate({
                  key: 'platform_general_settings',
                  value: generalForm,
                  description: 'General Babar Community platform preferences',
                })
              }
            >
              Save General Settings
            </ButtonLoader>
          </div>
        </Card>
      )}

      {/* SECTION 2: WEBSITE SETTINGS */}
      {activeSection === 'website' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-5xl">
          <Card className="p-5 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-[#0F172A]">
              <Search className="h-4 w-4 text-[#EA580C]" />
              SEO &amp; Indexing Settings
            </div>
            <p className="text-xs text-slate-600">
              Manage default page titles, meta descriptions, social OG image, and search indexing rules.
            </p>
            <Link href="/admin/cms/seo" className="inline-block pt-1">
              <Button size="sm" variant="outline">
                Open SEO Settings
              </Button>
            </Link>
          </Card>

          <Card className="p-5 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-[#0F172A]">
              <Wrench className="h-4 w-4 text-[#EA580C]" />
              Maintenance Mode Control
            </div>
            <p className="text-xs text-slate-600">
              Toggle public HTTP 503 maintenance screen, custom message, and reopening countdown ETA.
            </p>
            <Link href="/admin/cms/maintenance" className="inline-block pt-1">
              <Button size="sm" variant="outline">
                Open Maintenance Designer
              </Button>
            </Link>
          </Card>

          <Card className="p-5 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-[#0F172A]">
              <KeyRound className="h-4 w-4 text-[#EA580C]" />
              Login &amp; Registration Policy
            </div>
            <p className="text-xs text-slate-600">
              Control public registration, Google One-Click OAuth, OTP login, and verification rules.
            </p>
            <Link href="/admin/security/auth" className="inline-block pt-1">
              <Button size="sm" variant="outline">
                Open Auth Settings
              </Button>
            </Link>
          </Card>

          <Card className="p-5 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm text-[#0F172A]">
              <ShieldCheck className="h-4 w-4 text-[#EA580C]" />
              Administrator Security Posture
            </div>
            <p className="text-xs text-slate-600">
              Monitor locked accounts, active sessions, and administrator verification compliance.
            </p>
            <Link href="/admin/security" className="inline-block pt-1">
              <Button size="sm" variant="outline">
                Open Security Settings
              </Button>
            </Link>
          </Card>
        </div>
      )}

      {/* SECTION 3: EMAIL SETTINGS */}
      {activeSection === 'email' && (
        <Card className="p-5 sm:p-6 space-y-4 max-w-4xl">
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Email &amp; Outgoing Sender Policy</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Configure non-secret sender labels and mail triggers. SMTP credentials stay strictly in server environment variables.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Sender Name</label>
              <Input
                value={emailForm.senderName}
                onChange={(e) => setEmailForm({ ...emailForm, senderName: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Sender Address</label>
              <Input
                type="email"
                value={emailForm.senderEmail}
                onChange={(e) => setEmailForm({ ...emailForm, senderEmail: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Reply-To Address</label>
              <Input
                type="email"
                value={emailForm.replyTo}
                onChange={(e) => setEmailForm({ ...emailForm, replyTo: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={emailForm.transactionalEmailsEnabled}
                onChange={(e) =>
                  setEmailForm({ ...emailForm, transactionalEmailsEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#EA580C]"
              />
              Enable transactional emails (OTP, role changes, account status updates)
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[#0F172A] cursor-pointer">
              <input
                type="checkbox"
                checked={emailForm.dailyDigestEnabled}
                onChange={(e) =>
                  setEmailForm({ ...emailForm, dailyDigestEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#EA580C]"
              />
              Enable administrative summary digest notifications
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <ButtonLoader
              type="button"
              variant="primary"
              loading={saveConfigMutation.isPending}
              loadingText="Saving..."
              onClick={() =>
                saveConfigMutation.mutate({
                  key: 'platform_email_settings',
                  value: emailForm,
                  description: 'Outgoing email sender metadata and notification preferences',
                })
              }
            >
              Save Email Settings
            </ButtonLoader>
          </div>
        </Card>
      )}

      {/* SECTION 4: NOTIFICATION SETTINGS */}
      {activeSection === 'notifications' && (
        <div className="space-y-5 max-w-4xl">
          <Card className="p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">Your Admin Notification Channels</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Toggle in-app and email alerts for your administrator account.
              </p>
            </div>

            <div className="divide-y divide-slate-100">
              {NOTIF_CATEGORIES.map((cat) => (
                <div key={cat.code} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-[#0F172A]">{cat.label}</span>
                  <div className="flex items-center gap-4 text-xs">
                    {(['IN_APP', 'EMAIL'] as const).map((channel) => {
                      const enabled = isPrefEnabled(channel, cat.code);
                      return (
                        <label key={channel} className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) =>
                              prefMutation.mutate({
                                channel,
                                category: cat.code,
                                isEnabled: e.target.checked,
                              })
                            }
                            className="h-4 w-4 accent-[#EA580C]"
                          />
                          <span>{channel === 'IN_APP' ? 'In-App' : 'Email'}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {canBroadcast && (
            <Card className="p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <Send className="h-4 w-4 text-[#EA580C]" />
                  Broadcast Announcement to Verified Members
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Dispatch an in-app notification directly to verified Babar Community members.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Notification Title *</label>
                  <Input
                    value={broadcastForm.title}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, title: e.target.value })}
                    placeholder="e.g., Annual Community Convention Registration Open"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Destination Link</label>
                  <Input
                    value={broadcastForm.linkUrl}
                    onChange={(e) => setBroadcastForm({ ...broadcastForm, linkUrl: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Message *</label>
                <Textarea
                  rows={2}
                  value={broadcastForm.body}
                  onChange={(e) => setBroadcastForm({ ...broadcastForm, body: e.target.value })}
                  placeholder="Write a clear message for members..."
                />
              </div>
              <div className="flex justify-end">
                <ButtonLoader
                  type="button"
                  variant="primary"
                  loading={broadcastMutation.isPending}
                  loadingText="Dispatching..."
                  disabled={!broadcastForm.title.trim() || !broadcastForm.body.trim()}
                  onClick={() => broadcastMutation.mutate()}
                >
                  Send Broadcast
                </ButtonLoader>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* SECTION 5: SYSTEM SETTINGS (Maintenance + Error Tracking + Raw Parameters) */}
      {activeSection === 'system' && (
        <div className="space-y-6 max-w-5xl">
          <Card className="p-5 sm:p-6 space-y-4 border border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-[#EA580C]" />
                  Maintenance Mode Configuration
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Display scheduled maintenance notice (HTTP 503) to public visitors while keeping Admin Portal open.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={maintenanceData?.enabled ? 'red' : 'green'}>
                  {maintenanceData?.enabled ? 'Maintenance Active (503)' : 'Live • Online'}
                </Badge>
                <Link href="/admin/cms/maintenance">
                  <Button size="sm" variant="gold">
                    Full Maintenance Designer
                  </Button>
                </Link>
                <Link href="/maintenance" target="_blank" prefetch={false}>
                  <Button size="sm" variant="outline">
                    <ExternalLink className="h-3.5 w-3.5" />
                    Preview
                  </Button>
                </Link>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
                <div>
                  <div className="text-sm font-bold text-[#0F172A]">Platform Maintenance Status</div>
                  <div className="text-xs text-slate-600">
                    {maintForm.enabled
                      ? 'Visitors see the Maintenance screen while administrators continue unrestricted.'
                      : 'All public, member, and community portals are serving normally.'}
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintForm.enabled}
                    disabled={!canConfigureMaintenance}
                    onChange={(e) => setMaintForm({ ...maintForm, enabled: e.target.checked })}
                    className="h-4 w-4 accent-[#EA580C]"
                  />
                  Enable Maintenance Mode
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Maintenance Announcement Message
                  </label>
                  <Textarea
                    rows={3}
                    value={maintForm.announcement}
                    disabled={!canConfigureMaintenance}
                    onChange={(e) => setMaintForm({ ...maintForm, announcement: e.target.value })}
                    placeholder="Babar Community Digital Platform is undergoing scheduled maintenance..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    Expected Completion Time
                  </label>
                  <Input
                    type="datetime-local"
                    value={maintForm.expectedCompletionAt}
                    disabled={!canConfigureMaintenance}
                    onChange={(e) =>
                      setMaintForm({ ...maintForm, expectedCompletionAt: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                {maintenanceData?.enabled && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={maintMutation.isPending || !canConfigureMaintenance}
                    onClick={() => {
                      setMaintForm((prev) => ({ ...prev, enabled: false }));
                      maintMutation.mutate(false);
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#237A5B]" />
                    Disable Maintenance Mode
                  </Button>
                )}
                <ButtonLoader
                  type="button"
                  variant="primary"
                  loading={maintMutation.isPending}
                  loadingText="Saving..."
                  disabled={!canConfigureMaintenance}
                  onClick={() => maintMutation.mutate(undefined)}
                >
                  Save Maintenance Settings
                </ButtonLoader>
              </div>
            </div>
          </Card>

          {canReadErrors && (
            <Card className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                    <Activity className="h-4 w-4 text-[#EA580C]" />
                    System Error Monitoring
                  </h2>
                  <p className="text-xs text-slate-600">
                    Sanitized exception codes, routes, modules, and reference IDs.
                  </p>
                </div>
                <Link href="/admin/audit-logs">
                  <Button size="sm" variant="outline">
                    Full Audit Logs
                  </Button>
                </Link>
              </div>

              {!errorLogs?.recent?.length ? (
                <div className="text-xs text-slate-500 py-4 text-center">
                  No recent system exceptions recorded.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {errorLogs.recent.map((err) => (
                    <div
                      key={`${err.referenceId}-${err.timestamp}`}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={err.statusCode >= 500 ? 'red' : 'gold'}>
                            HTTP {err.statusCode}
                          </Badge>
                          <Badge tone="navy">{err.errorCode}</Badge>
                          <span className="font-mono font-bold text-[#0F172A]">{err.referenceId}</span>
                        </div>
                        <div className="text-slate-600 truncate">
                          {err.route} — {err.summary}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {new Date(err.timestamp).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          <AppVersionCard appTarget="admin" />

          {user?.roles.includes(RoleCode.SUPER_ADMIN) && (
            <Card className="p-5 flex flex-wrap items-center justify-between gap-3 border-[#D6A84B]/50">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Android APK Release Management (Super Admin)
                </h2>
                <p className="text-xs text-slate-600">
                  Publish, verify, or deactivate Member and Admin Android APK releases independently.
                </p>
              </div>
              <Link href="/admin/settings/app-releases">
                <Button variant="gold" size="sm" className="min-h-[44px]">
                  Manage APK Releases →
                </Button>
              </Link>
            </Card>
          )}

          <Card className="p-5 space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">Advanced System Parameters</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold mb-1">Setting Key *</label>
                <Input
                  placeholder="e.g., announcement_banner"
                  value={rawParamForm.key}
                  onChange={(e) => setRawParamForm({ ...rawParamForm, key: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">JSON Value *</label>
                <Input
                  value={rawParamForm.valueJson}
                  onChange={(e) => setRawParamForm({ ...rawParamForm, valueJson: e.target.value })}
                />
              </div>
              <ButtonLoader
                type="button"
                variant="primary"
                loading={saveConfigMutation.isPending}
                loadingText="Saving..."
                disabled={!rawParamForm.key.trim()}
                onClick={() => {
                  try {
                    const parsed = JSON.parse(rawParamForm.valueJson);
                    saveConfigMutation.mutate({
                      key: rawParamForm.key,
                      value: parsed,
                      description: rawParamForm.description,
                    });
                    setRawParamForm({ key: '', valueJson: '{}', description: '' });
                  } catch {
                    toast('Invalid JSON payload.', 'error');
                  }
                }}
              >
                Save Setting
              </ButtonLoader>
            </div>

            {settings && settings.length > 0 && (
              <div className="divide-y divide-slate-100 pt-2">
                {settings.map((s) => (
                  <div
                    key={s.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <div className="font-mono font-bold text-[#0F172A]">{s.key}</div>
                      {s.description && <div className="text-slate-500">{s.description}</div>}
                    </div>
                    <pre className="rounded bg-slate-100 px-2.5 py-1 text-[11px] text-[#0F172A] max-w-xs overflow-x-auto">
                      {typeof s.value === 'string' ? s.value : JSON.stringify(s.value)}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </PageLayout>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72" />}>
      <SettingsWorkspaceContent />
    </Suspense>
  );
}
