'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
  Upload,
  Wrench,
} from 'lucide-react';
import { MaintenanceConfig, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { Badge, Button, Card, Input, Select, Skeleton, Textarea } from '@/components/ui/primitives';

type AuditEntry = {
  id: string;
  action: string;
  createdAt: string;
  actor?: { fullName: string; email: string } | null;
  metadata?: Record<string, unknown> | null;
};

const ILLUSTRATION_OPTIONS: Array<{
  value: MaintenanceConfig['illustrationStyle'];
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'wrench', label: 'Scheduled Engineering Tools', icon: Wrench },
  { value: 'upgrade', label: 'Platform System Upgrade', icon: Sparkles },
  { value: 'shield', label: 'Security & Integrity Check', icon: ShieldCheck },
  { value: 'clock', label: 'Timed Maintenance Window', icon: Clock },
  { value: 'custom', label: 'Custom Uploaded Illustration', icon: ImageIcon },
];

export default function AdminMaintenanceModePage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const canManage = hasAnyPermission(user, [
    PERMISSIONS.SETTINGS_MANAGE,
    PERMISSIONS.CMS_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);

  const canModify = Boolean(
    user?.roles.includes(RoleCode.SUPER_ADMIN) ||
      user?.roles.includes(RoleCode.MAIN_ADMIN) ||
      user?.permissions.includes(PERMISSIONS.SETTINGS_MANAGE),
  );

  const { data: config, isLoading } = useQuery({
    queryKey: ['admin-maintenance'],
    queryFn: () => apiFetch<MaintenanceConfig>('/admin/maintenance'),
    enabled: canManage,
  });

  const { data: logsData } = useQuery({
    queryKey: ['maintenance-audit-logs'],
    queryFn: () =>
      apiFetch<{ items: AuditEntry[] }>('/admin/audit-logs?action=MAINTENANCE_MODE&limit=10'),
    enabled: canManage,
  });

  const [form, setForm] = useState({
    enabled: false,
    heading: 'Platform Under Scheduled Maintenance',
    announcement: '',
    illustrationStyle: 'wrench' as MaintenanceConfig['illustrationStyle'],
    illustrationUrl: '',
    expectedCompletionAt: '',
    contactEmail: '',
    contactPhone: '',
    contactNote: '',
    showSocialLinks: true,
  });
  const [uploadingImage, setUploadingImage] = useState(false);

  useEffect(() => {
    if (!config) return;
    setForm({
      enabled: Boolean(config.enabled),
      heading: config.heading || 'Platform Under Scheduled Maintenance',
      announcement: config.announcement || '',
      illustrationStyle: config.illustrationStyle || 'wrench',
      illustrationUrl: config.illustrationUrl || '',
      expectedCompletionAt: config.expectedCompletionAt
        ? config.expectedCompletionAt.slice(0, 16)
        : '',
      contactEmail: config.contactEmail || '',
      contactPhone: config.contactPhone || '',
      contactNote: config.contactNote || '',
      showSocialLinks: config.showSocialLinks !== undefined ? config.showSocialLinks : true,
    });
  }, [config]);

  const saveMutation = useMutation({
    mutationFn: (overrideEnabled?: boolean) =>
      apiFetch<MaintenanceConfig>('/admin/maintenance', {
        method: 'PATCH',
        body: JSON.stringify({
          enabled: overrideEnabled !== undefined ? overrideEnabled : form.enabled,
          heading: form.heading,
          announcement: form.announcement,
          illustrationStyle: form.illustrationStyle,
          illustrationUrl: form.illustrationUrl || null,
          expectedCompletionAt: form.expectedCompletionAt || null,
          contactEmail: form.contactEmail || null,
          contactPhone: form.contactPhone || null,
          contactNote: form.contactNote || null,
          showSocialLinks: form.showSocialLinks,
        }),
      }),
    onSuccess: async (res) => {
      toast(
        res.enabled
          ? 'Maintenance Mode enabled. Public visitors see HTTP 503 maintenance screen.'
          : 'Maintenance Mode disabled. Public website is live.',
        res.enabled ? 'info' : 'success',
      );
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-maintenance'] }),
        qc.invalidateQueries({ queryKey: ['maintenance-audit-logs'] }),
        qc.invalidateQueries({ queryKey: ['admin-settings'] }),
      ]);
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Failed to save maintenance settings', 'error'),
  });

  async function handleUploadIllustration(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetScope', 'BANNER');
      fd.append('mediaKind', 'BANNER');
      fd.append('titleEn', `Maintenance Illustration — ${file.name}`);
      const uploaded = await uploadWithProgress<{ signedUrl: string }>('/cms/admin/upload', fd, {
        fileName: file.name,
        fileSize: file.size,
        label: 'Uploading illustration',
      }).promise;
      setForm((prev) => ({
        ...prev,
        illustrationStyle: 'custom',
        illustrationUrl: uploaded.signedUrl,
      }));
      toast('Maintenance illustration uploaded. Click Save & Publish to apply.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Illustration upload failed', 'error');
    } finally {
      setUploadingImage(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  if (!canManage) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }

  if (isLoading) return <Skeleton className="h-80" />;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Content &amp; Website • Platform Availability
          </span>
          <p className="text-sm text-[#475569]">
            Control site-wide maintenance schedules, HTTP 503 responses for public pages, reopening ETA, contact support details, and instant Admin preview.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Badge tone={config?.enabled ? 'red' : 'green'}>
            {config?.enabled ? 'Maintenance Active (HTTP 503)' : 'Website Live • Online'}
          </Badge>
          <Link href="/maintenance" target="_blank" prefetch={false}>
            <Button size="sm" variant="outline">
              <ExternalLink className="h-4 w-4" />
              Preview Maintenance Page
            </Button>
          </Link>
        </div>
      </div>

      <Card className="p-5 sm:p-6 space-y-5 border-2 border-[#D6AA48]/50">
        {/* Enable/Disable Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#FDFCF9] border border-[#efeae0] p-4">
          <div className="space-y-0.5">
            <div className="text-base font-bold text-[#101D35]">
              Public Website Maintenance Gate
            </div>
            <p className="text-xs text-[#475569]">
              When enabled, public pages &amp; APIs return HTTP 503 Maintenance while Super Admin, authorized admins, and login/auth routes remain accessible.
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 text-sm font-bold text-[#101D35] cursor-pointer">
            <input
              type="checkbox"
              checked={form.enabled}
              disabled={!canModify}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              className="h-5 w-5 accent-[#D6AA48]"
            />
            Enable Maintenance Mode
          </label>
        </div>

        {/* Heading & Description */}
        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Custom Maintenance Heading *
            </label>
            <Input
              value={form.heading}
              disabled={!canModify}
              onChange={(e) => setForm({ ...form, heading: e.target.value })}
              placeholder="Platform Under Scheduled Maintenance"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Custom Description / Notice Message *
            </label>
            <Textarea
              rows={3}
              value={form.announcement}
              disabled={!canModify}
              onChange={(e) => setForm({ ...form, announcement: e.target.value })}
              placeholder="Explain what is being upgraded and when services will resume..."
            />
          </div>
        </div>

        {/* Illustration + Reopening ETA */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#101D35]">
              Maintenance Illustration
            </label>
            <Select
              value={form.illustrationStyle}
              disabled={!canModify}
              onChange={(e) =>
                setForm({
                  ...form,
                  illustrationStyle: e.target.value as MaintenanceConfig['illustrationStyle'],
                })
              }
            >
              {ILLUSTRATION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleUploadIllustration}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canModify || uploadingImage}
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingImage ? 'Uploading...' : 'Upload Custom Illustration'}
              </Button>
              {form.illustrationUrl && (
                <span className="text-[11px] text-[#237A5B] font-semibold">
                  Custom image ready
                </span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Estimated Reopening Date &amp; Time
            </label>
            <Input
              type="datetime-local"
              value={form.expectedCompletionAt}
              disabled={!canModify}
              onChange={(e) => setForm({ ...form, expectedCompletionAt: e.target.value })}
            />
            {config?.updatedAt && (
              <p className="text-[11px] text-[#475569] mt-2">
                Last saved {new Date(config.updatedAt).toLocaleString('en-IN')}{' '}
                {config.updatedByName ? `by ${config.updatedByName}` : ''}
              </p>
            )}
          </div>
        </div>

        {/* Contact Information & Social Links Toggle */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[#efeae0] pt-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Support Email
            </label>
            <Input
              type="email"
              value={form.contactEmail}
              disabled={!canModify}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              placeholder="support@babarcommunity.org"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Support Helpline / Phone
            </label>
            <Input
              value={form.contactPhone}
              disabled={!canModify}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              placeholder="+91 281 000 0000"
            />
          </div>
          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#101D35] cursor-pointer">
              <input
                type="checkbox"
                checked={form.showSocialLinks}
                disabled={!canModify}
                onChange={(e) => setForm({ ...form, showSocialLinks: e.target.checked })}
                className="h-4 w-4 accent-[#D6AA48]"
              />
              Show Social Media Links on Maintenance Page
            </label>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#101D35] mb-1">
            Additional Contact Note
          </label>
          <Input
            value={form.contactNote}
            disabled={!canModify}
            onChange={(e) => setForm({ ...form, contactNote: e.target.value })}
            placeholder="For urgent community welfare or emergency blood requests, contact our helpline."
          />
        </div>

        <div className="flex flex-wrap justify-between items-center gap-3 pt-2 border-t border-[#efeae0]">
          <Link href="/maintenance" target="_blank" prefetch={false}>
            <Button type="button" variant="outline" size="sm">
              <ExternalLink className="h-4 w-4" />
              Preview Live Page
            </Button>
          </Link>

          <div className="flex flex-wrap gap-2">
            {config?.enabled && (
              <Button
                type="button"
                variant="outline"
                disabled={saveMutation.isPending || !canModify}
                onClick={() => {
                  setForm((prev) => ({ ...prev, enabled: false }));
                  saveMutation.mutate(false);
                }}
              >
                <CheckCircle2 className="h-4 w-4 text-[#237A5B]" />
                Disable Maintenance Mode Now
              </Button>
            )}
            <ButtonLoader
              type="button"
              variant="gold"
              loading={saveMutation.isPending}
              loadingText="Saving & Publishing..."
              disabled={!canModify}
              onClick={() => saveMutation.mutate(undefined)}
            >
              Save &amp; Publish Maintenance Settings
            </ButtonLoader>
          </div>
        </div>
      </Card>

      {/* Maintenance Change Audit Log */}
      <Card className="p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
            <History className="h-4 w-4 text-[#D6AA48]" />
            Maintenance Mode Audit History
          </h2>
          <Link href="/admin/audit-logs">
            <Button size="sm" variant="outline">
              All Audit Logs
            </Button>
          </Link>
        </div>
        {!logsData?.items?.length ? (
          <p className="text-xs text-[#475569]">No maintenance mode changes logged yet.</p>
        ) : (
          <div className="space-y-2">
            {logsData.items.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <Badge tone={log.action.includes('ENABLED') ? 'red' : 'green'}>
                    {log.action}
                  </Badge>
                  <span className="ml-2 font-medium text-[#101D35]">
                    {log.actor?.fullName || 'Super Admin'}
                  </span>
                </div>
                <span className="text-[#475569]">
                  {new Date(log.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
