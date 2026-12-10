'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Download, History, ShieldCheck } from 'lucide-react';
import { PERMISSIONS, RoleCode } from '@babar/shared-types';
import { apiFetch, ApiError, API_BASE } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { Badge, Card, Skeleton } from '@/components/ui/primitives';

type BackupSummaryPayload = {
  generatedAt: string;
  counts: {
    users: number;
    members: number;
    cities: number;
    pages: number;
    announcements: number;
    banners: number;
    mediaAssets: number;
    systemSettings: number;
    siteSettings: number;
  };
  recentBackups: Array<{
    id: string;
    action: string;
    createdAt: string;
    actor?: { fullName: string; email: string } | null;
  }>;
};

export default function AdminBackupRecoveryPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const [downloading, setDownloading] = useState(false);

  const isSuperAdmin = Boolean(user?.roles.includes(RoleCode.SUPER_ADMIN));
  const hasPerm = hasAnyPermission(user, [PERMISSIONS.PLATFORM_MANAGE]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-backup-summary'],
    queryFn: () => apiFetch<BackupSummaryPayload>('/admin/backup/summary'),
    enabled: isSuperAdmin && hasPerm,
  });

  async function handleExportBackup() {
    if (downloading) return;
    setDownloading(true);
    try {
      const res = await fetch(`${API_BASE}/admin/backup/export`, {
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error(`Export failed with HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `babar-community-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast('Sanitized platform configuration & CMS backup downloaded.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-backup-summary'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Backup export failed', 'error');
    } finally {
      setDownloading(false);
    }
  }

  if (!isSuperAdmin || !hasPerm) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }
  if (isLoading) return <Skeleton className="h-72" />;
  if (isError) {
    return (
      <Card className="p-6 text-center space-y-3">
        <p className="text-sm text-[#991B1B]">Unable to load backup summary.</p>
        <button className="text-xs font-semibold underline" onClick={() => refetch()}>
          Retry
        </button>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Administration &amp; Security
          </span>
          <p className="text-sm text-[#475569]">
            Inspect live database inventory and export sanitized platform configuration, cities, RBAC roles, and CMS content snapshots.
          </p>
        </div>

        <ButtonLoader
          variant="gold"
          loading={downloading}
          loadingText="Exporting Snapshot..."
          onClick={handleExportBackup}
        >
          <Download className="h-4 w-4" />
          Download Sanitized Backup (JSON)
        </ButtonLoader>
      </div>

      <Card className="p-4 bg-[#FDFCF9] border border-[#e7e1d3] flex items-start gap-3 text-xs text-[#334155]">
        <ShieldCheck className="h-5 w-5 text-[#237A5B] shrink-0" />
        <span>
          <strong>Security Guarantee:</strong> Configuration backups automatically exclude password hashes, refresh session tokens, OTPs, and environment OAuth secrets. Every export is logged in Audit Logs.
        </span>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {Object.entries(data?.counts || {}).map(([key, count]) => (
          <Card key={key} className="p-4 border-l-4 border-[#101D35]">
            <div className="text-xs text-[#475569] capitalize">
              {key.replace(/([A-Z])/g, ' $1')}
            </div>
            <div className="text-2xl font-bold text-[#101D35] mt-1">{count}</div>
          </Card>
        ))}
      </div>

      <Card className="p-5 sm:p-6 space-y-3">
        <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2 border-b border-[#efeae0] pb-3">
          <History className="h-4 w-4 text-[#D6AA48]" />
          Recent Backup &amp; System Snapshot Events
        </h2>
        {!data?.recentBackups?.length ? (
          <p className="text-xs text-[#475569]">No snapshot events recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {data.recentBackups.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <Badge tone={b.action.includes('BACKUP') ? 'green' : 'navy'}>
                    {b.action}
                  </Badge>
                  <span className="ml-2 font-medium text-[#101D35]">
                    {b.actor?.fullName || 'Super Admin'}
                  </span>
                </div>
                <span className="text-[#475569]">
                  {new Date(b.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
