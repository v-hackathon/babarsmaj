'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ImagePlus, Search } from 'lucide-react';
import { CmsSeoConfig, PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { Button, Card, Input, Skeleton, Textarea } from '@/components/ui/primitives';

export default function AdminCmsSeoPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [PERMISSIONS.CMS_MANAGE]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-cms-seo'],
    queryFn: () => apiFetch<CmsSeoConfig>('/cms/admin/seo'),
    enabled: canManage,
  });

  const [cfg, setCfg] = useState<CmsSeoConfig>({
    defaultTitle: '',
    titleTemplate: '%s | Babar Community',
    defaultDescription: '',
    defaultKeywords: '',
    defaultOgImageUrl: '/images/babar-community-logo.jpg',
    robotsAllowIndex: true,
    canonicalBaseUrl: 'http://localhost:3000',
  });

  useEffect(() => {
    if (data) setCfg(data);
  }, [data]);

  async function uploadOgImg(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetScope', 'BANNER');
      fd.append('mediaKind', 'IMAGE');
      fd.append('titleEn', 'Default Social OG Image');
      const uploaded = await uploadWithProgress<{ signedUrl: string }>('/cms/admin/upload', fd, {
        fileName: file.name,
        fileSize: file.size,
        label: 'Uploading social sharing image',
      }).promise;
      setCfg((p) => ({ ...p, defaultOgImageUrl: uploaded.signedUrl }));
      toast('Social sharing image uploaded.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    }
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<CmsSeoConfig>('/cms/admin/seo', {
        method: 'PUT',
        body: JSON.stringify(cfg),
      }),
    onSuccess: async () => {
      toast('Global SEO settings saved.', 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-cms-seo'] }),
        qc.invalidateQueries({ queryKey: ['site-config'] }),
      ]);
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Save failed', 'error'),
  });

  if (!canManage) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }
  if (isLoading) return <Skeleton className="h-72" />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Content &amp; Website
          </span>
          <p className="text-sm text-[#475569]">
            Configure default search titles, meta descriptions, keywords, OpenGraph social sharing image, canonical domain, and indexing policy.
          </p>
        </div>

        <Link href="/admin/cms/pages">
          <Button size="sm" variant="outline">
            Per-Page Slug &amp; SEO Overrides →
          </Button>
        </Link>
      </div>

      <Card className="p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Default Page Title
            </label>
            <Input
              value={cfg.defaultTitle}
              onChange={(e) => setCfg({ ...cfg, defaultTitle: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Title Template
            </label>
            <Input
              value={cfg.titleTemplate}
              onChange={(e) => setCfg({ ...cfg, titleTemplate: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#101D35] mb-1">
            Default Meta Description
          </label>
          <Textarea
            rows={2}
            value={cfg.defaultDescription}
            onChange={(e) => setCfg({ ...cfg, defaultDescription: e.target.value })}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#101D35] mb-1">
            Keywords (comma separated)
          </label>
          <Input
            value={cfg.defaultKeywords}
            onChange={(e) => setCfg({ ...cfg, defaultKeywords: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Default Social Sharing (OG) Image URL
            </label>
            <div className="flex gap-2">
              <Input
                value={cfg.defaultOgImageUrl}
                onChange={(e) => setCfg({ ...cfg, defaultOgImageUrl: e.target.value })}
              />
              <label className="inline-flex items-center gap-1 rounded-lg border border-[#d6cfc0] bg-[#FDFCF9] px-3 py-2 text-xs font-semibold cursor-pointer shrink-0">
                <ImagePlus className="h-3.5 w-3.5 text-[#D6AA48]" />
                Upload
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={uploadOgImg}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Canonical Website URL
            </label>
            <Input
              value={cfg.canonicalBaseUrl}
              onChange={(e) => setCfg({ ...cfg, canonicalBaseUrl: e.target.value })}
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-[#101D35] cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.robotsAllowIndex}
            onChange={(e) => setCfg({ ...cfg, robotsAllowIndex: e.target.checked })}
          />
          Allow Search Engines to Index Public Pages (robots index, follow)
        </label>

        <div className="flex justify-end pt-2 border-t border-[#efeae0]">
          <ButtonLoader
            variant="gold"
            loading={saveMutation.isPending}
            loadingText="Saving SEO..."
            onClick={() => saveMutation.mutate()}
          >
            <CheckCircle2 className="h-4 w-4" />
            Save SEO Settings
          </ButtonLoader>
        </div>
      </Card>
    </div>
  );
}
