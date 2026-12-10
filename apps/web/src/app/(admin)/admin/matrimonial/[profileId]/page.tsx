'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  History,
  Image as ImageIcon,
  RefreshCw,
  RotateCcw,
  Trash2,
  UserCheck,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { BiodataPhotoCropper } from '@/components/matrimonial/BiodataPhotoCropper';
import { MatrimonialPhotoImage, profileStatusTone } from '@/components/matrimonial/MatrimonialPhotoImage';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';

function photoTone(status: string): 'green' | 'red' | 'gold' | 'slate' {
  if (status === 'APPROVED') return 'green';
  if (status === 'REJECTED' || status === 'DELETED') return 'red';
  if (status === 'PROCESSING') return 'slate';
  return 'gold';
}

export default function AdminViewMatrimonialProfilePage() {
  const params = useParams<{ profileId: string }>();
  const profileId = params?.profileId;
  const { toast } = useApp();
  const qc = useQueryClient();

  const [busy, setBusy] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<any | null>(null);
  const [removePhotoTarget, setRemovePhotoTarget] = useState<any | null>(null);
  const [replacePhotoTarget, setReplacePhotoTarget] = useState<any | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [reasonAction, setReasonAction] = useState<'REJECTED' | 'SUSPENDED' | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [deleteProfileOpen, setDeleteProfileOpen] = useState(false);

  const { data: profile, isLoading, error } = useQuery({
    queryKey: ['admin-matrimonial-profile-detail', profileId],
    queryFn: () => apiFetch<any>(`/matrimonial/admin/profiles/${profileId}`),
    enabled: Boolean(profileId),
  });

  function refreshAll() {
    qc.invalidateQueries({ queryKey: ['admin-matrimonial-profile-detail', profileId] });
    qc.invalidateQueries({ queryKey: ['admin-matrimonial'] });
    qc.invalidateQueries({ queryKey: ['matrimonial-browse'] });
    qc.invalidateQueries({ queryKey: ['matrimonial-detail', profileId] });
    qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
  }

  async function handleProfileAction(nextStatus: string, note?: string) {
    if (!profileId) return;
    setBusy(true);
    try {
      await apiFetch(`/matrimonial/admin/profiles/${profileId}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, moderationNote: note }),
      });
      toast(
        nextStatus === 'APPROVED'
          ? 'Profile and all currently attached photographs approved.'
          : `Profile updated to ${nextStatus}.`,
        'success',
      );
      setReasonAction(null);
      setReasonText('');
      refreshAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore() {
    if (!profileId) return;
    setBusy(true);
    try {
      await apiFetch(`/matrimonial/admin/profiles/${profileId}/restore`, {
        method: 'POST',
        body: JSON.stringify({ targetStatus: 'APPROVED', moderationNote: 'Restored inside View Profile' }),
      });
      toast('Profile restored and approved.', 'success');
      refreshAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Restore failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteProfile() {
    if (!profileId) return;
    setBusy(true);
    try {
      await apiFetch(`/matrimonial/admin/profiles/${profileId}`, {
        method: 'DELETE',
        body: JSON.stringify({ reason: 'Deleted from Admin View Profile' }),
      });
      toast('Profile deleted and archived safely.', 'info');
      setDeleteProfileOpen(false);
      refreshAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleApproveSinglePhoto(photoId: string) {
    setBusy(true);
    try {
      await apiFetch(`/matrimonial/admin/photos/${photoId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'APPROVED' }),
      });
      toast('Photograph approved for public visibility.', 'success');
      refreshAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Photo approval failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemovePhoto() {
    if (!removePhotoTarget || !profileId) return;
    setBusy(true);
    try {
      await apiFetch(`/matrimonial/admin/profiles/${profileId}/photos/${removePhotoTarget.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ reason: 'Removed by administrator inside View Profile' }),
      });
      toast('Photograph removed and immediately invalidated from public listings.', 'info');
      setRemovePhotoTarget(null);
      if (lightboxPhoto?.id === removePhotoTarget.id) setLightboxPhoto(null);
      refreshAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Removal failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleReplacePhoto() {
    if (!replacePhotoTarget || !replaceFile || !profileId) return;
    setBusy(true);
    const fd = new FormData();
    fd.append('file', replaceFile);
    try {
      await apiFetch(`/matrimonial/admin/profiles/${profileId}/photos/${replacePhotoTarget.id}/replace`, {
        method: 'POST',
        body: fd,
      });
      toast('Photograph replaced cleanly.', 'success');
      setReplacePhotoTarget(null);
      setReplaceFile(null);
      refreshAll();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Replacement failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) return <Skeleton className="h-80" />;
  if (error || !profile) {
    return (
      <div className="space-y-4">
        <Link href="/admin/matrimonial">
          <Button size="sm" variant="outline"><ArrowLeft className="h-4 w-4" /> Back to Profile Approvals</Button>
        </Link>
        <EmptyState title="Matrimonial profile not found" />
      </div>
    );
  }

  const isDeleted = profile.status === 'DELETED';
  const canRestore = ['REJECTED', 'SUSPENDED', 'DELETED', 'DEACTIVATED'].includes(profile.status);

  return (
    <div className="space-y-5">
      <Breadcrumbs
        items={[
          { label: 'Admin', href: '/admin' },
          { label: 'Matrimonial Moderation', href: '/admin/matrimonial' },
          { label: `${profile.fullName} (${profile.profileCode})` },
        ]}
      />

      {/* Administrative Actions Header */}
      <Card className="p-4 sm:p-5 bg-white flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/admin/matrimonial">
              <Button size="sm" variant="outline">
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </Button>
            </Link>
            <h1 className="text-xl font-bold text-[#101F3B]">{profile.fullName}</h1>
            <span className="font-mono text-xs text-[#475569]">{profile.profileCode}</span>
            <Badge tone="navy">{profile.profileFor}</Badge>
            <Badge tone={profileStatusTone(profile.status)}>{profile.status}</Badge>
          </div>
          <p className="text-xs text-[#475569]">
            Created {new Date(profile.createdAt).toLocaleString()}
            {profile.approvedAt && profile.approvedBy
              ? ` • Approved ${new Date(profile.approvedAt).toLocaleDateString()} by ${profile.approvedBy.fullName}`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profile.status === 'PENDING_APPROVAL' && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => handleProfileAction('APPROVED')}>
              <CheckCircle2 className="h-4 w-4" /> Approve Profile
            </Button>
          )}
          {canRestore && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={handleRestore}>
              <RotateCcw className="h-4 w-4" /> Restore Profile
            </Button>
          )}
          {profile.status !== 'REJECTED' && !isDeleted && (
            <Button
              size="sm"
              variant="outline"
              className="text-red-700 border-red-200 hover:border-red-500"
              disabled={busy}
              onClick={() => {
                setReasonAction('REJECTED');
                setReasonText('');
              }}
            >
              <XCircle className="h-4 w-4" /> Reject
            </Button>
          )}
          {(profile.status === 'APPROVED' || profile.status === 'PENDING_APPROVAL') && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setReasonAction('SUSPENDED');
                setReasonText('');
              }}
            >
              <Ban className="h-4 w-4" /> Suspend
            </Button>
          )}
          {!isDeleted && (
            <Button size="sm" variant="danger" disabled={busy} onClick={() => setDeleteProfileOpen(true)}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          )}
        </div>
      </Card>

      {profile.moderationNote && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950">
          <strong>Latest Administrative Note / Reason:</strong> {profile.moderationNote}
        </div>
      )}

      {/* Photograph Gallery */}
      <Card className="p-5 space-y-4 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#efeae0] pb-2.5">
          <div>
            <h2 className="text-base font-bold text-[#101F3B] flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-[#DDAA43]" /> Profile Photograph Gallery ({profile.photos?.length || 0})
            </h2>
            <p className="text-xs text-[#475569]">
              Approving a profile automatically approves attached photos. New photos uploaded later stay pending until reviewed here.
            </p>
          </div>
        </div>

        {!profile.photos?.length ? (
          <EmptyState title="No active photographs on this profile" />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {profile.photos.map((ph: any) => (
              <div key={ph.id} className="rounded-xl border border-[#e5dfd0] bg-[#F7F5F0] p-3 space-y-2.5">
                <div className="relative h-56 rounded-lg overflow-hidden bg-[#101F3B]">
                  <MatrimonialPhotoImage
                    src={ph.signedUrl}
                    alt={`${profile.fullName} photograph`}
                    fallbackText={profile.fullName}
                    containerClassName="h-full w-full"
                    className="h-full w-full object-cover object-top"
                    onClick={() => setLightboxPhoto(ph)}
                  />
                  <div className="absolute top-2 left-2 flex gap-1.5">
                    <Badge tone={photoTone(ph.status)}>{ph.status}</Badge>
                    {ph.isPrimary && <Badge tone="navy">Primary</Badge>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(ph)}
                    className="absolute bottom-2 right-2 rounded-md bg-black/70 px-2 py-1 text-[11px] font-medium text-white flex items-center gap-1 hover:bg-black/85"
                  >
                    <ZoomIn className="h-3 w-3" /> Full Size
                  </button>
                </div>

                <div className="text-[11px] text-[#475569] flex justify-between gap-2">
                  <span>Uploaded {new Date(ph.createdAt).toLocaleDateString()}</span>
                  <span>{ph.mimeType} • {Math.max(1, Math.round((ph.sizeBytes || 0) / 1024))} KB</span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#e5dfd0]">
                  {ph.status !== 'APPROVED' && !isDeleted && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      className="px-2.5 py-1 min-h-[32px] text-xs"
                      onClick={() => handleApproveSinglePhoto(ph.id)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve Photo
                    </Button>
                  )}
                  {!isDeleted && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        className="px-2.5 py-1 min-h-[32px] text-xs"
                        onClick={() => {
                          setReplacePhotoTarget(ph);
                          setReplaceFile(null);
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Replace Photo
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={busy}
                        aria-label="Remove Photo"
                        className="px-2.5 py-1 min-h-[32px] text-xs ml-auto"
                        onClick={() => setRemovePhotoTarget(ph)}
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove Photo
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Complete Profile Information & History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6 p-5 space-y-4 bg-white">
          <h2 className="text-base font-bold text-[#101F3B] flex items-center gap-2 border-b border-[#efeae0] pb-2">
            <UserCheck className="h-4 w-4 text-[#DDAA43]" /> Profile Information
          </h2>

          <div className="grid grid-cols-2 gap-3 text-xs bg-[#F7F5F0] p-3.5 rounded-xl">
            <div><span className="text-[#475569] block">Personal Info</span><strong>{profile.fullName} ({profile.maritalStatus})</strong></div>
            <div><span className="text-[#475569] block">DOB &amp; Age</span><strong>{new Date(profile.dateOfBirth).toISOString().slice(0, 10)} ({profile.age} yrs)</strong></div>
            <div><span className="text-[#475569] block">Education</span><strong>{profile.education}</strong></div>
            <div><span className="text-[#475569] block">Occupation</span><strong>{profile.occupation}</strong></div>
            <div><span className="text-[#475569] block">Annual Income</span><strong>{profile.annualIncomeRange || '-'}</strong></div>
            <div><span className="text-[#475569] block">Height</span><strong>{profile.heightCm ? `${profile.heightCm} cm` : '-'}</strong></div>
            <div><span className="text-[#475569] block">Father&apos;s Name</span><strong>{profile.fatherName}</strong></div>
            <div><span className="text-[#475569] block">Mother&apos;s Name</span><strong>{profile.motherName}</strong></div>
            <div><span className="text-[#475569] block">Siblings</span><strong>{profile.siblingsCount}</strong></div>
            <div><span className="text-[#475569] block">Location</span><strong>{profile.city}, {profile.district}, {profile.state}</strong></div>
            <div><span className="text-[#475569] block">Native Village</span><strong>{profile.nativeVillage || '-'}</strong></div>
            <div><span className="text-[#475569] block">Member Account</span><strong>{profile.member?.memberNumber || '-'} ({profile.member?.user?.email || '-'})</strong></div>
          </div>

          <div className="text-xs space-y-1">
            <div className="font-bold text-[#101F3B]">About Candidate</div>
            <p className="text-[#17243A] leading-relaxed">{profile.aboutSelf || 'Not provided.'}</p>
          </div>
          <div className="text-xs space-y-1">
            <div className="font-bold text-[#101F3B]">Partner Expectations</div>
            <p className="text-[#17243A] leading-relaxed">{profile.preferences?.partnerExpectations || 'Not specified.'}</p>
          </div>
          <div className="text-xs text-[#475569] flex flex-wrap gap-4 pt-1 border-t border-[#efeae0]">
            <span>Photo Share Consent: <strong>{profile.photoShareConsent ? 'Yes' : 'No'}</strong></span>
            <span>Contact Share Consent: <strong>{profile.contactShareConsent ? 'Yes' : 'No'}</strong></span>
          </div>
        </Card>

        <Card className="lg:col-span-6 p-5 space-y-3 bg-white">
          <h2 className="text-base font-bold text-[#101F3B] flex items-center gap-2 border-b border-[#efeae0] pb-2">
            <History className="h-4 w-4 text-[#DDAA43]" /> Profile &amp; Photograph Audit History
          </h2>
          {!profile.auditHistory?.length ? (
            <p className="text-xs text-[#475569]">No historical audit records yet.</p>
          ) : (
            <div className="divide-y divide-[#efeae0] max-h-[520px] overflow-y-auto pr-1">
              {profile.auditHistory.map((ev: any) => (
                <div key={ev.id} className="py-2.5 flex flex-wrap items-start justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[#101F3B]">
                      <Badge tone={ev.kind === 'PHOTO' ? 'slate' : 'navy'}>{ev.kind}</Badge>
                      <span>{ev.action}</span>
                      {ev.previousStatus && (
                        <span className="text-[#475569]">
                          ({ev.previousStatus} → {ev.newStatus})
                        </span>
                      )}
                    </div>
                    {ev.reason && <p className="text-[#475569]">{ev.reason}</p>}
                  </div>
                  <div className="text-right text-[11px] text-[#475569]">
                    <div>{ev.actor?.fullName || 'System'}</div>
                    <div>{new Date(ev.createdAt).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Full Size Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <Card className="w-full max-w-xl p-5 space-y-3" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-2">
              <div className="flex items-center gap-2">
                <Badge tone={photoTone(lightboxPhoto.status)}>{lightboxPhoto.status}</Badge>
                <span className="text-xs text-[#475569]">{lightboxPhoto.originalFileName || 'Photograph'}</span>
              </div>
              <button type="button" onClick={() => setLightboxPhoto(null)} className="p-1 rounded-lg bg-[#F7F5F0]">
                <X className="h-4 w-4 text-[#101F3B]" />
              </button>
            </div>
            <MatrimonialPhotoImage
              src={lightboxPhoto.signedUrl}
              alt={profile.fullName}
              containerClassName="w-full max-h-[65vh] rounded-xl bg-[#101F3B]"
              className="max-h-[65vh] w-auto mx-auto object-contain"
            />
          </Card>
        </div>
      )}

      {/* Admin Replace Photo Modal */}
      {replacePhotoTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
          onClick={() => setReplacePhotoTarget(null)}
        >
          <Card className="w-full max-w-xl p-5 space-y-4" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-2">
              <h3 className="text-base font-bold text-[#101F3B]">Replace Candidate Photograph</h3>
              <button type="button" onClick={() => setReplacePhotoTarget(null)} className="p-1 rounded-lg bg-[#F7F5F0]">
                <X className="h-4 w-4 text-[#101F3B]" />
              </button>
            </div>
            <BiodataPhotoCropper
              label="Select Replacement Image (JPG, PNG, WebP • min 100x100 • max 5MB)"
              onPhotoReady={(file) => setReplaceFile(file)}
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setReplacePhotoTarget(null)}>Cancel</Button>
              <Button size="sm" variant="gold" disabled={!replaceFile || busy} onClick={handleReplacePhoto}>
                Save Replacement Photo
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Mandatory Reason Modal for Reject / Suspend */}
      {reasonAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setReasonAction(null)}
        >
          <Card className="w-full max-w-md p-5 space-y-3" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-2">
              <h3 className="text-base font-bold text-[#101F3B]">
                {reasonAction === 'REJECTED' ? 'Reject Matrimonial Profile' : 'Suspend Matrimonial Profile'}
              </h3>
              <button type="button" onClick={() => setReasonAction(null)} className="p-1 rounded-lg bg-[#F7F5F0]">
                <X className="h-4 w-4 text-[#101F3B]" />
              </button>
            </div>
            <Textarea
              rows={3}
              placeholder="Enter mandatory administrative reason..."
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setReasonAction(null)}>Cancel</Button>
              <Button
                size="sm"
                variant="danger"
                disabled={!reasonText.trim() || busy}
                onClick={() => handleProfileAction(reasonAction, reasonText.trim())}
              >
                {reasonAction === 'REJECTED' ? 'Confirm Reject' : 'Confirm Suspend'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Remove Single Photo Confirmation */}
      <ConfirmDialog
        open={Boolean(removePhotoTarget)}
        title="Remove This Photograph?"
        description="This immediately removes the photograph from public listings and deletes its image file while keeping the matrimonial profile intact."
        confirmLabel="Yes, Remove Photo"
        onCancel={() => setRemovePhotoTarget(null)}
        onConfirm={handleRemovePhoto}
      />

      {/* Delete Profile Confirmation */}
      <ConfirmDialog
        open={deleteProfileOpen}
        title="Delete Matrimonial Profile?"
        description="This removes the profile from public search, deletes stored photographs, withdraws pending interests, closes matches, and retains audit history."
        confirmLabel="Yes, Delete Profile"
        onCancel={() => setDeleteProfileOpen(false)}
        onConfirm={handleDeleteProfile}
      />
    </div>
  );
}
