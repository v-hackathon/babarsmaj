'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  ImagePlus,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { ContentStatus, PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { ButtonLoader } from '@/components/loading';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Input,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';

type LeadershipItem = {
  id: string;
  fullName: string;
  designationEn: string;
  designationGu: string;
  designationHi: string;
  bioEn?: string | null;
  bioGu?: string | null;
  bioHi?: string | null;
  city?: string | null;
  photoUrl?: string | null;
  category: string;
  sortOrder: number;
  isPlaceholder: boolean;
  status: ContentStatus;
  updatedAt: string;
};

const EMPTY_FORM = {
  id: '',
  fullName: '',
  designationEn: '',
  designationGu: '',
  designationHi: '',
  bioEn: '',
  bioGu: '',
  bioHi: '',
  city: '',
  photoUrl: '',
  category: 'OFFICE_BEARER',
  sortOrder: 1,
  status: ContentStatus.PUBLISHED,
};

export default function AdminCmsLeadershipPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [PERMISSIONS.CMS_MANAGE]);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['admin-cms-leadership'],
    queryFn: () => apiFetch<LeadershipItem[]>('/cms/leadership?all=true'),
    enabled: canManage,
  });

  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<LeadershipItem | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<LeadershipItem>('/cms/leadership', {
        method: 'POST',
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          fullName: form.fullName,
          designationEn: form.designationEn,
          designationGu: form.designationGu || form.designationEn,
          designationHi: form.designationHi || form.designationEn,
          bioEn: form.bioEn || undefined,
          bioGu: form.bioGu || undefined,
          bioHi: form.bioHi || undefined,
          city: form.city || undefined,
          photoUrl: form.photoUrl || undefined,
          category: form.category,
          sortOrder: Number(form.sortOrder) || 1,
          status: form.status,
          isPlaceholder: false,
        }),
      }),
    onSuccess: () => {
      toast(form.id ? 'Leadership profile updated.' : 'Leadership profile added.', 'success');
      setForm(EMPTY_FORM);
      qc.invalidateQueries({ queryKey: ['admin-cms-leadership'] });
    },
    onError: (e: unknown) => toast(e instanceof ApiError ? e.message : 'Save failed', 'error'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (item: LeadershipItem) =>
      apiFetch('/cms/leadership', {
        method: 'POST',
        body: JSON.stringify({
          id: item.id,
          fullName: item.fullName,
          designationEn: item.designationEn,
          designationGu: item.designationGu,
          designationHi: item.designationHi,
          bioEn: item.bioEn || undefined,
          bioGu: item.bioGu || undefined,
          bioHi: item.bioHi || undefined,
          city: item.city || undefined,
          photoUrl: item.photoUrl || undefined,
          category: item.category,
          sortOrder: item.sortOrder,
          status: item.status === ContentStatus.PUBLISHED ? ContentStatus.DRAFT : ContentStatus.PUBLISHED,
          isPlaceholder: false,
        }),
      }),
    onSuccess: () => {
      toast('Publication status updated.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-cms-leadership'] });
    },
    onError: (e: unknown) => toast(e instanceof ApiError ? e.message : 'Status update failed', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/cms/leadership/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Leadership profile removed.', 'success');
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ['admin-cms-leadership'] });
    },
    onError: (e: unknown) => toast(e instanceof ApiError ? e.message : 'Delete failed', 'error'),
  });

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetScope', 'BANNER');
      fd.append('mediaKind', 'PHOTO');
      fd.append('titleEn', file.name);
      const uploaded = await uploadWithProgress<{ signedUrl: string }>('/cms/admin/upload', fd, {
        fileName: file.name,
      }).promise;
      setForm((prev) => ({ ...prev, photoUrl: uploaded.signedUrl }));
      toast('Photo uploaded cleanly.', 'success');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  }

  if (!canManage) return <AdminErrorView descriptor={ERROR_CATALOG['403']} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <p className="text-sm text-[#475569] max-w-3xl">
          Add, edit, upload portraits, and publish verified Babar Samaj President, Office Bearers, and City Representatives shown on the homepage and Leadership directory.
        </p>
        <Link href="/leadership" target="_blank" className="shrink-0">
          <Button variant="outline" size="sm">
            <ExternalLink className="h-4 w-4" /> View Live Leadership Page
          </Button>
        </Link>
      </div>

      {/* Add / Edit Form */}
      <Card className="p-5 sm:p-6 space-y-4 border-t-4 border-t-[#D6AD4B]">
        <div className="flex items-center justify-between gap-2 border-b border-[#efeae0] pb-3">
          <h2 className="text-base font-bold text-[#101E38]">
            {form.id ? `Editing: ${form.fullName}` : 'Add Verified Office Bearer'}
          </h2>
          {form.id && (
            <Button size="sm" variant="ghost" onClick={() => setForm(EMPTY_FORM)}>
              Cancel Edit
            </Button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name *</label>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Official full name"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <Select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="OFFICE_BEARER">Central Office Bearer</option>
                <option value="PRESIDENT">President / Executive</option>
                <option value="CITY_REPRESENTATIVE">City Representative</option>
                <option value="COMMITTEE_LEAD">Committee Convenor</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">City / Chapter</label>
              <Input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Rajkot / Ahmedabad / Surat"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Designation (English) *</label>
              <Input
                required
                value={form.designationEn}
                onChange={(e) => setForm({ ...form, designationEn: e.target.value })}
                placeholder="President / General Secretary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Designation (Gujarati)</label>
              <Input
                value={form.designationGu}
                onChange={(e) => setForm({ ...form, designationGu: e.target.value })}
                placeholder="પ્રમુખ / મહામંત્રી"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Designation (Hindi)</label>
              <Input
                value={form.designationHi}
                onChange={(e) => setForm({ ...form, designationHi: e.target.value })}
                placeholder="अध्यक्ष / महासचिव"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Short Bio (English)</label>
              <Textarea
                rows={2}
                value={form.bioEn}
                onChange={(e) => setForm({ ...form, bioEn: e.target.value })}
                placeholder="Role responsibilities and community service summary"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Short Bio (Gujarati)</label>
              <Textarea
                rows={2}
                value={form.bioGu}
                onChange={(e) => setForm({ ...form, bioGu: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Short Bio (Hindi)</label>
              <Textarea
                rows={2}
                value={form.bioHi}
                onChange={(e) => setForm({ ...form, bioHi: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">Portrait Photo URL</label>
              <div className="flex gap-2">
                <Input
                  value={form.photoUrl}
                  onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
                  placeholder="https://... or upload portrait"
                />
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#cbd5e1] bg-[#F7F6F1] px-3 py-2 text-xs font-semibold text-[#101E38] cursor-pointer hover:border-[#D6AD4B] shrink-0">
                  <ImagePlus className="h-4 w-4" />
                  {uploadingPhoto ? 'Uploading...' : 'Upload'}
                  <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Display Order</label>
              <Input
                type="number"
                value={form.sortOrder}
                onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Status</label>
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ContentStatus })}
              >
                <option value={ContentStatus.PUBLISHED}>Published</option>
                <option value={ContentStatus.DRAFT}>Draft (Hidden)</option>
              </Select>
            </div>
          </div>

          <div className="flex justify-end">
            <ButtonLoader type="submit" variant="primary" loading={saveMutation.isPending}>
              <Plus className="h-4 w-4" />
              {form.id ? 'Update Profile' : 'Save Office Bearer'}
            </ButtonLoader>
          </div>
        </form>
      </Card>

      {/* Existing Records */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
      ) : items.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[#475569]">
          No leadership profiles added yet. Add verified Samaj office bearers above to display them publicly.
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => (
            <Card key={item.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {item.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.photoUrl}
                      alt={item.fullName}
                      className="h-12 w-12 rounded-full object-cover border-2 border-[#D6AD4B] shrink-0"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-full bg-[#101E38] text-[#D6AD4B] flex items-center justify-center font-bold shrink-0">
                      {item.fullName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="font-bold text-[#101E38] truncate">{item.fullName}</h3>
                    <div className="text-xs font-semibold text-[#23785B] truncate">
                      {item.designationEn}
                    </div>
                    <div className="text-[11px] text-[#475569]">
                      Order #{item.sortOrder} {item.city ? `• ${item.city}` : ''} • {item.category}
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <Badge tone={item.status === ContentStatus.PUBLISHED ? 'green' : 'slate'}>
                    {item.status}
                  </Badge>
                  {item.isPlaceholder && <Badge tone="gold">Placeholder</Badge>}
                </div>
              </div>

              {item.bioEn && <p className="text-xs text-[#475569] line-clamp-2">{item.bioEn}</p>}

              <div className="pt-3 border-t border-[#efeae0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#475569]">
                <span>Updated {new Date(item.updatedAt).toLocaleDateString()}</span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleStatusMutation.mutate(item)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {item.status === ContentStatus.PUBLISHED ? 'Unpublish' : 'Publish'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setForm({
                        id: item.id,
                        fullName: item.fullName,
                        designationEn: item.designationEn,
                        designationGu: item.designationGu,
                        designationHi: item.designationHi,
                        bioEn: item.bioEn || '',
                        bioGu: item.bioGu || '',
                        bioHi: item.bioHi || '',
                        city: item.city || '',
                        photoUrl: item.photoUrl || '',
                        category: item.category,
                        sortOrder: item.sortOrder,
                        status: item.status,
                      })
                    }
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDeleteTarget(item)}>
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Leadership Profile"
        description={`Are you sure you want to permanently remove ${deleteTarget?.fullName || 'this record'}?`}
        confirmLabel="Delete Profile"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
