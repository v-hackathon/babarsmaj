'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, PlusCircle, ShieldCheck, Smartphone } from 'lucide-react';
import { AppReleaseSummary, AppTarget, RoleCode } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { PageLayout } from '@/components/admin/layout/PageLayout';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, DashboardSkeleton, ErrorState } from '@/components/loading';

export default function AdminAppReleasesPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const isSuperAdmin = Boolean(user?.roles?.includes(RoleCode.SUPER_ADMIN));

  const [form, setForm] = useState({
    appTarget: AppTarget.MEMBER_ANDROID,
    packageId: 'org.babarcommunity.member',
    versionName: '1.0.1',
    versionCode: '2',
    minSupportedVersionCode: '1',
    isMandatory: false,
    releaseNotesEn: '',
    releaseNotesGu: '',
    releaseNotesHi: '',
    apkUrl: '',
    sha256Checksum: '',
    signingCertSha256: '',
  });

  const { data: releases, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-app-releases'],
    queryFn: () => apiFetch<AppReleaseSummary[]>('/admin/app-releases'),
    enabled: isSuperAdmin,
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      apiFetch<AppReleaseSummary>('/admin/app-releases', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          versionCode: Number(form.versionCode),
          minSupportedVersionCode: Number(form.minSupportedVersionCode),
          releaseNotesGu: form.releaseNotesGu || undefined,
          releaseNotesHi: form.releaseNotesHi || undefined,
        }),
      }),
    onSuccess: () => {
      toast('Android APK release published.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-app-releases'] });
    },
    onError: (err) => {
      toast(
        err instanceof ApiError ? err.message : 'Unable to publish release.',
        'error',
      );
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/app-releases/${id}/deactivate`, { method: 'PATCH' }),
    onSuccess: () => {
      toast('Release deactivated cleanly.', 'info');
      qc.invalidateQueries({ queryKey: ['admin-app-releases'] });
    },
    onError: (err) => {
      toast(err instanceof ApiError ? err.message : 'Action failed.', 'error');
    },
  });

  if (!isSuperAdmin) {
    return (
      <AdminErrorView descriptor={ERROR_CATALOG['unauthorized-admin-access']} />
    );
  }

  return (
    <PageLayout
      title="Android APK Releases (Super Admin)"
      description="Publish and control independent release channels for Babar Community Member and Admin Android apps."
    >
      <div className="space-y-6">
        <Card className="p-5 sm:p-6 space-y-4 border-[#D6A84B]/60">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-[#28745B]" />
            <span>Publish New Android Release</span>
          </h2>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              publishMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">App Channel *</label>
                <Select
                  value={form.appTarget}
                  onChange={(e) => {
                    const nextTarget = e.target.value as AppTarget;
                    setForm((prev) => ({
                      ...prev,
                      appTarget: nextTarget,
                      packageId:
                        nextTarget === AppTarget.ADMIN_ANDROID
                          ? 'org.babarcommunity.admin'
                          : 'org.babarcommunity.member',
                    }));
                  }}
                >
                  <option value={AppTarget.MEMBER_ANDROID}>Member App (org.babarcommunity.member)</option>
                  <option value={AppTarget.ADMIN_ANDROID}>Admin App (org.babarcommunity.admin)</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Package ID *</label>
                <Input value={form.packageId} readOnly className="bg-slate-50 font-mono text-xs" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Version Name *</label>
                <Input
                  required
                  value={form.versionName}
                  onChange={(e) => setForm({ ...form, versionName: e.target.value })}
                  placeholder="1.0.1"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Version Code *</label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={form.versionCode}
                  onChange={(e) => setForm({ ...form, versionCode: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Min Supported Version Code *</label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={form.minSupportedVersionCode}
                  onChange={(e) =>
                    setForm({ ...form, minSupportedVersionCode: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">HTTPS APK Download URL *</label>
                <Input
                  type="url"
                  required
                  value={form.apkUrl}
                  onChange={(e) => setForm({ ...form, apkUrl: e.target.value })}
                  placeholder="https://releases.babarcommunity.org/member-1.0.1.apk"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">APK File SHA-256 Checksum (64 hex) *</label>
                <Input
                  required
                  value={form.sha256Checksum}
                  onChange={(e) => setForm({ ...form, sha256Checksum: e.target.value })}
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Signing Certificate SHA-256 Fingerprint *
              </label>
              <Input
                required
                value={form.signingCertSha256}
                onChange={(e) => setForm({ ...form, signingCertSha256: e.target.value })}
                placeholder="AA:BB:CC:..."
                className="font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Release Notes (English) *</label>
                <Textarea
                  rows={2}
                  required
                  value={form.releaseNotesEn}
                  onChange={(e) => setForm({ ...form, releaseNotesEn: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Release Notes (Gujarati)</label>
                <Textarea
                  rows={2}
                  value={form.releaseNotesGu}
                  onChange={(e) => setForm({ ...form, releaseNotesGu: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Release Notes (Hindi)</label>
                <Textarea
                  rows={2}
                  value={form.releaseNotesHi}
                  onChange={(e) => setForm({ ...form, releaseNotesHi: e.target.value })}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  checked={form.isMandatory}
                  onChange={(e) => setForm({ ...form, isMandatory: e.target.checked })}
                  className="h-4 w-4 accent-[#101D35]"
                />
                <span>Mark as Mandatory Security Update</span>
              </label>

              <ButtonLoader
                type="submit"
                variant="gold"
                loading={publishMutation.isPending}
                loadingText="Publishing..."
                className="min-h-[44px]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Publish Release</span>
              </ButtonLoader>
            </div>
          </form>
        </Card>

        {isLoading ? (
          <DashboardSkeleton />
        ) : isError ? (
          <ErrorState title="Unable to load releases" onRetry={() => refetch()} />
        ) : (
          <Card className="p-5 space-y-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-[#101D35]" />
              <span>Published Android Releases</span>
            </h2>
            {!releases?.length ? (
              <p className="text-sm text-[#475569]">No Android APK releases published yet.</p>
            ) : (
              <div className="space-y-3">
                {releases.map((rel) => (
                  <div
                    key={rel.id}
                    className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="navy">{rel.appTarget}</Badge>
                        <span className="font-bold text-[#101D35]">
                          v{rel.versionName} (code {rel.versionCode})
                        </span>
                        {rel.isMandatory && <Badge tone="red">Mandatory</Badge>}
                        <Badge tone={rel.isActive ? 'green' : 'slate'}>
                          {rel.isActive ? 'ACTIVE' : 'INACTIVE'}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#475569]">{rel.releaseNotesEn}</p>
                      <p className="text-[11px] font-mono text-[#475569] truncate">
                        {rel.packageId} • min: {rel.minSupportedVersionCode}
                      </p>
                    </div>
                    {rel.isActive && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => deactivateMutation.mutate(rel.id)}
                        disabled={deactivateMutation.isPending}
                        className="min-h-[40px]"
                      >
                        <Ban className="h-3.5 w-3.5" /> Deactivate
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    </PageLayout>
  );
}
