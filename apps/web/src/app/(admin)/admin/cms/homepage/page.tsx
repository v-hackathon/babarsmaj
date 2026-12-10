'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ExternalLink,
  Home,
  ImagePlus,
  Plus,
  Trash2,
} from 'lucide-react';
import { CmsHomepageConfig, ContentStatus, PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { Badge, Button, Card, Input, Skeleton, Textarea } from '@/components/ui/primitives';

type HomepageAdminPayload = {
  config: CmsHomepageConfig;
  banners: Array<{
    id: string;
    key: string;
    sectionType: string;
    titleEn: string;
    subtitleEn: string;
    ctaLabelEn: string | null;
    ctaUrl: string | null;
    imageKey: string | null;
    sortOrder: number;
    status: ContentStatus;
  }>;
  isGlobalAdmin: boolean;
};

export default function AdminCmsHomepagePage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [PERMISSIONS.CMS_MANAGE]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-cms-homepage'],
    queryFn: () => apiFetch<HomepageAdminPayload>('/cms/admin/homepage'),
    enabled: canManage,
  });

  const [cfg, setCfg] = useState<CmsHomepageConfig>({
    heroBadge: '',
    heroHeadline: '',
    heroSubheadline: '',
    heroImageUrl: '',
    primaryCtaLabel: '',
    primaryCtaUrl: '/register',
    secondaryCtaLabel: '',
    secondaryCtaUrl: '/about',
    introTitle: '',
    introDescription: '',
    introImageUrl: '',
    featuredTitle: '',
    featuredSubtitle: '',
    ctaBannerTitle: '',
    ctaBannerDescription: '',
    ctaBannerButtonLabel: '',
    ctaBannerButtonUrl: '/register',
    showFeaturedAnnouncements: true,
    showCommunityStats: true,
  });

  const [bannerForm, setBannerForm] = useState({
    titleEn: '',
    subtitleEn: '',
    ctaLabelEn: 'Learn More',
    ctaUrl: '/events',
    imageKey: '',
    sortOrder: 1,
    status: ContentStatus.PUBLISHED,
  });

  useEffect(() => {
    if (data?.config) setCfg(data.config);
  }, [data?.config]);

  async function uploadBannerImg(
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'hero' | 'intro' | 'banner',
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetScope', 'BANNER');
      fd.append('mediaKind', 'BANNER');
      fd.append('titleEn', file.name);
      const uploaded = await uploadWithProgress<{ signedUrl: string }>('/cms/admin/upload', fd, {
        fileName: file.name,
        fileSize: file.size,
        label: 'Uploading homepage image',
      }).promise;
      if (target === 'hero') setCfg((p) => ({ ...p, heroImageUrl: uploaded.signedUrl }));
      if (target === 'intro') setCfg((p) => ({ ...p, introImageUrl: uploaded.signedUrl }));
      if (target === 'banner') setBannerForm((p) => ({ ...p, imageKey: uploaded.signedUrl }));
      toast('Image uploaded successfully.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    }
  }

  const saveCfgMutation = useMutation({
    mutationFn: () =>
      apiFetch<CmsHomepageConfig>('/cms/admin/homepage', {
        method: 'PUT',
        body: JSON.stringify(cfg),
      }),
    onSuccess: async () => {
      toast('Homepage content configuration saved.', 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-cms-homepage'] }),
        qc.invalidateQueries({ queryKey: ['homepage'] }),
      ]);
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Save failed', 'error'),
  });

  const createBannerMutation = useMutation({
    mutationFn: () =>
      apiFetch('/cms/admin/banners', {
        method: 'POST',
        body: JSON.stringify(bannerForm),
      }),
    onSuccess: () => {
      toast('Homepage banner saved.', 'success');
      setBannerForm({
        titleEn: '',
        subtitleEn: '',
        ctaLabelEn: 'Learn More',
        ctaUrl: '/events',
        imageKey: '',
        sortOrder: 1,
        status: ContentStatus.PUBLISHED,
      });
      qc.invalidateQueries({ queryKey: ['admin-cms-homepage'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Banner save failed', 'error'),
  });

  const deleteBannerMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/cms/admin/banners/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Banner removed.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-cms-homepage'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Delete failed', 'error'),
  });

  if (!canManage) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }
  if (isLoading) return <Skeleton className="h-96" />;

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Content &amp; Website
          </span>
          <p className="text-sm text-[#475569]">
            Customize hero banners, headlines, introduction section, featured announcements, statistics toggles, imagery, and CTA buttons without editing code.
          </p>
        </div>

        <Link href="/" target="_blank" className="shrink-0">
          <Button size="sm" variant="outline">
            <ExternalLink className="h-4 w-4" />
            Preview Live Homepage
          </Button>
        </Link>
      </div>

      {/* Hero & Introduction Settings */}
      <Card className="p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-bold text-[#101D35] border-b border-[#efeae0] pb-3">
          Hero Section &amp; Call-to-Action Buttons
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">Hero Badge</label>
            <Input
              value={cfg.heroBadge}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, heroBadge: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Hero Headline *
            </label>
            <Input
              value={cfg.heroHeadline}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, heroHeadline: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Hero Subheadline
            </label>
            <Textarea
              rows={2}
              value={cfg.heroSubheadline}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, heroSubheadline: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Hero Headline (Gujarati - Optional)
            </label>
            <Input
              value={cfg.heroHeadlineGu || ''}
              disabled={!data?.isGlobalAdmin}
              placeholder="Optional Gujarati headline override"
              onChange={(e) => setCfg({ ...cfg, heroHeadlineGu: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Hero Headline (Hindi - Optional)
            </label>
            <Input
              value={cfg.heroHeadlineHi || ''}
              disabled={!data?.isGlobalAdmin}
              placeholder="Optional Hindi headline override"
              onChange={(e) => setCfg({ ...cfg, heroHeadlineHi: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Primary CTA Label
            </label>
            <Input
              value={cfg.primaryCtaLabel}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, primaryCtaLabel: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Primary CTA URL
            </label>
            <Input
              value={cfg.primaryCtaUrl}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, primaryCtaUrl: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Secondary CTA Label
            </label>
            <Input
              value={cfg.secondaryCtaLabel}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, secondaryCtaLabel: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Secondary CTA URL
            </label>
            <Input
              value={cfg.secondaryCtaUrl}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, secondaryCtaUrl: e.target.value })}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6cfc0] bg-[#FDFCF9] px-3 py-1.5 text-xs font-semibold text-[#101D35] cursor-pointer">
            <ImagePlus className="h-3.5 w-3.5 text-[#D6AA48]" />
            Upload Custom Hero Image
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => uploadBannerImg(e, 'hero')}
            />
          </label>
          {cfg.heroImageUrl && (
            <span className="text-xs text-[#237A5B] font-semibold">Custom hero image set</span>
          )}
        </div>

        <h2 className="text-base font-bold text-[#101D35] border-b border-[#efeae0] pb-2 pt-3">
          Introduction, Announcements &amp; Visibility Toggles
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Introduction Heading
            </label>
            <Input
              value={cfg.introTitle}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, introTitle: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Featured Section Title
            </label>
            <Input
              value={cfg.featuredTitle}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, featuredTitle: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Introduction Description
            </label>
            <Textarea
              rows={2}
              value={cfg.introDescription}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, introDescription: e.target.value })}
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#101D35]">
            <input
              type="checkbox"
              checked={cfg.showFeaturedAnnouncements}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, showFeaturedAnnouncements: e.target.checked })}
            />
            Display Featured Community Announcements on Homepage
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#101D35]">
            <input
              type="checkbox"
              checked={cfg.showCommunityStats}
              disabled={!data?.isGlobalAdmin}
              onChange={(e) => setCfg({ ...cfg, showCommunityStats: e.target.checked })}
            />
            Display Live Database Community Statistics
          </label>
        </div>

        {data?.isGlobalAdmin && (
          <div className="flex justify-end pt-2 border-t border-[#efeae0]">
            <ButtonLoader
              variant="gold"
              loading={saveCfgMutation.isPending}
              loadingText="Saving Homepage..."
              onClick={() => saveCfgMutation.mutate()}
            >
              <CheckCircle2 className="h-4 w-4" />
              Save Homepage Configuration
            </ButtonLoader>
          </div>
        )}
      </Card>

      {/* Banners Manager */}
      <Card className="p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[#101D35]">
          Promotional Hero &amp; Announcement Banners ({data?.banners?.length ?? 0})
        </h2>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createBannerMutation.mutate();
          }}
          className="grid grid-cols-1 md:grid-cols-4 gap-3 rounded-xl bg-[#FDFCF9] border border-[#efeae0] p-4 items-end"
        >
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold mb-1">Banner Title *</label>
            <Input
              required
              value={bannerForm.titleEn}
              onChange={(e) => setBannerForm({ ...bannerForm, titleEn: e.target.value })}
              placeholder="e.g. Annual Education Merit Scholarships Open"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">CTA URL</label>
            <Input
              value={bannerForm.ctaUrl}
              onChange={(e) => setBannerForm({ ...bannerForm, ctaUrl: e.target.value })}
            />
          </div>
          <ButtonLoader
            type="submit"
            variant="gold"
            loading={createBannerMutation.isPending}
          >
            <Plus className="h-4 w-4" />
            Add Banner
          </ButtonLoader>
          <div className="md:col-span-4">
            <Input
              value={bannerForm.subtitleEn}
              onChange={(e) => setBannerForm({ ...bannerForm, subtitleEn: e.target.value })}
              placeholder="Banner subtitle / details..."
            />
          </div>
        </form>

        <div className="space-y-2">
          {(data?.banners || []).map((b) => (
            <div
              key={b.id}
              className="rounded-xl border border-[#efeae0] bg-white p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-[#101D35]">{b.titleEn}</span>
                  <Badge tone={b.status === ContentStatus.PUBLISHED ? 'green' : 'slate'}>
                    {b.status}
                  </Badge>
                </div>
                <p className="text-xs text-[#475569]">{b.subtitleEn || b.ctaUrl}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => deleteBannerMutation.mutate(b.id)}
              >
                <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
              </Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
