'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Images,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { MediaKind, PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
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

type MediaAssetRow = {
  id: string;
  mediaKind: MediaKind;
  assetScope: string;
  cityId: string | null;
  titleEn: string;
  descriptionEn: string | null;
  signedUrl: string | null;
  createdAt: string;
};

type MediaLibraryPayload = {
  items: MediaAssetRow[];
  cities: Array<{ id: string; name: string }>;
  isGlobalAdmin: boolean;
};

export default function AdminCmsMediaPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const canManage = hasAnyPermission(user, [
    PERMISSIONS.CMS_MANAGE,
    PERMISSIONS.GALLERY_MANAGE,
  ]);

  const [scopeFilter, setScopeFilter] = useState('ALL');
  const [kindFilter, setKindFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-cms-media', scopeFilter, kindFilter, cityFilter, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (scopeFilter !== 'ALL') qs.set('assetScope', scopeFilter);
      if (kindFilter !== 'ALL') qs.set('mediaKind', kindFilter);
      if (cityFilter !== 'ALL') qs.set('cityId', cityFilter);
      if (search.trim()) qs.set('search', search.trim());
      return apiFetch<MediaLibraryPayload>(`/cms/admin/media?${qs.toString()}`);
    },
    enabled: canManage,
  });

  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadScope, setUploadScope] = useState('CMS_MEDIA');
  const [uploadKind, setUploadKind] = useState<MediaKind>(MediaKind.IMAGE);
  const [uploadCityId, setUploadCityId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetRow | null>(null);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('titleEn', uploadTitle.trim() || file.name);
      fd.append('assetScope', uploadScope);
      fd.append('mediaKind', uploadKind);
      if (uploadCityId || (!data?.isGlobalAdmin && data?.cities?.[0]?.id)) {
        fd.append('cityId', uploadCityId || data?.cities?.[0]?.id || '');
      }
      await uploadWithProgress('/cms/admin/upload', fd, {
        fileName: file.name,
        fileSize: file.size,
        label: 'Uploading CMS media asset',
      }).promise;
      toast('Media asset uploaded securely.', 'success');
      setUploadTitle('');
      qc.invalidateQueries({ queryKey: ['admin-cms-media'] });
      qc.invalidateQueries({ queryKey: ['admin-cms-dashboard'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/cms/admin/media/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Asset deleted.', 'success');
      setDeleteTarget(null);
      qc.invalidateQueries({ queryKey: ['admin-cms-media'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Delete failed', 'error'),
  });

  if (!canManage) {
    return <AdminErrorView descriptor={ERROR_CATALOG['admin-permission-denied']} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Content &amp; Website • Media Assets
          </span>
          <p className="text-sm text-[#475569]">
            Central repository for Images, Videos, Gallery albums, Documents, PDF files, Hero Banners, and Official Logos.
          </p>
        </div>

        <Link href="/admin/gallery" className="shrink-0">
          <Button size="sm" variant="gold">
            <Film className="h-4 w-4" />
            Manage Gallery Albums &amp; YouTube Live Events
          </Button>
        </Link>
      </div>

      {/* Upload Card */}
      <Card className="p-5 sm:p-6 space-y-4 border-2 border-[#D6AA48]/40">
        <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
          <Upload className="h-4 w-4 text-[#D6AA48]" />
          Upload New Image, Document, PDF, Banner, Logo, or Video
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold mb-1">Asset Title</label>
            <Input
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder="e.g. Scholarship Circular PDF 2026"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Asset Category</label>
            <Select value={uploadScope} onChange={(e) => setUploadScope(e.target.value)}>
              <option value="CMS_MEDIA">CMS Image / Media</option>
              <option value="DOCUMENT">Document / PDF Circular</option>
              <option value="BANNER">Hero Banner</option>
              <option value="LOGO">Brand / Event Logo</option>
              <option value="GALLERY">Public Gallery</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Media Kind</label>
            <Select
              value={uploadKind}
              onChange={(e) => setUploadKind(e.target.value as MediaKind)}
            >
              <option value={MediaKind.IMAGE}>Image (JPEG/PNG/WebP)</option>
              <option value={MediaKind.PDF}>PDF Document</option>
              <option value={MediaKind.DOCUMENT}>Word / Document</option>
              <option value={MediaKind.BANNER}>Banner</option>
              <option value={MediaKind.LOGO}>Logo</option>
              <option value={MediaKind.VIDEO_UPLOAD}>Video (MP4/WebM)</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">City Scope</label>
            <Select value={uploadCityId} onChange={(e) => setUploadCityId(e.target.value)}>
              {data?.isGlobalAdmin && <option value="">Platform-Wide Global</option>}
              {(data?.cities || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,video/mp4,video/webm,video/quicktime"
            onChange={handleFileUpload}
            className="hidden"
          />
          <Button
            type="button"
            variant="gold"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            {uploading ? 'Uploading Asset...' : 'Select File & Upload'}
          </Button>
          <span className="text-xs text-[#475569]">
            Max 10 MB for images/PDFs/docs; 50 MB for videos. Validated on backend storage.
          </span>
        </div>
      </Card>

      {/* Filters */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search uploaded files..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select className="w-full sm:w-44" value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value)}>
          <option value="ALL">All Scopes</option>
          <option value="CMS_MEDIA">CMS Media</option>
          <option value="DOCUMENT">Documents / PDFs</option>
          <option value="BANNER">Banners</option>
          <option value="LOGO">Logos</option>
          <option value="GALLERY">Gallery</option>
        </Select>
        <Select className="w-full sm:w-40" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
          <option value="ALL">All Types</option>
          <option value={MediaKind.IMAGE}>Image</option>
          <option value={MediaKind.PDF}>PDF</option>
          <option value={MediaKind.DOCUMENT}>Document</option>
          <option value={MediaKind.BANNER}>Banner</option>
          <option value={MediaKind.LOGO}>Logo</option>
          <option value={MediaKind.VIDEO_UPLOAD}>Video</option>
        </Select>
        {data?.isGlobalAdmin && (
          <Select className="w-full sm:w-40" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
            <option value="ALL">All Cities</option>
            <option value="GLOBAL">Global</option>
            {(data?.cities || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Card>

      {/* Grid */}
      {isLoading ? (
        <Skeleton className="h-64" />
      ) : !data?.items?.length ? (
        <EmptyState title="No media or document assets found" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.items.map((asset) => {
            const isImage = [MediaKind.IMAGE, MediaKind.BANNER, MediaKind.LOGO].includes(
              asset.mediaKind,
            );
            return (
              <Card key={asset.id} className="p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2.5">
                  <div className="h-36 rounded-xl bg-[#FDFCF9] border border-[#efeae0] overflow-hidden flex items-center justify-center">
                    {isImage && asset.signedUrl ? (
                      <img
                        src={asset.signedUrl}
                        alt={asset.titleEn}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="text-center text-xs text-[#475569] px-4">
                        {asset.mediaKind === MediaKind.VIDEO_UPLOAD ? (
                          <Film className="h-8 w-8 mx-auto mb-1 text-[#D6AA48]" />
                        ) : asset.mediaKind === MediaKind.PDF || asset.mediaKind === MediaKind.DOCUMENT ? (
                          <FileText className="h-8 w-8 mx-auto mb-1 text-[#237A5B]" />
                        ) : (
                          <ImageIcon className="h-8 w-8 mx-auto mb-1 text-[#101D35]" />
                        )}
                        <div className="font-semibold text-[#101D35]">{asset.mediaKind}</div>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="font-bold text-sm text-[#101D35] truncate">
                      {asset.titleEn}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      <Badge tone="navy">{asset.assetScope}</Badge>
                      <Badge tone="slate">{asset.mediaKind}</Badge>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#efeae0]">
                  <div className="flex gap-1.5">
                    {asset.signedUrl && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            navigator.clipboard?.writeText(asset.signedUrl || '');
                            toast('Signed asset URL copied.', 'info');
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copy URL
                        </Button>
                        <a href={asset.signedUrl} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="outline">
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                        </a>
                      </>
                    )}
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDeleteTarget(asset)}
                    className="text-[#991B1B]"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#991B1B]" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        title={`Delete "${deleteTarget?.titleEn}"?`}
        description="This deletes the file from private object storage and removes it from the media library."
        confirmLabel={deleteMutation.isPending ? 'Deleting...' : 'Delete Asset'}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
