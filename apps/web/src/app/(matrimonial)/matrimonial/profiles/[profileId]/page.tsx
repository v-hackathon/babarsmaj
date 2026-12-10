'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, Flag, Heart, Lock, ShieldCheck, X } from 'lucide-react';
import { API_BASE, apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { MatrimonialPhotoImage } from '@/components/matrimonial/MatrimonialPhotoImage';
import { Badge, Breadcrumbs, Button, Card, EmptyState, Input, Skeleton } from '@/components/ui/primitives';

export default function MatrimonialProfileDetailPage() {
  const params = useParams<{ profileId: string }>();
  const profileId = params?.profileId;
  const { locale, toast } = useApp();
  const qc = useQueryClient();

  const [interestMessage, setInterestMessage] = useState('');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const { data: myProfiles } = useQuery({
    queryKey: ['matrimonial-mine'],
    queryFn: () => apiFetch<Array<any>>('/matrimonial/me'),
  });

  const { data: profile, isLoading, error } = useQuery({
    queryKey: ['matrimonial-detail', profileId],
    queryFn: () => apiFetch<any>(`/matrimonial/profiles/${profileId}`),
    enabled: Boolean(profileId),
  });

  async function handleExpressInterest() {
    if (!profileId) return;
    const myApproved = myProfiles?.find((p) => p.status === 'APPROVED');
    if (!myApproved) {
      toast('You need an approved matrimonial profile before sending interest.', 'error');
      return;
    }
    try {
      await apiFetch('/matrimonial/interests', {
        method: 'POST',
        body: JSON.stringify({
          fromProfileId: myApproved.id,
          toProfileId: profileId,
          message: interestMessage.trim() || undefined,
        }),
      });
      toast('Interest sent respectfully!', 'success');
      setInterestMessage('');
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not send interest', 'error');
    }
  }

  async function handleReport() {
    if (!profileId) return;
    const reason = window.prompt('Reason for reporting this profile:');
    if (!reason) return;
    try {
      await apiFetch(`/matrimonial/profiles/${profileId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      toast('Report submitted to Matrimonial Committee.', 'info');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function handleReportPhoto(photoId: string) {
    const reason = window.prompt('Reason for reporting this inappropriate photograph:');
    if (!reason || !reason.trim()) return;
    try {
      await apiFetch(`/matrimonial/photos/${photoId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      toast('Photo report routed to the City Matrimonial Committee for review.', 'info');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not report photo', 'error');
    }
  }

  if (isLoading) return <Skeleton className="h-72" />;
  if (error || !profile) {
    return (
      <div className="space-y-4">
        <Link href="/matrimonial">
          <Button size="sm" variant="outline"><ArrowLeft className="h-4 w-4" /> Back to Browse Profiles</Button>
        </Link>
        <EmptyState
          title="Matrimonial profile unavailable"
          description={error instanceof Error ? error.message : 'This profile may be pending review or restricted.'}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-5xl">
      <Breadcrumbs
        items={[
          { label: 'Matrimonial Directory', href: '/matrimonial' },
          { label: `${profile.fullName} (${profile.profileCode})` },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/matrimonial">
            <Button size="sm" variant="outline">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </Link>
          <Badge tone="gold">{profile.profileFor} • {profile.profileCode}</Badge>
          <Badge tone="green">
            <ShieldCheck className="h-3 w-3 mr-1" /> Admin Verified
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`${API_BASE}/matrimonial/profiles/${profile.id}/biodata-pdf?locale=${locale}`}
            target="_blank"
            rel="noreferrer"
          >
            <Button size="sm" variant="outline">
              <Download className="h-3.5 w-3.5" /> Download Biodata PDF
            </Button>
          </a>
          <Button size="sm" variant="ghost" onClick={handleReport} className="text-red-700">
            <Flag className="h-3.5 w-3.5" /> Report
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Photograph Gallery */}
        <Card className="lg:col-span-5 p-4 space-y-3 bg-white">
          <h2 className="text-sm font-bold text-[#101D35] border-b border-[#efeae0] pb-2">
            Photographs
          </h2>
          {profile.photos?.length > 0 ? (
            <div className="space-y-3">
              <div className="relative group">
                <MatrimonialPhotoImage
                  src={profile.photos[0].signedUrl}
                  alt={profile.fullName}
                  fallbackText={profile.fullName}
                  containerClassName="w-full h-80 rounded-xl border-2 border-[#D6A84B]"
                  className="w-full h-full object-cover object-top"
                  onClick={() => profile.photos[0].signedUrl && setLightboxUrl(profile.photos[0].signedUrl)}
                />
                <button
                  type="button"
                  onClick={() => handleReportPhoto(profile.photos[0].id)}
                  className="mt-2 inline-flex items-center gap-1 text-xs text-red-700 hover:underline cursor-pointer"
                >
                  <Flag className="h-3 w-3" /> Report Primary Photo
                </button>
              </div>
              {profile.photos.length > 1 && (
                <div className="grid grid-cols-4 gap-2">
                  {profile.photos.slice(1).map((ph: any) => (
                    <div key={ph.id} className="space-y-1">
                      <MatrimonialPhotoImage
                        src={ph.signedUrl}
                        alt={profile.fullName}
                        fallbackText={profile.fullName}
                        containerClassName="h-20 rounded-lg border border-[#d6cfc0]"
                        className="w-full h-full object-cover object-top"
                        onClick={() => ph.signedUrl && setLightboxUrl(ph.signedUrl)}
                      />
                      <button
                        type="button"
                        onClick={() => handleReportPhoto(ph.id)}
                        className="text-[11px] text-red-700 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Flag className="h-2.5 w-2.5" /> Report
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <MatrimonialPhotoImage
              src={null}
              alt={profile.fullName}
              fallbackText={profile.fullName}
              protectedLabel={
                profile.photoShareConsent
                  ? 'No Approved Photograph Uploaded'
                  : 'Photograph Hidden by Member Privacy Consent'
              }
              containerClassName="w-full h-72 rounded-xl"
            />
          )}
        </Card>

        {/* Biodata Details & Privacy-Protected Contact */}
        <Card className="lg:col-span-7 p-5 space-y-4">
          <div className="border-b border-[#efeae0] pb-3">
            <h1 className="text-2xl font-bold text-[#101D35]">{profile.fullName}</h1>
            <p className="text-xs text-[#475569] mt-1">
              {profile.age} yrs • {profile.education} • {profile.occupation} • {profile.city}, {profile.district}, {profile.state}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#F7F6F2] p-4 rounded-xl text-xs">
            <div><span className="text-[#475569] block">Age</span><strong>{profile.age} yrs</strong></div>
            <div><span className="text-[#475569] block">Height</span><strong>{profile.heightCm ? `${profile.heightCm} cm` : '-'}</strong></div>
            <div><span className="text-[#475569] block">Marital Status</span><strong>{profile.maritalStatus}</strong></div>
            <div><span className="text-[#475569] block">Education</span><strong>{profile.education}</strong></div>
            <div><span className="text-[#475569] block">Occupation</span><strong>{profile.occupation}</strong></div>
            <div><span className="text-[#475569] block">Annual Income</span><strong>{profile.annualIncomeRange || 'Not disclosed'}</strong></div>
            <div><span className="text-[#475569] block">City &amp; District</span><strong>{profile.city}, {profile.district}</strong></div>
            <div><span className="text-[#475569] block">State</span><strong>{profile.state}</strong></div>
            <div><span className="text-[#475569] block">Native Village</span><strong>{profile.nativeVillage || '-'}</strong></div>
            <div><span className="text-[#475569] block">Father&apos;s Name</span><strong>{profile.fatherName}</strong></div>
            <div><span className="text-[#475569] block">Mother&apos;s Name</span><strong>{profile.motherName}</strong></div>
            <div><span className="text-[#475569] block">Siblings</span><strong>{profile.siblingsCount}</strong></div>
          </div>

          {profile.aboutSelf && (
            <div className="text-xs space-y-1">
              <div className="font-bold text-[#101D35]">About Candidate</div>
              <p className="text-[#17243A] leading-relaxed">{profile.aboutSelf}</p>
            </div>
          )}

          {profile.preferences?.partnerExpectations && (
            <div className="text-xs space-y-1">
              <div className="font-bold text-[#101D35]">Partner Expectations</div>
              <p className="text-[#17243A] leading-relaxed">{profile.preferences.partnerExpectations}</p>
            </div>
          )}

          {profile.contactDetails ? (
            <div className="rounded-xl bg-[#28745B]/10 border border-[#28745B]/30 p-3.5 text-xs">
              <div className="font-bold text-[#28745B]">Authorized Contact Details</div>
              <div className="mt-1 text-[#101D35]">
                Mobile: <strong>{profile.contactDetails.mobileNumber || '-'}</strong> • Email:{' '}
                <strong>{profile.contactDetails.email || '-'}</strong>
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-slate-100 p-3.5 text-xs text-[#475569] flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              <span>Phone number and email remain private until mutual interest acceptance and consent.</span>
            </div>
          )}

          <div className="pt-3 border-t border-[#efeae0] flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="Optional respectful family introduction message..."
              value={interestMessage}
              onChange={(e) => setInterestMessage(e.target.value)}
            />
            <Button size="sm" variant="gold" onClick={handleExpressInterest} className="shrink-0">
              <Heart className="h-3.5 w-3.5" /> Send Interest
            </Button>
          </div>
        </Card>
      </div>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <div className="relative max-w-2xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxUrl(null)}
              className="absolute -top-3 -right-3 rounded-full bg-white p-1.5 text-[#101D35] shadow-md"
              aria-label="Close preview"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxUrl}
              alt={profile.fullName}
              className="max-h-[85vh] w-auto rounded-xl border-2 border-[#D6A84B] object-contain bg-[#101D35]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
