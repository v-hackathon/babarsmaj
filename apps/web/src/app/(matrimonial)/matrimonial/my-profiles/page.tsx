'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Edit3, Eye, EyeOff, PlusCircle, RefreshCw, Star, Trash2, X, ZoomIn } from 'lucide-react';
import { API_BASE, apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { BiodataPhotoCropper } from '@/components/matrimonial/BiodataPhotoCropper';
import { MatrimonialPhotoImage } from '@/components/matrimonial/MatrimonialPhotoImage';
import { computeAgeFromDob } from '@/components/matrimonial/MatrimonialGuidelinesBanner';
import { Badge, Button, Card, ConfirmDialog, EmptyState, Input, Textarea } from '@/components/ui/primitives';
import {
  ButtonLoader,
  MatrimonialCardSkeleton,
  UploadLoader,
} from '@/components/loading';

function photoStatusMeta(ph: any): { label: string; tone: 'green' | 'red' | 'gold' | 'slate' } {
  const status = ph.status || (ph.isApproved ? 'APPROVED' : 'PENDING');
  if (status === 'APPROVED') return { label: 'Approved', tone: 'green' };
  if (status === 'REJECTED') return { label: 'Rejected', tone: 'red' };
  if (status === 'PROCESSING') return { label: 'Processing', tone: 'slate' };
  return { label: 'Pending Review', tone: 'gold' };
}

export default function MyMatrimonialProfilesPage() {
  const { locale, toast, dict } = useApp();
  const qc = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Record<string, any>>({});
  const [stagedFiles, setStagedFiles] = useState<Record<string, File | null>>({});
  const [cropResetSignals, setCropResetSignals] = useState<Record<string, number>>({});
  const [uploadingProfileId, setUploadingProfileId] = useState<string | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadCancelFn, setUploadCancelFn] = useState<(() => void) | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deletePhotoTarget, setDeletePhotoTarget] = useState<{ profileId: string; photoId: string } | null>(null);
  const [viewPhoto, setViewPhoto] = useState<any | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<{ profileId: string; photo: any } | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacing, setReplacing] = useState(false);

  const { data: myProfiles, isLoading } = useQuery({
    queryKey: ['matrimonial-mine'],
    queryFn: () => apiFetch<Array<any>>('/matrimonial/me'),
  });

  function startEdit(p: any) {
    setEditingId(p.id);
    setEditForm({
      profileFor: p.profileFor,
      dateOfBirth: p.dateOfBirth ? p.dateOfBirth.slice(0, 10) : '',
      education: p.education || '',
      occupation: p.occupation || '',
      annualIncomeRange: p.annualIncomeRange || '',
      city: p.city || '',
      nativeVillage: p.nativeVillage || '',
      aboutSelf: p.aboutSelf || '',
      partnerExpectations: p.preferences?.partnerExpectations || '',
      contactShareConsent: Boolean(p.contactShareConsent),
      photoShareConsent: p.photoShareConsent !== false,
    });
  }

  async function saveEdit(profileId: string) {
    const recalculated = computeAgeFromDob(editForm.dateOfBirth);
    const minAge = editForm.profileFor === 'GROOM' ? 21 : 18;
    if (recalculated === null || recalculated < minAge) {
      toast(`Minimum legal age for ${editForm.profileFor} is ${minAge} years.`, 'error');
      return;
    }

    try {
      const { profileFor: _ignore, ...payload } = editForm;
      const res = await apiFetch<any>(`/matrimonial/profiles/${profileId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      toast(
        res.status === 'PENDING_APPROVAL'
          ? 'Profile updated and queued for Matrimonial Committee re-review.'
          : 'Matrimonial profile & privacy updated.',
        'success',
      );
      setEditingId(null);
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  }

  async function toggleVisibility(p: any) {
    const nextStatus = p.status === 'APPROVED' ? 'DEACTIVATED' : 'APPROVED';
    try {
      await apiFetch(`/matrimonial/profiles/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast(`Profile visibility set to ${nextStatus === 'DEACTIVATED' ? 'Hidden' : 'Visible'}.`, 'success');
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    }
  }

  async function confirmDeleteProfile() {
    if (!deleteTargetId) return;
    try {
      await apiFetch(`/matrimonial/profiles/${deleteTargetId}`, { method: 'DELETE' });
      toast('Matrimonial profile deleted safely.', 'info');
      setDeleteTargetId(null);
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    }
  }

  async function uploadCroppedPhoto(profileId: string) {
    const file = stagedFiles[profileId];
    if (!file || uploadingProfileId) return;
    setUploadingProfileId(profileId);
    setUploadPct(0);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const task = uploadWithProgress(`/matrimonial/profiles/${profileId}/photos`, fd, {
        fileName: file.name,
        fileSize: file.size,
        label: 'Uploading matrimonial photo',
        onProgress: (pct) => setUploadPct(pct),
      });
      setUploadCancelFn(() => task.abort);
      await task.promise;
      toast('Photograph uploaded for Matrimonial Committee review.', 'success');
      setStagedFiles((prev) => ({ ...prev, [profileId]: null }));
      setCropResetSignals((prev) => ({ ...prev, [profileId]: (prev[profileId] || 0) + 1 }));
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
      qc.invalidateQueries({ queryKey: ['matrimonial-browse'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingProfileId(null);
      setUploadPct(null);
      setUploadCancelFn(null);
    }
  }

  async function submitReplacePhoto() {
    if (!replaceTarget || !replaceFile) return;
    setReplacing(true);
    const fd = new FormData();
    fd.append('file', replaceFile);
    try {
      await apiFetch(
        `/matrimonial/profiles/${replaceTarget.profileId}/photos/${replaceTarget.photo.id}/replace`,
        { method: 'POST', body: fd },
      );
      toast('Replacement photograph submitted for committee moderation.', 'success');
      setReplaceTarget(null);
      setReplaceFile(null);
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
      qc.invalidateQueries({ queryKey: ['matrimonial-browse'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Replacement failed', 'error');
    } finally {
      setReplacing(false);
    }
  }

  async function setPrimary(profileId: string, photoId: string) {
    try {
      await apiFetch(`/matrimonial/profiles/${profileId}/photos/${photoId}/primary`, { method: 'PATCH' });
      toast('Primary photo updated.', 'success');
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
      qc.invalidateQueries({ queryKey: ['matrimonial-browse'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update primary photo', 'error');
    }
  }

  async function confirmRemovePhoto() {
    if (!deletePhotoTarget) return;
    try {
      await apiFetch(
        `/matrimonial/profiles/${deletePhotoTarget.profileId}/photos/${deletePhotoTarget.photoId}`,
        { method: 'DELETE' },
      );
      toast('Photo removed.', 'info');
      setDeletePhotoTarget(null);
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
      qc.invalidateQueries({ queryKey: ['matrimonial-browse'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not remove photo', 'error');
    }
  }

  if (isLoading) return <MatrimonialCardSkeleton count={3} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-[#101D35]">{dict.matrimonialShell.myProfiles}</h2>
        <Link href="/matrimonial/create">
          <Button size="sm" variant="gold">
            <PlusCircle className="h-4 w-4" /> {dict.matrimonialShell.createBiodata}
          </Button>
        </Link>
      </div>

      {!myProfiles?.length ? (
        <EmptyState title="You haven't created a matrimonial biodata profile yet" />
      ) : (
        <div className="space-y-5">
          {myProfiles.map((p) => {
            const editAge = editingId === p.id ? computeAgeFromDob(editForm.dateOfBirth) : null;
            return (
              <Card key={p.id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeae0] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-[#101D35]">{p.fullName}</h3>
                      <span className="font-mono text-xs text-[#475569]">({p.profileCode})</span>
                      <Badge tone={p.status === 'APPROVED' ? 'green' : p.status === 'REJECTED' ? 'red' : 'gold'}>
                        {p.status === 'DEACTIVATED' ? 'HIDDEN' : p.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#475569] mt-0.5">
                      {p.age} yrs • {p.education} • {p.occupation} • {p.city}, {p.state}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(p.status === 'APPROVED' || p.status === 'DEACTIVATED') && (
                      <Button size="sm" variant="outline" onClick={() => toggleVisibility(p)}>
                        {p.status === 'APPROVED' ? (
                          <><EyeOff className="h-3.5 w-3.5" /> Hide Profile</>
                        ) : (
                          <><Eye className="h-3.5 w-3.5" /> Reactivate</>
                        )}
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => (editingId === p.id ? setEditingId(null) : startEdit(p))}>
                      <Edit3 className="h-3.5 w-3.5" /> {editingId === p.id ? 'Close Editor' : 'Edit Profile'}
                    </Button>
                    <a
                      href={`${API_BASE}/matrimonial/profiles/${p.id}/biodata-pdf?locale=${locale}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Button size="sm" variant="primary">
                        <Download className="h-3.5 w-3.5" /> Biodata PDF
                      </Button>
                    </a>
                    <Button size="sm" variant="danger" onClick={() => setDeleteTargetId(p.id)}>
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </Button>
                  </div>
                </div>

                {p.status === 'REJECTED' && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-900 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong>Profile Rejected:</strong> {p.moderationNote || 'Please update details and resubmit.'}
                    </div>
                    {editingId !== p.id && (
                      <Button size="sm" variant="gold" onClick={() => startEdit(p)}>
                        <Edit3 className="h-3.5 w-3.5" /> Edit &amp; Resubmit
                      </Button>
                    )}
                  </div>
                )}

                {p.status === 'SUSPENDED' && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-900">
                    <strong>Profile Suspended:</strong> {p.moderationNote || 'Please contact the Matrimonial Committee.'}
                  </div>
                )}

                {p.status === 'PENDING_APPROVAL' && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                    Your biodata is currently pending Matrimonial Committee review before appearing in Browse Profiles.
                  </div>
                )}

                {editingId === p.id && (
                  <div className="rounded-xl bg-[#F7F6F2] p-4 space-y-3 border border-[#e5dfd0]">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-xs font-semibold">Date of Birth</label>
                          {editAge !== null && <Badge tone="navy">{editAge} yrs</Badge>}
                        </div>
                        <Input type="date" value={editForm.dateOfBirth} onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Education</label>
                        <Input value={editForm.education} onChange={(e) => setEditForm({ ...editForm, education: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Occupation</label>
                        <Input value={editForm.occupation} onChange={(e) => setEditForm({ ...editForm, occupation: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Annual Income</label>
                        <Input value={editForm.annualIncomeRange} onChange={(e) => setEditForm({ ...editForm, annualIncomeRange: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">City</label>
                        <Input value={editForm.city} onChange={(e) => setEditForm({ ...editForm, city: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Native Village</label>
                        <Input value={editForm.nativeVillage} onChange={(e) => setEditForm({ ...editForm, nativeVillage: e.target.value })} />
                      </div>
                    </div>
                    <Textarea rows={2} placeholder="About candidate" value={editForm.aboutSelf} onChange={(e) => setEditForm({ ...editForm, aboutSelf: e.target.value })} />
                    <Textarea rows={2} placeholder="Partner expectations" value={editForm.partnerExpectations} onChange={(e) => setEditForm({ ...editForm, partnerExpectations: e.target.value })} />
                    <div className="flex flex-col sm:flex-row gap-3 text-xs">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={editForm.photoShareConsent} onChange={(e) => setEditForm({ ...editForm, photoShareConsent: e.target.checked })} />
                        <span>Display approved photos publicly to verified members &amp; in PDF</span>
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={editForm.contactShareConsent} onChange={(e) => setEditForm({ ...editForm, contactShareConsent: e.target.checked })} />
                        <span>Share contacts on mutual acceptance</span>
                      </label>
                    </div>
                    <Button size="sm" onClick={() => saveEdit(p.id)}>Save Profile Changes</Button>
                  </div>
                )}

                {/* Existing Photos Grid (ONLY shown when photos actually exist; no empty placeholder) */}
                {p.photos && p.photos.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {p.photos.map((ph: any) => {
                      const meta = photoStatusMeta(ph);
                      const status = ph.status || (ph.isApproved ? 'APPROVED' : 'PENDING');
                      return (
                        <div key={ph.id} className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-2.5 space-y-2">
                          <div className="relative group">
                            <MatrimonialPhotoImage
                              src={ph.signedUrl}
                              alt={`${p.fullName} photograph`}
                              fallbackText={p.fullName}
                              containerClassName="w-full h-44 rounded-lg border border-[#e5dfd0]"
                              className="w-full h-full object-cover object-top"
                              onClick={() => setViewPhoto(ph)}
                            />
                            <button
                              type="button"
                              onClick={() => setViewPhoto(ph)}
                              className="absolute bottom-2 right-2 rounded-md bg-black/70 px-2 py-1 text-[10px] font-medium text-white flex items-center gap-1 hover:bg-black/85"
                            >
                              <ZoomIn className="h-3 w-3" /> View
                            </button>
                            {ph.isPrimary && (
                              <span className="absolute top-2 left-2 rounded-full bg-[#101D35] px-2 py-0.5 text-[10px] font-bold text-[#D6A84B]">
                                Primary
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-1 text-[11px]">
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                            {ph.sizeBytes ? (
                              <span className="text-[#475569]">
                                {Math.max(1, Math.round(ph.sizeBytes / 1024))} KB
                              </span>
                            ) : null}
                          </div>

                          {status === 'REJECTED' && (
                            <div className="rounded-lg bg-red-50 border border-red-200 p-2 text-[11px] text-red-900">
                              <strong className="block">Rejected by Moderator:</strong>
                              <span>{ph.rejectionReason || 'Does not meet community photo guidelines.'}</span>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#e5dfd0]">
                            {!ph.isPrimary && status !== 'REJECTED' && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="px-2 py-1 min-h-[30px] text-[11px]"
                                onClick={() => setPrimary(p.id, ph.id)}
                              >
                                <Star className="h-3 w-3" /> Set Primary
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant={status === 'REJECTED' ? 'gold' : 'outline'}
                              className="px-2 py-1 min-h-[30px] text-[11px]"
                              onClick={() => {
                                setReplaceTarget({ profileId: p.id, photo: ph });
                                setReplaceFile(null);
                              }}
                            >
                              <RefreshCw className="h-3 w-3" /> {status === 'REJECTED' ? 'Replace & Resubmit' : 'Replace'}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="px-2 py-1 min-h-[30px] text-[11px] text-red-700 ml-auto"
                              aria-label="Remove photo"
                              onClick={() => setDeletePhotoTarget({ profileId: p.id, photoId: ph.id })}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Direct Photo Upload Interface */}
                <div className="space-y-2">
                  <BiodataPhotoCropper
                    label={p.photos?.length ? 'Add Another Biodata Photograph (max 5)' : 'Upload Candidate Photograph'}
                    resetSignal={cropResetSignals[p.id]}
                    onPhotoReady={(file) => setStagedFiles((prev) => ({ ...prev, [p.id]: file }))}
                  />
                  {stagedFiles[p.id] && (
                    <div className="space-y-2">
                      {uploadingProfileId === p.id && (
                        <UploadLoader
                          fileName={stagedFiles[p.id]?.name || 'Biodata photo'}
                          fileSize={stagedFiles[p.id]?.size}
                          progress={uploadPct}
                          onCancel={uploadCancelFn || undefined}
                        />
                      )}
                      <ButtonLoader
                        size="sm"
                        variant="gold"
                        loading={uploadingProfileId === p.id}
                        loadingText="Uploading..."
                        onClick={() => uploadCroppedPhoto(p.id)}
                      >
                        Upload Cropped Photograph
                      </ButtonLoader>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete Matrimonial Profile?"
        description="This will remove your profile from all public search results, withdraw any pending interest requests, close active match conversations, and retain only anonymized audit history per privacy retention rules. This action cannot be undone."
        confirmLabel="Yes, Delete Profile"
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={confirmDeleteProfile}
      />

      <ConfirmDialog
        open={Boolean(deletePhotoTarget)}
        title="Remove Photograph?"
        description="This photograph will be removed from your matrimonial profile and archived from public display."
        confirmLabel="Yes, Remove Photo"
        onCancel={() => setDeletePhotoTarget(null)}
        onConfirm={confirmRemovePhoto}
      />

      {viewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setViewPhoto(null)}
        >
          <Card className="w-full max-w-lg p-5 space-y-3" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-2">
              <div className="flex items-center gap-2">
                <Badge tone={photoStatusMeta(viewPhoto).tone}>{photoStatusMeta(viewPhoto).label}</Badge>
                {viewPhoto.isPrimary && <Badge tone="navy">Primary</Badge>}
              </div>
              <button type="button" onClick={() => setViewPhoto(null)} className="p-1 rounded-lg bg-[#F7F6F2]">
                <X className="h-4 w-4 text-[#101D35]" />
              </button>
            </div>
            <MatrimonialPhotoImage
              src={viewPhoto.signedUrl}
              alt="Matrimonial photograph preview"
              containerClassName="w-full max-h-[65vh] rounded-xl bg-[#101D35] flex items-center justify-center"
              className="max-h-[65vh] w-auto object-contain mx-auto"
            />
            {viewPhoto.rejectionReason && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-900">
                <strong>Rejection Reason:</strong> {viewPhoto.rejectionReason}
              </div>
            )}
            <div className="text-[11px] text-[#475569] flex flex-wrap justify-between gap-2">
              <span>Uploaded: {new Date(viewPhoto.createdAt).toLocaleString()}</span>
              <span>{viewPhoto.mimeType} • {Math.max(1, Math.round((viewPhoto.sizeBytes || 0) / 1024))} KB</span>
            </div>
          </Card>
        </div>
      )}

      {replaceTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          onClick={() => setReplaceTarget(null)}
        >
          <Card className="w-full max-w-xl p-5 space-y-4" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-2">
              <h3 className="text-base font-bold text-[#101D35]">Replace &amp; Resubmit Photograph</h3>
              <button type="button" onClick={() => setReplaceTarget(null)} className="p-1 rounded-lg bg-[#F7F6F2]">
                <X className="h-4 w-4 text-[#101D35]" />
              </button>
            </div>
            {replaceTarget.photo.rejectionReason && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-2.5 text-xs text-red-900">
                <strong>Previous rejection feedback:</strong> {replaceTarget.photo.rejectionReason}
              </div>
            )}
            <BiodataPhotoCropper
              label="Select & Frame Replacement Image (JPG, PNG, WebP • max 5MB)"
              onPhotoReady={(file) => setReplaceFile(file)}
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setReplaceTarget(null)}>Cancel</Button>
              <Button size="sm" variant="gold" disabled={!replaceFile || replacing} onClick={submitReplacePhoto}>
                {replacing ? 'Submitting...' : 'Submit Replacement Photo'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
