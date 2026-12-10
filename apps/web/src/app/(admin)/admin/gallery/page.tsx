'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  Film,
  Image as ImageIcon,
  Images,
  Play,
  Radio,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { LiveEventStatus, MediaKind } from '@babar/shared-types';
import { extractYouTubeVideoId } from '@babar/validation';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Pagination,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';
import {
  ButtonLoader,
  TableSkeleton,
  UploadLoader,
} from '@/components/loading';

type StatusFilter = 'ALL' | 'PUBLISHED' | 'DRAFT' | 'UNPUBLISHED' | 'FEATURED';

const INITIAL_MEDIA_FORM = {
  categorySlug: 'community-events',
  mediaKind: MediaKind.YOUTUBE_VIDEO,
  eventDate: '',
  titleEn: '',
  titleGu: '',
  titleHi: '',
  descriptionEn: '',
  externalUrl: '',
  isFeatured: false,
};

export default function AdminGalleryPage() {
  const { toast } = useApp();
  const qc = useQueryClient();

  const [sectionTab, setSectionTab] = useState<'media' | 'live'>('media');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | null>(null);

  const [mediaForm, setMediaForm] = useState(INITIAL_MEDIA_FORM);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [savingAction, setSavingAction] = useState<'draft' | 'publish' | 'save' | null>(null);
  const [mediaUploadPct, setMediaUploadPct] = useState<number | null>(null);
  const [mediaCancelFn, setMediaCancelFn] = useState<(() => void) | null>(null);

  // List filters
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [page, setPage] = useState(1);

  // Modals
  const [previewItem, setPreviewItem] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);

  // Live Events Form
  const [liveForm, setLiveForm] = useState({
    titleEn: '',
    titleGu: '',
    titleHi: '',
    descriptionEn: '',
    youtubeUrl: '',
    status: LiveEventStatus.UPCOMING,
    scheduledStartAt: '',
    scheduledEndAt: '',
    isPublished: true,
  });
  const [liveThumbFile, setLiveThumbFile] = useState<File | null>(null);

  const { data: categories } = useQuery({
    queryKey: ['admin-gallery-categories'],
    queryFn: () => apiFetch<Array<any>>('/gallery/categories'),
  });

  const { data: mediaData, isLoading: mediaLoading } = useQuery({
    queryKey: ['admin-gallery-media', search, filterCat, statusFilter, page],
    queryFn: () => {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '10',
        statusFilter,
      });
      if (filterCat !== 'all') qs.set('category', filterCat);
      if (search.trim()) qs.set('search', search.trim());
      return apiFetch<{
        items: Array<any>;
        meta: { page: number; totalPages: number; total: number };
        summary: { all: number; published: number; draft: number; unpublished: number; featured: number };
      }>(`/gallery/admin/media?${qs.toString()}`);
    },
  });

  const { data: liveData } = useQuery({
    queryKey: ['admin-live-events'],
    queryFn: () => apiFetch<any>('/gallery/admin/live-events'),
  });

  const isYoutubeKind =
    mediaForm.mediaKind === MediaKind.YOUTUBE_VIDEO ||
    mediaForm.mediaKind === MediaKind.YOUTUBE_LIVE;

  const detectedYoutubeId = useMemo(
    () => (isYoutubeKind && mediaForm.externalUrl ? extractYouTubeVideoId(mediaForm.externalUrl) : null),
    [isYoutubeKind, mediaForm.externalUrl],
  );

  const localPreviewUrl = useMemo(() => {
    if (!mediaFile) return null;
    return URL.createObjectURL(mediaFile);
  }, [mediaFile]);

  const localThumbUrl = useMemo(() => {
    if (!thumbFile) return null;
    return URL.createObjectURL(thumbFile);
  }, [thumbFile]);

  function invalidateAllGalleryCaches() {
    qc.invalidateQueries({ queryKey: ['admin-gallery-media'] });
    qc.invalidateQueries({ queryKey: ['gallery-media'] });
    qc.invalidateQueries({ queryKey: ['admin-live-events'] });
    qc.invalidateQueries({ queryKey: ['gallery-live-events'] });
    qc.invalidateQueries({ queryKey: ['homepage'] });
  }

  function resetForm() {
    setEditingId(null);
    setEditingStatus(null);
    setMediaForm(INITIAL_MEDIA_FORM);
    setMediaFile(null);
    setThumbFile(null);
  }

  function startEdit(item: any) {
    setSectionTab('media');
    setEditingId(item.id);
    setEditingStatus(item.publicationStatus);
    setMediaForm({
      categorySlug: item.category?.slug || 'community-events',
      mediaKind: item.mediaKind,
      eventDate: item.eventDate ? item.eventDate.slice(0, 10) : '',
      titleEn: item.titleEn || '',
      titleGu: item.titleGu || '',
      titleHi: item.titleHi || '',
      descriptionEn: item.descriptionEn || '',
      externalUrl: item.externalUrl || '',
      isFeatured: Boolean(item.isFeatured),
    });
    setMediaFile(null);
    setThumbFile(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function submitMedia(publishFlag?: boolean) {
    if (!mediaForm.titleEn.trim()) {
      toast('English title is required.', 'error');
      return;
    }
    if (isYoutubeKind && !detectedYoutubeId) {
      toast('Please enter a valid official YouTube URL (watch?v=, youtu.be/, live/, embed/, or shorts/).', 'error');
      return;
    }
    if (!editingId && !isYoutubeKind && !mediaFile) {
      toast('Please select a file to upload.', 'error');
      return;
    }
    if (mediaFile && mediaForm.mediaKind === MediaKind.VIDEO_UPLOAD && mediaFile.size > 50 * 1024 * 1024) {
      toast('Video file cannot exceed 50 MB.', 'error');
      return;
    }
    if (mediaFile && mediaForm.mediaKind === MediaKind.IMAGE && mediaFile.size > 10 * 1024 * 1024) {
      toast('Image file cannot exceed 10 MB.', 'error');
      return;
    }

    setSavingAction(publishFlag === true ? 'publish' : publishFlag === false ? 'draft' : 'save');
    try {
      const fd = new FormData();
      fd.append('categorySlug', mediaForm.categorySlug);
      fd.append('mediaKind', mediaForm.mediaKind);
      fd.append('titleEn', mediaForm.titleEn.trim());
      if (mediaForm.titleGu.trim()) fd.append('titleGu', mediaForm.titleGu.trim());
      if (mediaForm.titleHi.trim()) fd.append('titleHi', mediaForm.titleHi.trim());
      if (mediaForm.descriptionEn.trim()) fd.append('descriptionEn', mediaForm.descriptionEn.trim());
      if (mediaForm.eventDate) fd.append('eventDate', mediaForm.eventDate);
      if (isYoutubeKind && mediaForm.externalUrl.trim()) {
        fd.append('externalUrl', mediaForm.externalUrl.trim());
      }
      fd.append('isFeatured', String(mediaForm.isFeatured));
      if (publishFlag !== undefined) {
        fd.append('isPublished', String(publishFlag));
      }
      if (mediaFile) fd.append('mediaFile', mediaFile);
      if (thumbFile) fd.append('thumbnailFile', thumbFile);

      if (editingId) {
        if (mediaFile || thumbFile) {
          const task = uploadWithProgress(`/gallery/admin/media/${editingId}`, fd, {
            method: 'PATCH',
            fileName: mediaFile?.name || thumbFile?.name || 'Gallery asset',
            fileSize: (mediaFile?.size || 0) + (thumbFile?.size || 0),
            onProgress: (pct) => setMediaUploadPct(pct),
          });
          setMediaCancelFn(() => task.abort);
          await task.promise;
        } else {
          await apiFetch(`/gallery/admin/media/${editingId}`, { method: 'PATCH', body: fd });
        }
        toast(
          publishFlag === true
            ? 'Media updated and published to public Gallery.'
            : publishFlag === false
              ? 'Media unpublished from public Gallery.'
              : 'Media changes saved.',
          'success',
        );
      } else {
        if (mediaFile || thumbFile) {
          const task = uploadWithProgress('/gallery/admin/media', fd, {
            method: 'POST',
            fileName: mediaFile?.name || thumbFile?.name || 'Gallery asset',
            fileSize: (mediaFile?.size || 0) + (thumbFile?.size || 0),
            onProgress: (pct) => setMediaUploadPct(pct),
          });
          setMediaCancelFn(() => task.abort);
          await task.promise;
        } else {
          await apiFetch('/gallery/admin/media', { method: 'POST', body: fd });
        }
        toast(
          publishFlag
            ? 'Media published and visible on public Gallery.'
            : 'Media saved as Draft (not visible publicly yet).',
          'success',
        );
      }
      invalidateAllGalleryCaches();
      resetForm();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to save media', 'error');
    } finally {
      setSavingAction(null);
      setMediaUploadPct(null);
      setMediaCancelFn(null);
    }
  }

  async function togglePublish(item: any) {
    const nextPub = !item.isPublished;
    try {
      await apiFetch(`/gallery/admin/media/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: nextPub }),
      });
      toast(
        nextPub
          ? `"${item.titleEn}" is now Published on public Gallery.`
          : `"${item.titleEn}" has been Unpublished from public Gallery.`,
        'success',
      );
      invalidateAllGalleryCaches();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Status update failed', 'error');
    }
  }

  async function toggleFeature(item: any) {
    const nextFeat = !item.isFeatured;
    try {
      await apiFetch(`/gallery/admin/media/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isFeatured: nextFeat }),
      });
      toast(
        nextFeat
          ? `"${item.titleEn}" marked as Featured.`
          : `"${item.titleEn}" removed from Featured.`,
        'success',
      );
      invalidateAllGalleryCaches();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Feature update failed', 'error');
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/gallery/admin/media/${deleteTarget.id}`, { method: 'DELETE' });
      toast('Media deleted.', 'info');
      setDeleteTarget(null);
      invalidateAllGalleryCaches();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    }
  }

  async function handleCreateLive(e: React.FormEvent) {
    e.preventDefault();
    if (!extractYouTubeVideoId(liveForm.youtubeUrl)) {
      toast('Enter a valid YouTube Live or YouTube Watch URL.', 'error');
      return;
    }
    try {
      const fd = new FormData();
      fd.append('titleEn', liveForm.titleEn);
      if (liveForm.titleGu) fd.append('titleGu', liveForm.titleGu);
      if (liveForm.titleHi) fd.append('titleHi', liveForm.titleHi);
      if (liveForm.descriptionEn) fd.append('descriptionEn', liveForm.descriptionEn);
      fd.append('youtubeUrl', liveForm.youtubeUrl);
      fd.append('status', liveForm.status);
      fd.append('scheduledStartAt', new Date(liveForm.scheduledStartAt).toISOString());
      if (liveForm.scheduledEndAt) {
        fd.append('scheduledEndAt', new Date(liveForm.scheduledEndAt).toISOString());
      }
      fd.append('isPublished', String(liveForm.isPublished));
      if (liveThumbFile) fd.append('thumbnailFile', liveThumbFile);

      await apiFetch('/gallery/admin/live-events', { method: 'POST', body: fd });
      toast('Live event created.', 'success');
      setLiveForm({
        titleEn: '',
        titleGu: '',
        titleHi: '',
        descriptionEn: '',
        youtubeUrl: '',
        status: LiveEventStatus.UPCOMING,
        scheduledStartAt: '',
        scheduledEndAt: '',
        isPublished: true,
      });
      setLiveThumbFile(null);
      invalidateAllGalleryCaches();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to create live event', 'error');
    }
  }

  async function updateLiveEvent(id: string, body: Record<string, unknown>) {
    try {
      await apiFetch(`/gallery/admin/live-events/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      toast('Live event updated.', 'success');
      invalidateAllGalleryCaches();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function deleteLiveEvent(id: string) {
    try {
      await apiFetch(`/gallery/admin/live-events/${id}`, { method: 'DELETE' });
      toast('Live event deleted.', 'info');
      invalidateAllGalleryCaches();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    }
  }

  const summary = mediaData?.summary;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5dfd0] pb-3.5">
        <p className="text-xs sm:text-sm text-[#475569]">
          Upload photos, approved videos, YouTube videos, and manage Live broadcasts.
        </p>

        <div className="flex gap-2">
          <Button
            size="sm"
            variant={sectionTab === 'media' ? 'primary' : 'outline'}
            onClick={() => setSectionTab('media')}
          >
            <Images className="h-4 w-4" /> Media Library ({summary?.all ?? 0})
          </Button>
          <Button
            size="sm"
            variant={sectionTab === 'live' ? 'primary' : 'outline'}
            onClick={() => setSectionTab('live')}
          >
            <Radio className="h-4 w-4 text-red-600" /> Live Events ({liveData?.all?.length ?? 0})
          </Button>
        </div>
      </div>

      {sectionTab === 'media' ? (
        <>
          {/* Compact 5-Row Dynamic Form */}
          <Card className="p-4 sm:p-5 space-y-3 border-[#d6cfc0]">
            <div className="flex items-center justify-between gap-2 border-b border-[#efeae0] pb-2.5">
              <h2 className="text-base font-bold text-[#101D35]">
                {editingId ? 'Edit Gallery Media' : 'Add Photo, Video, or YouTube Link'}
              </h2>
              {editingStatus && (
                <Badge tone={editingStatus === 'PUBLISHED' ? 'green' : editingStatus === 'DRAFT' ? 'gold' : 'slate'}>
                  Current: {editingStatus}
                </Badge>
              )}
            </div>

            {/* ROW 1: Category, Media Type, Event Date */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17243A] mb-1">Category</label>
                <Select
                  value={mediaForm.categorySlug}
                  onChange={(e) => setMediaForm({ ...mediaForm, categorySlug: e.target.value })}
                >
                  {categories?.map((c) => (
                    <option key={c.id} value={c.slug}>{c.nameEn} ({c.nameGu})</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17243A] mb-1">Media Type</label>
                <Select
                  value={mediaForm.mediaKind}
                  onChange={(e) => {
                    setMediaForm({ ...mediaForm, mediaKind: e.target.value as MediaKind });
                    setMediaFile(null);
                  }}
                >
                  <option value={MediaKind.YOUTUBE_VIDEO}>YouTube Video</option>
                  <option value={MediaKind.YOUTUBE_LIVE}>YouTube Live</option>
                  <option value={MediaKind.IMAGE}>Photo Upload</option>
                  <option value={MediaKind.VIDEO_UPLOAD}>Video Upload (MP4/WebM)</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17243A] mb-1">Event Date</label>
                <Input
                  type="date"
                  value={mediaForm.eventDate}
                  onChange={(e) => setMediaForm({ ...mediaForm, eventDate: e.target.value })}
                />
              </div>
            </div>

            {/* ROW 2: Multilingual Titles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#17243A] mb-1">Title (English) *</label>
                <Input
                  required
                  placeholder="e.g. Students' Convention 2026"
                  value={mediaForm.titleEn}
                  onChange={(e) => setMediaForm({ ...mediaForm, titleEn: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17243A] mb-1">Title (Gujarati)</label>
                <Input
                  placeholder="ગુજરાતી શીર્ષક"
                  value={mediaForm.titleGu}
                  onChange={(e) => setMediaForm({ ...mediaForm, titleGu: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#17243A] mb-1">Title (Hindi)</label>
                <Input
                  placeholder="हिंदी शीर्षक"
                  value={mediaForm.titleHi}
                  onChange={(e) => setMediaForm({ ...mediaForm, titleHi: e.target.value })}
                />
              </div>
            </div>

            {/* ROW 3: Description */}
            <div>
              <label className="block text-xs font-semibold text-[#17243A] mb-1">Description / Caption</label>
              <Textarea
                rows={2}
                placeholder="Brief event context or description..."
                value={mediaForm.descriptionEn}
                onChange={(e) => setMediaForm({ ...mediaForm, descriptionEn: e.target.value })}
              />
            </div>

            {/* ROW 4: Dynamic Media Input + Live Preview */}
            {isYoutubeKind ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start rounded-xl bg-[#F7F6F2] p-3 border border-[#e5dfd0]">
                <div className="lg:col-span-7 space-y-2">
                  <label className="block text-xs font-semibold text-[#17243A]">
                    Official YouTube URL *
                  </label>
                  <Input
                    placeholder="https://www.youtube.com/watch?v=... or youtu.be/... or /live/..."
                    value={mediaForm.externalUrl}
                    onChange={(e) => setMediaForm({ ...mediaForm, externalUrl: e.target.value })}
                  />
                  <div className="flex items-center gap-2 text-xs">
                    {mediaForm.externalUrl ? (
                      detectedYoutubeId ? (
                        <Badge tone="green">Valid YouTube ID: {detectedYoutubeId}</Badge>
                      ) : (
                        <Badge tone="red">Invalid YouTube URL format</Badge>
                      )
                    ) : (
                      <span className="text-[#475569]">
                        Supports watch?v=, youtu.be/, embed/, live/, and shorts/.
                      </span>
                    )}
                  </div>
                  <div className="pt-1">
                    <label className="block text-xs font-semibold text-[#17243A] mb-1">
                      Custom Thumbnail Override (Optional)
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setThumbFile(e.target.files?.[0] || null)}
                      className="text-xs block w-full"
                    />
                  </div>
                </div>
                <div className="lg:col-span-5">
                  {detectedYoutubeId ? (
                    <div className="space-y-1.5">
                      <div className="aspect-video w-full overflow-hidden rounded-lg border border-[#d6cfc0] bg-black">
                        <iframe
                          src={`https://www.youtube-nocookie.com/embed/${detectedYoutubeId}?rel=0`}
                          title="YouTube Preview"
                          className="h-full w-full"
                          allowFullScreen
                        />
                      </div>
                      {localThumbUrl && (
                        <img src={localThumbUrl} alt="Custom thumbnail" className="h-12 rounded border object-cover" />
                      )}
                    </div>
                  ) : (
                    <div className="aspect-video w-full rounded-lg border border-dashed border-[#d6cfc0] bg-white flex flex-col items-center justify-center text-xs text-[#475569]">
                      <Film className="h-6 w-6 mb-1 text-[#D6A84B]" />
                      YouTube preview appears here
                    </div>
                  )}
                </div>
              </div>
            ) : mediaForm.mediaKind === MediaKind.IMAGE ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center rounded-xl bg-[#F7F6F2] p-3 border border-[#e5dfd0]">
                <div>
                  <label className="block text-xs font-semibold text-[#17243A] mb-1">
                    Photo File (JPEG, PNG, WebP • Max 10 MB) {editingId ? '(Optional replacement)' : '*'}
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                    className="text-xs block w-full"
                  />
                </div>
                <div className="flex justify-end">
                  {localPreviewUrl ? (
                    <img src={localPreviewUrl} alt="Preview" className="h-24 w-40 rounded-lg object-cover border border-[#d6cfc0]" />
                  ) : (
                    <div className="h-24 w-40 rounded-lg border border-dashed border-[#d6cfc0] bg-white flex items-center justify-center text-xs text-[#475569]">
                      <ImageIcon className="h-5 w-5 mr-1 text-[#D6A84B]" /> Image preview
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#F7F6F2] p-3 border border-[#e5dfd0]">
                <div>
                  <label className="block text-xs font-semibold text-[#17243A] mb-1">
                    Video File (MP4, WebM, MOV • Max 50 MB) {editingId ? '(Optional)' : '*'}
                  </label>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                    className="text-xs block w-full"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#17243A] mb-1">
                    Video Thumbnail (Optional JPEG/PNG/WebP)
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setThumbFile(e.target.files?.[0] || null)}
                    className="text-xs block w-full"
                  />
                </div>
              </div>
            )}

            {savingAction && (mediaFile || thumbFile) && (
              <UploadLoader
                fileName={mediaFile?.name || thumbFile?.name || 'Gallery media'}
                fileSize={(mediaFile?.size || 0) + (thumbFile?.size || 0)}
                progress={mediaUploadPct}
                onCancel={mediaCancelFn || undefined}
              />
            )}

            {/* ROW 5: Feature Checkbox + Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-sm font-medium text-[#17243A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={mediaForm.isFeatured}
                  onChange={(e) => setMediaForm({ ...mediaForm, isFeatured: e.target.checked })}
                  className="h-4 w-4"
                />
                <span>Feature on Homepage & Featured Gallery</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {editingId ? (
                  <>
                    <Button size="sm" variant="outline" onClick={resetForm}>
                      Cancel Edit
                    </Button>
                    <ButtonLoader
                      size="sm"
                      variant="primary"
                      loading={savingAction === 'save'}
                      disabled={savingAction !== null}
                      loadingText="Saving..."
                      onClick={() => submitMedia(undefined)}
                    >
                      Save Changes
                    </ButtonLoader>
                    <ButtonLoader
                      size="sm"
                      variant="secondary"
                      loading={savingAction === 'publish' || savingAction === 'draft'}
                      disabled={savingAction !== null}
                      loadingText="Updating..."
                      onClick={() => submitMedia(editingStatus !== 'PUBLISHED')}
                    >
                      {editingStatus === 'PUBLISHED' ? 'Unpublish' : 'Publish Now'}
                    </ButtonLoader>
                  </>
                ) : (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      onClick={resetForm}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset
                    </Button>
                    <ButtonLoader
                      size="sm"
                      variant="outline"
                      loading={savingAction === 'draft'}
                      disabled={savingAction !== null}
                      loadingText="Saving..."
                      onClick={() => submitMedia(false)}
                    >
                      Save as Draft
                    </ButtonLoader>
                    <ButtonLoader
                      size="sm"
                      variant="gold"
                      loading={savingAction === 'publish'}
                      disabled={savingAction !== null}
                      loadingText="Publishing..."
                      onClick={() => submitMedia(true)}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Publish Now
                    </ButtonLoader>
                  </>
                )}
              </div>
            </div>
          </Card>

          {/* Compact Media List with Search, Category Filter, Status Filter & Pagination */}
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#101D35]">
                Gallery Media ({mediaData?.meta.total ?? 0})
              </h2>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(
                  [
                    ['ALL', `All (${summary?.all ?? 0})`],
                    ['PUBLISHED', `Published (${summary?.published ?? 0})`],
                    ['DRAFT', `Draft (${summary?.draft ?? 0})`],
                    ['UNPUBLISHED', `Unpublished (${summary?.unpublished ?? 0})`],
                    ['FEATURED', `Featured (${summary?.featured ?? 0})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setStatusFilter(key);
                      setPage(1);
                    }}
                    className={`rounded-full px-3 py-1 font-semibold border cursor-pointer transition-colors ${
                      statusFilter === key
                        ? 'bg-[#101D35] text-white border-[#101D35]'
                        : 'bg-[#F7F6F2] text-[#17243A] border-[#d6cfc0]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Input
                placeholder="Search by title, description, or category..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              <Select
                value={filterCat}
                onChange={(e) => {
                  setFilterCat(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Categories</option>
                {categories?.map((c) => (
                  <option key={c.id} value={c.slug}>{c.nameEn}</option>
                ))}
              </Select>
            </div>

            {mediaLoading && <Skeleton className="h-36" />}
            {!mediaLoading && (!mediaData?.items || mediaData.items.length === 0) && (
              <EmptyState title="No media items match these filters" />
            )}

            <div className="divide-y divide-[#efeae0]">
              {mediaData?.items?.map((m) => (
                <div
                  key={m.id}
                  className="py-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative h-14 w-24 shrink-0 rounded-lg overflow-hidden bg-[#101D35] border border-[#e5dfd0]">
                      {m.thumbnailUrl ? (
                        <img src={m.thumbnailUrl} alt={m.titleEn} className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-[#D6A84B]">
                          <Film className="h-5 w-5" />
                        </div>
                      )}
                      {m.mediaKind !== MediaKind.IMAGE && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/35">
                          <Play className="h-4 w-4 text-white fill-current" />
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm text-[#101D35] truncate">{m.titleEn}</span>
                        <Badge
                          tone={
                            m.publicationStatus === 'PUBLISHED'
                              ? 'green'
                              : m.publicationStatus === 'DRAFT'
                                ? 'gold'
                                : 'slate'
                          }
                        >
                          {m.publicationStatus}
                        </Badge>
                        {m.isFeatured && <Badge tone="navy">Featured</Badge>}
                      </div>
                      <div className="text-xs text-[#475569] mt-0.5 truncate">
                        {m.category?.nameEn} • {m.mediaKind}
                        {m.eventDate ? ` • ${new Date(m.eventDate).toLocaleDateString()}` : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <Button size="sm" variant="ghost" onClick={() => setPreviewItem(m)} title="Preview">
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => startEdit(m)} title="Edit">
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant={m.isPublished ? 'outline' : 'secondary'}
                      onClick={() => togglePublish(m)}
                    >
                      {m.isPublished ? 'Unpublish' : 'Publish'}
                    </Button>
                    <Button
                      size="sm"
                      variant={m.isFeatured ? 'gold' : 'outline'}
                      onClick={() => toggleFeature(m)}
                    >
                      <Star className="h-3.5 w-3.5" />
                      {m.isFeatured ? 'Featured' : 'Feature'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTarget(m)}
                      aria-label="Delete"
                    >
                      <Trash2 className="h-4 w-4 text-red-700" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {mediaData?.meta && (
              <Pagination
                page={mediaData.meta.page}
                totalPages={mediaData.meta.totalPages}
                onPageChange={setPage}
              />
            )}
          </Card>
        </>
      ) : (
        /* LIVE EVENTS MANAGER */
        <Card className="p-4 sm:p-5 space-y-4">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
            <Radio className="h-5 w-5 text-red-700" /> Live Events Manager
          </h2>
          <form onSubmit={handleCreateLive} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input required placeholder="Event Title (English) *" value={liveForm.titleEn} onChange={(e) => setLiveForm({ ...liveForm, titleEn: e.target.value })} />
              <Input placeholder="Title (Gujarati)" value={liveForm.titleGu} onChange={(e) => setLiveForm({ ...liveForm, titleGu: e.target.value })} />
              <Input placeholder="Title (Hindi)" value={liveForm.titleHi} onChange={(e) => setLiveForm({ ...liveForm, titleHi: e.target.value })} />
            </div>
            <Textarea rows={2} placeholder="Event description..." value={liveForm.descriptionEn} onChange={(e) => setLiveForm({ ...liveForm, descriptionEn: e.target.value })} />
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Input required placeholder="YouTube Live / Watch URL *" value={liveForm.youtubeUrl} onChange={(e) => setLiveForm({ ...liveForm, youtubeUrl: e.target.value })} />
              <Select value={liveForm.status} onChange={(e) => setLiveForm({ ...liveForm, status: e.target.value as LiveEventStatus })}>
                <option value={LiveEventStatus.UPCOMING}>Upcoming</option>
                <option value={LiveEventStatus.LIVE}>Live Now</option>
                <option value={LiveEventStatus.COMPLETED}>Completed Recording</option>
              </Select>
              <Input type="datetime-local" required value={liveForm.scheduledStartAt} onChange={(e) => setLiveForm({ ...liveForm, scheduledStartAt: e.target.value })} />
              <Input type="datetime-local" value={liveForm.scheduledEndAt} onChange={(e) => setLiveForm({ ...liveForm, scheduledEndAt: e.target.value })} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-xs font-medium flex items-center gap-2">
                <span>Thumbnail (Optional):</span>
                <input type="file" accept="image/*" onChange={(e) => setLiveThumbFile(e.target.files?.[0] || null)} />
              </label>
              <Button type="submit" variant="gold" size="sm">Add Live Event</Button>
            </div>
          </form>

          <div className="divide-y divide-[#efeae0] pt-2">
            {liveData?.all?.map((ev: any) => (
              <div key={ev.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <div className="font-bold text-[#101D35]">{ev.titleEn}</div>
                  <div className="text-xs text-[#475569]">
                    {new Date(ev.scheduledStartAt).toLocaleString()} • {ev.isPublished ? 'Published' : 'Hidden'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={ev.status === 'LIVE' ? 'red' : ev.status === 'UPCOMING' ? 'gold' : 'slate'}>
                    {ev.status}
                  </Badge>
                  <Button size="sm" variant="outline" onClick={() => updateLiveEvent(ev.id, { status: LiveEventStatus.LIVE })}>
                    Mark LIVE
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => updateLiveEvent(ev.id, { status: LiveEventStatus.COMPLETED })}>
                    Completed
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => updateLiveEvent(ev.id, { isPublished: !ev.isPublished })}>
                    {ev.isPublished ? 'Unpublish' : 'Publish'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => deleteLiveEvent(ev.id)}>
                    <Trash2 className="h-4 w-4 text-red-700" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewItem(null)}
          role="dialog"
          aria-modal="true"
        >
          <Card
            className="max-w-3xl w-full overflow-hidden bg-[#101D35] text-white border-[#D6A84B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
              <div className="font-bold text-sm truncate">{previewItem.titleEn}</div>
              <button type="button" onClick={() => setPreviewItem(null)} className="p-1 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="aspect-video bg-black flex items-center justify-center">
              {previewItem.embedUrl ? (
                <iframe
                  src={previewItem.embedUrl}
                  title={previewItem.titleEn}
                  className="h-full w-full"
                  allowFullScreen
                />
              ) : previewItem.mediaKind === MediaKind.VIDEO_UPLOAD ? (
                <video controls src={previewItem.mediaUrl} className="h-full w-full" />
              ) : (
                <img src={previewItem.mediaUrl} alt={previewItem.titleEn} className="max-h-full object-contain" />
              )}
            </div>
            <div className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>{previewItem.category?.nameEn} • {previewItem.publicationStatus}</span>
              {previewItem.watchUrl && (
                <a
                  href={previewItem.watchUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[#D6A84B] font-semibold hover:underline"
                >
                  Open Source <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete gallery media?"
        description={`Are you sure you want to delete "${deleteTarget?.titleEn || ''}"? It will be removed from both public Gallery and Admin Media Library.`}
        confirmLabel="Delete Media"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
