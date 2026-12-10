'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  ImagePlus,
  Megaphone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ContentStatus, PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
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

type AnnouncementRow = {
  id: string;
  slug: string;
  titleEn: string;
  titleGu: string;
  titleHi: string;
  bodyEn: string;
  bodyGu: string;
  bodyHi: string;
  category: string;
  cityId: string | null;
  cityName: string | null;
  imageUrl: string | null;
  documentUrl: string | null;
  documentName: string | null;
  isPinned: boolean;
  showInBar: boolean;
  status: ContentStatus;
  scheduledAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
};

type NewsListPayload = {
  items: AnnouncementRow[];
  cities: Array<{ id: string; code: string; name: string }>;
  isGlobalAdmin: boolean;
};

const CONTENT_CATEGORIES = [
  { value: 'NEWS', label: 'News' },
  { value: 'ANNOUNCEMENT', label: 'Announcements' },
  { value: 'ARTICLE', label: 'Articles' },
  { value: 'SUCCESS_STORY', label: 'Success Stories' },
  { value: 'COMMUNITY_UPDATE', label: 'Community Updates' },
  { value: 'NOTICE', label: 'Notices' },
];

export default function AdminCmsNewsPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [
    PERMISSIONS.ANNOUNCEMENTS_MANAGE,
    PERMISSIONS.CMS_MANAGE,
  ]);

  const [cityFilter, setCityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-cms-news', cityFilter, categoryFilter, statusFilter, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (cityFilter !== 'ALL') qs.set('cityId', cityFilter);
      if (categoryFilter !== 'ALL') qs.set('category', categoryFilter);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      return apiFetch<NewsListPayload>(`/cms/admin/announcements?${qs.toString()}`);
    },
    enabled: canManage,
  });

  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementRow | null>(null);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  const [form, setForm] = useState({
    slug: '',
    category: 'NEWS',
    cityId: '',
    titleEn: '',
    titleGu: '',
    titleHi: '',
    bodyEn: '',
    bodyGu: '',
    bodyHi: '',
    imageUrl: '',
    documentUrl: '',
    documentName: '',
    isPinned: false,
    showInBar: false,
    scheduledAt: '',
    status: ContentStatus.PUBLISHED,
    changeNote: '',
  });

  function openCreate() {
    setEditingId(null);
    setForm({
      slug: '',
      category: 'NEWS',
      cityId: !data?.isGlobalAdmin && data?.cities?.[0] ? data.cities[0].id : '',
      titleEn: '',
      titleGu: '',
      titleHi: '',
      bodyEn: '<p></p>',
      bodyGu: '',
      bodyHi: '',
      imageUrl: '',
      documentUrl: '',
      documentName: '',
      isPinned: false,
      showInBar: false,
      scheduledAt: '',
      status: ContentStatus.DRAFT,
      changeNote: '',
    });
    setShowEditor(true);
  }

  function openEdit(item: AnnouncementRow) {
    setEditingId(item.id);
    setForm({
      slug: item.slug,
      category: item.category || 'NEWS',
      cityId: item.cityId || '',
      titleEn: item.titleEn,
      titleGu: item.titleGu || '',
      titleHi: item.titleHi || '',
      bodyEn: item.bodyEn || '',
      bodyGu: item.bodyGu || '',
      bodyHi: item.bodyHi || '',
      imageUrl: item.imageUrl || '',
      documentUrl: item.documentUrl || '',
      documentName: item.documentName || '',
      isPinned: Boolean(item.isPinned),
      showInBar: Boolean(item.showInBar),
      scheduledAt: item.scheduledAt ? item.scheduledAt.slice(0, 16) : '',
      status: item.status,
      changeNote: '',
    });
    setShowEditor(true);
  }

  async function uploadAttachment(
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'document',
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAsset(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetScope', kind === 'image' ? 'CMS_MEDIA' : 'DOCUMENT');
      if (form.cityId) fd.append('cityId', form.cityId);
      fd.append('titleEn', file.name);
      const uploaded = await uploadWithProgress<{ signedUrl: string }>('/cms/admin/upload', fd, {
        fileName: file.name,
        fileSize: file.size,
        label: `Uploading ${kind}`,
      }).promise;
      if (kind === 'image') {
        setForm((prev) => ({ ...prev, imageUrl: uploaded.signedUrl }));
      } else {
        setForm((prev) => ({
          ...prev,
          documentUrl: uploaded.signedUrl,
          documentName: file.name,
        }));
      }
      toast(`${kind === 'image' ? 'Image' : 'Document'} uploaded.`, 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingAsset(false);
    }
  }

  const saveMutation = useMutation({
    mutationFn: (overrideStatus?: ContentStatus) =>
      apiFetch<AnnouncementRow>(
        editingId ? `/cms/admin/announcements/${editingId}` : '/cms/admin/announcements',
        {
          method: editingId ? 'PATCH' : 'POST',
          body: JSON.stringify({
            ...form,
            status: overrideStatus ?? form.status,
            cityId: form.cityId || null,
            scheduledAt: form.scheduledAt || null,
            imageUrl: form.imageUrl || null,
            documentUrl: form.documentUrl || null,
            documentName: form.documentName || null,
          }),
        },
      ),
    onSuccess: async (saved) => {
      toast(`"${saved.titleEn}" saved (${saved.status}).`, 'success');
      setShowEditor(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-cms-news'] }),
        qc.invalidateQueries({ queryKey: ['admin-cms-dashboard'] }),
        qc.invalidateQueries({ queryKey: ['public-announcements'] }),
      ]);
    },
    onError: (err) =>
      toast(err instanceof ApiError ? err.message : 'Failed to save item', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/cms/admin/announcements/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      toast('Content item deleted.', 'success');
      setDeleteTarget(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-cms-news'] }),
        qc.invalidateQueries({ queryKey: ['public-announcements'] }),
      ]);
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Delete failed', 'error'),
  });

  if (!canManage) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Content &amp; Website • City-Wise Community Content
          </span>
          <p className="text-sm text-[#475569]">
            Publish city-specific or platform-wide News, Announcements, Articles, Success Stories, Community Updates, and Notices. City Admins manage their assigned city only.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <Link href="/news" target="_blank">
            <Button size="sm" variant="outline">
              <ExternalLink className="h-4 w-4" />
              View Public News
            </Button>
          </Link>
          <Button variant="gold" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Community Content
          </Button>
        </div>
      </div>

      {/* Filters including City Filter */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search news, announcements, or city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select className="w-full sm:w-44" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="ALL">All Categories</option>
          {CONTENT_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Select>
        <Select className="w-full sm:w-44" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
          <option value="ALL">{data?.isGlobalAdmin ? 'All Cities & Global' : 'My Assigned City'}</option>
          {data?.isGlobalAdmin && <option value="GLOBAL">Platform-Wide Global</option>}
          {(data?.cities || []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select className="w-full sm:w-40" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING_APPROVAL">In Review</option>
          <option value="APPROVED">Approved</option>
          <option value="PUBLISHED">Published</option>
          <option value="ARCHIVED">Unpublished</option>
        </Select>
      </Card>

      {showEditor && (
        <Card className="p-5 sm:p-6 space-y-4 border-2 border-[#D6AA48]">
          <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
            <h2 className="text-lg font-bold text-[#101D35]">
              {editingId ? `Edit Content — ${form.titleEn}` : 'Create Community Content'}
            </h2>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setPreviewOpen(true)}>
                <Eye className="h-3.5 w-3.5" />
                Preview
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
              <label className="block text-xs font-semibold text-[#101D35] mb-1">Category *</label>
              <Select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CONTENT_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                City Scope *
              </label>
              <Select
                value={form.cityId}
                onChange={(e) => setForm({ ...form, cityId: e.target.value })}
              >
                {data?.isGlobalAdmin && <option value="">Platform-Wide (All Cities)</option>}
                {(data?.cities || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    City: {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Schedule Publish Date (Optional)
              </label>
              <Input
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Title (English) *
              </label>
              <Input
                required
                value={form.titleEn}
                onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
                placeholder="Headline in English"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Title (Gujarati)
              </label>
              <Input
                value={form.titleGu}
                onChange={(e) => setForm({ ...form, titleGu: e.target.value })}
                placeholder="ગુજરાતી શીર્ષક"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Title (Hindi)
              </label>
              <Input
                value={form.titleHi}
                onChange={(e) => setForm({ ...form, titleHi: e.target.value })}
                placeholder="हिन्दी शीर्षक"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1.5">
              Content Body (English Rich Text) *
            </label>
            <RichTextEditor
              value={form.bodyEn}
              onChange={(html) => setForm({ ...form, bodyEn: html })}
              minHeight={160}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl bg-[#FDFCF9] border border-[#efeae0] p-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Featured Image Upload
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6cfc0] bg-white px-3 py-1.5 text-xs font-semibold text-[#101D35] cursor-pointer">
                  <ImagePlus className="h-3.5 w-3.5 text-[#D6AA48]" />
                  {uploadingAsset ? 'Uploading...' : 'Upload Cover Image'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => uploadAttachment(e, 'image')}
                  />
                </label>
                {form.imageUrl && (
                  <span className="text-[11px] text-[#237A5B] font-semibold">Image attached</span>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Attach Circular / PDF Document
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6cfc0] bg-white px-3 py-1.5 text-xs font-semibold text-[#101D35] cursor-pointer">
                  <FileText className="h-3.5 w-3.5 text-[#237A5B]" />
                  {uploadingAsset ? 'Uploading...' : 'Upload PDF / Document'}
                  <input
                    type="file"
                    accept="application/pdf,.doc,.docx"
                    className="hidden"
                    onChange={(e) => uploadAttachment(e, 'document')}
                  />
                </label>
                {form.documentName && (
                  <span className="text-[11px] text-[#101D35] font-medium truncate max-w-[160px]">
                    {form.documentName}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 md:col-span-2 text-xs font-semibold text-[#101D35]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isPinned}
                  onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
                />
                Pin to Top
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.showInBar}
                  onChange={(e) => setForm({ ...form, showInBar: e.target.checked })}
                />
                Feature in Top Announcement Strip
              </label>
            </div>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-[#efeae0]">
            <div className="flex flex-wrap gap-2">
              <ButtonLoader
                type="button"
                size="sm"
                variant="outline"
                loading={saveMutation.isPending}
                onClick={() => saveMutation.mutate(ContentStatus.DRAFT)}
              >
                Save Draft
              </ButtonLoader>
              <ButtonLoader
                type="button"
                size="sm"
                variant="outline"
                loading={saveMutation.isPending}
                onClick={() => saveMutation.mutate(ContentStatus.PENDING_APPROVAL)}
              >
                Submit Review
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
                Publish Now
              </ButtonLoader>
            </div>
            <Button size="sm" variant="outline" onClick={() => setShowEditor(false)}>
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {/* List */}
      {isLoading ? (
        <Skeleton className="h-72" />
      ) : !data?.items?.length ? (
        <EmptyState
          title="No city news or announcements found"
          description="Create a new post or clear active city/category filters."
        />
      ) : (
        <div className="space-y-3">
          {data.items.map((item) => (
            <Card
              key={item.id}
              className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-[#101D35]">{item.titleEn}</span>
                  <Badge tone="gold">{item.category}</Badge>
                  <Badge tone={item.cityName ? 'green' : 'navy'}>
                    {item.cityName || 'Platform-Wide'}
                  </Badge>
                  <Badge tone={item.status === ContentStatus.PUBLISHED ? 'green' : 'slate'}>
                    {item.status}
                  </Badge>
                </div>
                <div className="text-xs text-[#475569]">
                  Slug: <span className="font-mono">{item.slug}</span> • Updated{' '}
                  {new Date(item.updatedAt).toLocaleDateString('en-IN')}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <Button size="sm" variant="gold" onClick={() => openEdit(item)}>
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setDeleteTarget(item)}
                  className="text-[#991B1B]"
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setPreviewOpen(false)}
        >
          <Card
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6 space-y-4 bg-white"
            onClick={(e: React.MouseEvent) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
              <div>
                <Badge tone="gold">{form.category}</Badge>
                <h2 className="text-xl font-bold text-[#101D35] mt-1">
                  {form.titleEn || 'Untitled Post'}
                </h2>
              </div>
              <Button size="sm" variant="outline" onClick={() => setPreviewOpen(false)}>
                Close Preview
              </Button>
            </div>
            {form.imageUrl && (
              <img
                src={form.imageUrl}
                alt={form.titleEn}
                className="w-full max-h-60 object-cover rounded-xl"
              />
            )}
            <div
              className="prose prose-sm max-w-none text-[#1E293B]"
              dangerouslySetInnerHTML={{ __html: sanitizeClientHtml(form.bodyEn) }}
            />
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.titleEn}"?`}
        description="This permanently removes the selected news or announcement item."
        confirmLabel={deleteMutation.isPending ? 'Deleting...' : 'Delete Item'}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
