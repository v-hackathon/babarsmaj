'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  History,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { ContentStatus, LocaleCode, PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { RichTextEditor, sanitizeClientHtml } from '@/components/cms/RichTextEditor';
import { ButtonLoader } from '@/components/loading';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  Skeleton,
} from '@/components/ui/primitives';

type PageTranslationRow = {
  id: string;
  locale: 'en' | 'gu' | 'hi';
  title: string;
  subtitle: string | null;
  bodyMarkdown: string;
  bodyHtml: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

type CmsPageRow = {
  id: string;
  slug: string;
  pageType: string;
  cityId: string | null;
  cityName: string | null;
  status: ContentStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  sortOrder: number;
  isNoIndex: boolean;
  ogImageUrl: string | null;
  seoKeywords: string | null;
  updatedAt: string;
  translations: PageTranslationRow[];
};

type PagesListPayload = {
  items: CmsPageRow[];
  cities: Array<{ id: string; code: string; name: string }>;
  isGlobalAdmin: boolean;
};

type RevisionRow = {
  id: string;
  version: number;
  status: string;
  changeNote: string | null;
  actorName: string | null;
  createdAt: string;
};

function statusTone(s: ContentStatus) {
  if (s === ContentStatus.PUBLISHED) return 'green' as const;
  if (s === ContentStatus.APPROVED) return 'gold' as const;
  if (s === ContentStatus.PENDING_APPROVAL) return 'navy' as const;
  if (s === ContentStatus.ARCHIVED) return 'red' as const;
  return 'slate' as const;
}

function publicRouteForSlug(slug: string) {
  const coreMap: Record<string, string> = {
    about: '/about',
    history: '/about#history',
    'mission-vision': '/about#mission-vision',
    'community-rules': '/about#rules',
    leadership: '/leadership',
    contact: '/contact',
    'privacy-policy': '/privacy-policy',
    terms: '/terms',
    faq: '/faq',
    education: '/students-education',
    welfare: '/welfare',
    'matrimonial-info': '/matrimonial-info',
    careers: '/careers',
  };
  return coreMap[slug] || `/pages/${slug}`;
}

export default function AdminCmsPagesPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();

  const canManage = hasAnyPermission(user, [PERMISSIONS.CMS_MANAGE]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-cms-pages', statusFilter, typeFilter, cityFilter, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (typeFilter !== 'ALL') qs.set('pageType', typeFilter);
      if (cityFilter !== 'ALL') qs.set('cityId', cityFilter);
      if (search.trim()) qs.set('search', search.trim());
      return apiFetch<PagesListPayload>(`/cms/admin/pages?${qs.toString()}`);
    },
    enabled: canManage,
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CmsPageRow | null>(null);
  const [revisions, setRevisions] = useState<RevisionRow[]>([]);

  const [form, setForm] = useState({
    slug: '',
    pageType: 'CUSTOM' as 'CORE' | 'CUSTOM',
    cityId: '',
    locale: 'en' as LocaleCode,
    title: '',
    subtitle: '',
    bodyHtml: '',
    seoTitle: '',
    seoDescription: '',
    seoKeywords: '',
    ogImageUrl: '',
    isNoIndex: false,
    scheduledAt: '',
    status: ContentStatus.DRAFT,
    changeNote: '',
  });

  async function openCreate() {
    setEditingId(null);
    setRevisions([]);
    setForm({
      slug: '',
      pageType: 'CUSTOM',
      cityId: !data?.isGlobalAdmin && data?.cities?.[0] ? data.cities[0].id : '',
      locale: LocaleCode.EN,
      title: '',
      subtitle: '',
      bodyHtml: '<p>Enter your community page content here...</p>',
      seoTitle: '',
      seoDescription: '',
      seoKeywords: '',
      ogImageUrl: '',
      isNoIndex: false,
      scheduledAt: '',
      status: ContentStatus.DRAFT,
      changeNote: '',
    });
    setShowEditor(true);
  }

  async function openEdit(page: CmsPageRow, loc: LocaleCode = LocaleCode.EN) {
    setEditingId(page.id);
    const tr =
      page.translations.find((t) => t.locale === loc) ||
      page.translations.find((t) => t.locale === 'en') ||
      page.translations[0];

    setForm({
      slug: page.slug,
      pageType: page.pageType === 'CORE' ? 'CORE' : 'CUSTOM',
      cityId: page.cityId || '',
      locale: loc,
      title: tr?.title || '',
      subtitle: tr?.subtitle || '',
      bodyHtml: tr?.bodyHtml || (tr?.bodyMarkdown ? `<p>${tr.bodyMarkdown}</p>` : ''),
      seoTitle: tr?.seoTitle || '',
      seoDescription: tr?.seoDescription || '',
      seoKeywords: page.seoKeywords || '',
      ogImageUrl: page.ogImageUrl || '',
      isNoIndex: Boolean(page.isNoIndex),
      scheduledAt: page.scheduledAt ? page.scheduledAt.slice(0, 16) : '',
      status: page.status,
      changeNote: '',
    });
    setShowEditor(true);

    try {
      const detail = await apiFetch<{ revisions: RevisionRow[] }>(`/cms/admin/pages/${page.id}`);
      setRevisions(detail.revisions || []);
    } catch {
      setRevisions([]);
    }
  }

  function handleLocaleSwitch(nextLocale: LocaleCode) {
    if (!editingId) {
      setForm((prev) => ({ ...prev, locale: nextLocale }));
      return;
    }
    const page = data?.items.find((p) => p.id === editingId);
    const tr = page?.translations.find((t) => t.locale === nextLocale);
    setForm((prev) => ({
      ...prev,
      locale: nextLocale,
      title: tr?.title ?? prev.title,
      subtitle: tr?.subtitle ?? '',
      bodyHtml: tr?.bodyHtml || (tr?.bodyMarkdown ? `<p>${tr.bodyMarkdown}</p>` : prev.bodyHtml),
      seoTitle: tr?.seoTitle ?? '',
      seoDescription: tr?.seoDescription ?? '',
    }));
  }

  const saveMutation = useMutation({
    mutationFn: (overrideStatus?: ContentStatus) =>
      apiFetch<CmsPageRow>(
        editingId ? `/cms/admin/pages/${editingId}` : '/cms/admin/pages',
        {
          method: editingId ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...form,
            status: overrideStatus ?? form.status,
            cityId: form.cityId || null,
            scheduledAt: form.scheduledAt || null,
            ogImageUrl: form.ogImageUrl || null,
            seoKeywords: form.seoKeywords || null,
          }),
        },
      ),
    onSuccess: async (saved) => {
      toast(`Page "/${saved.slug}" saved (${saved.status}).`, 'success');
      setShowEditor(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-cms-pages'] }),
        qc.invalidateQueries({ queryKey: ['admin-cms-dashboard'] }),
        qc.invalidateQueries({ queryKey: ['cms-page', saved.slug] }),
      ]);
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Failed to save CMS page', 'error'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ContentStatus }) =>
      apiFetch<CmsPageRow>(`/cms/admin/pages/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: async (saved) => {
      toast(`Page status updated to ${saved.status}.`, 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-cms-pages'] }),
        qc.invalidateQueries({ queryKey: ['admin-cms-dashboard'] }),
      ]);
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Workflow transition failed', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/cms/admin/pages/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast('Custom page deleted.', 'success');
      setDeleteTarget(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-cms-pages'] }),
        qc.invalidateQueries({ queryKey: ['admin-cms-dashboard'] }),
      ]);
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Delete failed', 'error'),
  });

  const reorderMutation = useMutation({
    mutationFn: (orderedIds: string[]) =>
      apiFetch('/cms/admin/pages/reorder', {
        method: 'PATCH',
        body: JSON.stringify({ orderedIds }),
      }),
    onSuccess: () => {
      toast('Page order updated.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-cms-pages'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Reorder failed', 'error'),
  });

  const items = useMemo(() => data?.items || [], [data?.items]);

  function movePage(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    reorderMutation.mutate(copy.map((c) => c.id));
  }

  if (!canManage) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Content &amp; Website • Pages &amp; Workflow
          </span>
          <p className="text-sm text-[#475569]">
            Manage About Us, Community History, Leadership, Contact Us, Privacy Policy, Terms, Community Rules, FAQ &amp; Custom Pages with Draft → Review → Approved → Published workflow.
          </p>
        </div>

        <Button variant="gold" onClick={openCreate} className="shrink-0">
          <Plus className="h-4 w-4" />
          Add New Page
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search page title, slug, or city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select className="w-full sm:w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Workflow Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING_APPROVAL">In Review</option>
          <option value="APPROVED">Approved</option>
          <option value="PUBLISHED">Published</option>
          <option value="ARCHIVED">Unpublished / Archived</option>
        </Select>
        <Select className="w-full sm:w-40" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="ALL">All Page Types</option>
          <option value="CORE">Core Pages</option>
          <option value="CUSTOM">Custom Pages</option>
        </Select>
        {data?.isGlobalAdmin && (
          <Select className="w-full sm:w-44" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
            <option value="ALL">All Cities &amp; Global</option>
            <option value="GLOBAL">Platform-Wide Global</option>
            {(data?.cities || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Card>

      {/* Rich Page Editor Panel */}
      {showEditor && (
        <Card className="p-5 sm:p-6 space-y-5 border-2 border-[#D6AA48]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efeae0] pb-3">
            <div>
              <h2 className="text-lg font-bold text-[#101D35]">
                {editingId ? `Edit Page — /${form.slug}` : 'Create Custom Website Page'}
              </h2>
              <p className="text-xs text-[#475569]">
                Supports rich formatting, inline image uploads, multilingual translations, scheduling, and SEO meta fields.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setPreviewOpen(true)}>
                <Eye className="h-3.5 w-3.5" />
                Live Preview
              </Button>
              <button
                type="button"
                onClick={() => setShowEditor(false)}
                className="p-1.5 rounded-lg bg-[#F7F6F2] text-[#101D35] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                URL Slug *
              </label>
              <Input
                required
                disabled={form.pageType === 'CORE' && Boolean(editingId)}
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="e.g. rajkot-garba-guidelines"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Language / Translation Locale
              </label>
              <Select
                value={form.locale}
                onChange={(e) => handleLocaleSwitch(e.target.value as LocaleCode)}
              >
                <option value="en">English (en)</option>
                <option value="gu">ગુજરાતી (gu)</option>
                <option value="hi">हिन्दी (hi)</option>
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                City Assignment
              </label>
              <Select
                value={form.cityId}
                onChange={(e) => setForm({ ...form, cityId: e.target.value })}
              >
                {data?.isGlobalAdmin && <option value="">Platform-Wide (Global)</option>}
                {(data?.cities || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Page Heading / Title *
              </label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Page Title"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Subtitle
              </label>
              <Input
                value={form.subtitle}
                onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                placeholder="Optional short subtitle"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1.5">
              Rich-Text Page Body *
            </label>
            <RichTextEditor
              value={form.bodyHtml}
              onChange={(html) => setForm({ ...form, bodyHtml: html })}
            />
          </div>

          {/* SEO & Scheduling Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl bg-[#FDFCF9] border border-[#efeae0] p-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                SEO Title Override
              </label>
              <Input
                value={form.seoTitle}
                onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                placeholder="Custom <title> for search engines"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Schedule Publication Date/Time (Optional)
              </label>
              <Input
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                SEO Meta Description
              </label>
              <Input
                value={form.seoDescription}
                onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                placeholder="Short summary for Google search snippets"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                SEO Keywords &amp; Indexing
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <Input
                  className="flex-1"
                  value={form.seoKeywords}
                  onChange={(e) => setForm({ ...form, seoKeywords: e.target.value })}
                  placeholder="babar community, rajkot, guidelines"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#101D35]">
                  <input
                    type="checkbox"
                    checked={form.isNoIndex}
                    onChange={(e) => setForm({ ...form, isNoIndex: e.target.checked })}
                  />
                  noindex
                </label>
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Revision Note
              </label>
              <Input
                value={form.changeNote}
                onChange={(e) => setForm({ ...form, changeNote: e.target.value })}
                placeholder="Summary of changes for revision history"
              />
            </div>
          </div>

          {/* Workflow Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#efeae0]">
            <div className="flex flex-wrap gap-2">
              <ButtonLoader
                type="button"
                size="sm"
                variant="outline"
                loading={saveMutation.isPending}
                onClick={() => saveMutation.mutate(ContentStatus.DRAFT)}
              >
                Save as Draft
              </ButtonLoader>
              <ButtonLoader
                type="button"
                size="sm"
                variant="outline"
                loading={saveMutation.isPending}
                onClick={() => saveMutation.mutate(ContentStatus.PENDING_APPROVAL)}
              >
                <Send className="h-3.5 w-3.5" />
                Submit for Review
              </ButtonLoader>
              <ButtonLoader
                type="button"
                size="sm"
                variant="outline"
                loading={saveMutation.isPending}
                onClick={() => saveMutation.mutate(ContentStatus.APPROVED)}
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#237A5B]" />
                Approve
              </ButtonLoader>
              <ButtonLoader
                type="button"
                size="sm"
                variant="gold"
                loading={saveMutation.isPending}
                onClick={() => saveMutation.mutate(ContentStatus.PUBLISHED)}
              >
                Publish Live
              </ButtonLoader>
            </div>

            <Button type="button" size="sm" variant="outline" onClick={() => setShowEditor(false)}>
              Close
            </Button>
          </div>

          {revisions.length > 0 && (
            <div className="border-t border-[#efeae0] pt-3 space-y-2">
              <div className="text-xs font-bold text-[#101D35] flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-[#D6AA48]" />
                Page Revision History ({revisions.length})
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5">
                {revisions.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-lg bg-[#FDFCF9] border border-[#efeae0] px-3 py-1.5 text-[11px] flex justify-between gap-2"
                  >
                    <span>
                      <strong>v{r.version}</strong> ({r.status}) — {r.changeNote || 'Saved'}{' '}
                      {r.actorName ? `by ${r.actorName}` : ''}
                    </span>
                    <span className="text-[#475569]">
                      {new Date(r.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Pages Table / List */}
      {isLoading ? (
        <Skeleton className="h-72" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No pages matched your filters"
          description="Try clearing search/filters or click Add New Page to create custom content."
        />
      ) : (
        <div className="space-y-3">
          {items.map((p, idx) => {
            const tr = p.translations.find((t) => t.locale === 'en') || p.translations[0];
            const route = publicRouteForSlug(p.slug);
            return (
              <Card key={p.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[#101D35]">
                      {tr?.title || p.slug}
                    </span>
                    <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                    <Badge tone="slate">{p.pageType}</Badge>
                    <Badge tone={p.cityName ? 'green' : 'gold'}>
                      {p.cityName || 'Platform-Wide'}
                    </Badge>
                  </div>
                  <div className="text-xs text-[#475569] flex flex-wrap gap-3">
                    <span className="font-mono">{route}</span>
                    <span>Updated: {new Date(p.updatedAt).toLocaleDateString('en-IN')}</span>
                    {p.scheduledAt && (
                      <span>
                        Scheduled: {new Date(p.scheduledAt).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {data?.isGlobalAdmin && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={idx === 0}
                        onClick={() => movePage(idx, -1)}
                        title="Move Up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={idx === items.length - 1}
                        onClick={() => movePage(idx, 1)}
                        title="Move Down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                  <Button size="sm" variant="gold" onClick={() => openEdit(p)}>
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Button>
                  {p.status !== ContentStatus.PUBLISHED ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        statusMutation.mutate({ id: p.id, status: ContentStatus.PUBLISHED })
                      }
                    >
                      Publish
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        statusMutation.mutate({ id: p.id, status: ContentStatus.DRAFT })
                      }
                    >
                      Unpublish
                    </Button>
                  )}
                  <Link href={route} target="_blank">
                    <Button size="sm" variant="outline">
                      <ExternalLink className="h-3.5 w-3.5" />
                      View
                    </Button>
                  </Link>
                  {p.pageType === 'CUSTOM' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDeleteTarget(p)}
                      className="text-[#991B1B]"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <Card
            className="w-full max-w-3xl max-h-[85vh] overflow-y-auto p-6 space-y-4 bg-white"
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
              <div>
                <Badge tone="gold">Live CMS Page Preview ({form.locale.toUpperCase()})</Badge>
                <h2 className="text-xl font-bold text-[#101D35] mt-1">
                  {form.title || 'Untitled Page'}
                </h2>
                {form.subtitle && (
                  <p className="text-sm text-[#237A5B] font-medium">{form.subtitle}</p>
                )}
              </div>
              <Button size="sm" variant="outline" onClick={() => setPreviewOpen(false)}>
                Close Preview
              </Button>
            </div>
            <div
              className="prose prose-sm max-w-none text-[#1E293B]"
              dangerouslySetInnerHTML={{ __html: sanitizeClientHtml(form.bodyHtml) }}
            />
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        title={`Delete "/${deleteTarget?.slug}"?`}
        description="This permanently removes the custom CMS page and its translations."
        confirmLabel={deleteMutation.isPending ? 'Deleting...' : 'Delete Page'}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
