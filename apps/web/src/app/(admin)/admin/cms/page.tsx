'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Compass,
  FileText,
  Globe,
  History,
  Home,
  Images,
  LayoutTemplate,
  Megaphone,
  Search,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { CmsWorkflowConfig, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import { Badge, Button, Card, Skeleton } from '@/components/ui/primitives';

type DashboardPayload = {
  isGlobalAdmin: boolean;
  allowedCityIds: string[];
  cities: Array<{ id: string; code: string; name: string }>;
  stats: {
    totalPages: number;
    publishedPages: number;
    draftPages: number;
    reviewPages: number;
    approvedPages: number;
    totalNews: number;
    publishedNews: number;
    mediaCount: number;
    bannersCount: number;
  };
  workflow: CmsWorkflowConfig;
  recentRevisions: Array<{
    id: string;
    entityType: string;
    entityId: string;
    title: string;
    status: string;
    version: number;
    changeNote: string | null;
    actorName: string | null;
    createdAt: string;
  }>;
};

const CMS_MODULES = [
  {
    href: '/admin/cms/pages',
    title: 'Pages Manager',
    desc: 'Edit About Us, History, Contact, Privacy, Terms, Rules, FAQ & Custom Pages.',
    icon: FileText,
  },
  {
    href: '/admin/cms/homepage',
    title: 'Homepage Manager',
    desc: 'Hero banners, headlines, intro section, stats visibility & CTAs.',
    icon: Home,
  },
  {
    href: '/admin/cms/leadership',
    title: 'Leadership Profiles',
    desc: 'Manage verified Samaj office bearers, photos, bios & publishing.',
    icon: Users,
  },
  {
    href: '/admin/cms/news',
    title: 'News & Announcements',
    desc: 'City-scoped news, announcements, articles, stories, updates & notices.',
    icon: Megaphone,
  },
  {
    href: '/admin/cms/media',
    title: 'Gallery & Media Library',
    desc: 'Images, videos, gallery, documents, PDFs, banners & official logos.',
    icon: Images,
  },
  {
    href: '/admin/cms/navigation',
    title: 'Navigation Manager',
    desc: 'Top announcement strip and dynamic website header menu links.',
    icon: Compass,
  },
  {
    href: '/admin/cms/footer',
    title: 'Footer Manager',
    desc: 'Footer description, contact details, useful links, social links & copyright.',
    icon: LayoutTemplate,
  },
  {
    href: '/admin/cms/seo',
    title: 'SEO Settings',
    desc: 'Meta titles, descriptions, keywords, social OG image & search indexing.',
    icon: Search,
  },
  {
    href: '/admin/cms/maintenance',
    title: 'Maintenance Mode',
    desc: 'Scheduled maintenance gate (HTTP 503), custom notice & ETA.',
    icon: Wrench,
  },
];

export default function AdminCmsDashboardPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();

  const canAccess = hasAnyPermission(user, [
    PERMISSIONS.CMS_MANAGE,
    PERMISSIONS.ANNOUNCEMENTS_MANAGE,
    PERMISSIONS.GALLERY_MANAGE,
  ]);
  const isSuperOrMain = Boolean(
    user?.roles.includes(RoleCode.SUPER_ADMIN) || user?.roles.includes(RoleCode.MAIN_ADMIN),
  );

  const { data, isLoading } = useQuery({
    queryKey: ['admin-cms-dashboard'],
    queryFn: () => apiFetch<DashboardPayload>('/cms/admin/dashboard'),
    enabled: canAccess,
  });

  const [workflow, setWorkflow] = useState<CmsWorkflowConfig>({
    requireReviewBeforePublish: false,
    allowCityAdminsPublishOwnCity: true,
    approverRoles: ['SUPER_ADMIN', 'MAIN_ADMIN', 'CITY_ADMIN'],
    publisherRoles: ['SUPER_ADMIN', 'MAIN_ADMIN', 'CITY_ADMIN'],
  });

  useEffect(() => {
    if (data?.workflow) setWorkflow(data.workflow);
  }, [data?.workflow]);

  const saveWorkflowMutation = useMutation({
    mutationFn: () =>
      apiFetch<CmsWorkflowConfig>('/cms/admin/workflow', {
        method: 'PUT',
        body: JSON.stringify(workflow),
      }),
    onSuccess: () => {
      toast('Publishing workflow policy saved.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-cms-dashboard'] });
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Failed to update workflow policy', 'error'),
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
            Content &amp; Website • Centralized CMS
          </span>
          <p className="text-sm text-[#475569]">
            Manage website pages, homepage sections, city-scoped news &amp; announcements, media/PDF library, footer, navigation, SEO, and publishing workflows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Badge tone={data?.isGlobalAdmin ? 'gold' : 'green'}>
            {data?.isGlobalAdmin
              ? 'Global CMS Access (All Cities)'
              : `City Scope: ${data?.cities.map((c) => c.name).join(', ') || 'Assigned City'}`}
          </Badge>
          <Link href="/" target="_blank" prefetch={false}>
            <Button size="sm" variant="outline">
              <Globe className="h-4 w-4" />
              View Live Website
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <Card className="p-4 border-l-4 border-[#101D35]">
          <div className="text-xs text-[#475569]">Website Pages</div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {data?.stats.totalPages ?? 0}
          </div>
          <div className="text-[11px] text-[#237A5B] mt-0.5">
            {data?.stats.publishedPages ?? 0} published
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-amber-500">
          <div className="text-xs text-[#475569]">Draft / In Review</div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {(data?.stats.draftPages ?? 0) + (data?.stats.reviewPages ?? 0)}
          </div>
          <div className="text-[11px] text-[#475569] mt-0.5">
            {data?.stats.approvedPages ?? 0} approved awaiting publish
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-[#D6AA48]">
          <div className="text-xs text-[#475569]">News &amp; Updates</div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {data?.stats.totalNews ?? 0}
          </div>
          <div className="text-[11px] text-[#237A5B] mt-0.5">
            {data?.stats.publishedNews ?? 0} live
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-[#237A5B]">
          <div className="text-xs text-[#475569]">Media &amp; PDF Assets</div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {data?.stats.mediaCount ?? 0}
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-slate-500">
          <div className="text-xs text-[#475569]">Hero Banners</div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {data?.stats.bannersCount ?? 0}
          </div>
        </Card>
      </div>

      {/* CMS Modules Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {CMS_MODULES.map((m) => {
          const Icon = m.icon;
          return (
            <Link key={m.href} href={m.href}>
              <Card className="p-4 h-full hover:border-[#D6AA48] transition-colors flex flex-col justify-between gap-3">
                <div>
                  <div className="h-9 w-9 rounded-xl bg-[#111D35] text-[#D6AA48] flex items-center justify-center mb-2.5">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="text-sm font-bold text-[#101D35]">{m.title}</div>
                  <p className="text-xs text-[#475569] mt-1 leading-relaxed">{m.desc}</p>
                </div>
                <span className="text-xs font-semibold text-[#237A5B]">Open Module →</span>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Publishing Workflow Policy & Revisions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#D6AA48]" />
              Content Publishing Workflow Policy
            </h2>
            <Badge tone="navy">Draft → Review → Approved → Published</Badge>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-start gap-2.5 rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={workflow.requireReviewBeforePublish}
                disabled={!isSuperOrMain}
                onChange={(e) =>
                  setWorkflow({ ...workflow, requireReviewBeforePublish: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-[#D6AA48]"
              />
              <div>
                <div className="font-bold text-[#101D35]">
                  Require Review &amp; Approval Before Publish
                </div>
                <div className="text-[#475569]">
                  When enabled, content created by city teams must reach Approved state before publication.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={workflow.allowCityAdminsPublishOwnCity}
                disabled={!isSuperOrMain}
                onChange={(e) =>
                  setWorkflow({ ...workflow, allowCityAdminsPublishOwnCity: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-[#D6AA48]"
              />
              <div>
                <div className="font-bold text-[#101D35]">
                  Allow City Administrators to Publish for Their Own City
                </div>
                <div className="text-[#475569]">
                  City Administrators can publish approved content scoped strictly to their authorized city.
                </div>
              </div>
            </label>
          </div>

          {isSuperOrMain && (
            <div className="flex justify-end">
              <ButtonLoader
                size="sm"
                variant="gold"
                loading={saveWorkflowMutation.isPending}
                loadingText="Saving..."
                onClick={() => saveWorkflowMutation.mutate()}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Save Workflow Policy
              </ButtonLoader>
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <History className="h-4 w-4 text-[#D6AA48]" />
              Recent CMS Revision History
            </h2>
          </div>

          {!data?.recentRevisions?.length ? (
            <p className="text-xs text-[#475569]">No CMS revisions recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {data.recentRevisions.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-2.5 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#101D35] truncate">
                      {rev.title}{' '}
                      <span className="text-[11px] font-mono text-[#475569]">
                        v{rev.version}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      {rev.entityType} • {rev.actorName || 'Admin'} •{' '}
                      {rev.changeNote || rev.status}
                    </div>
                  </div>
                  <Badge tone="slate">{rev.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
