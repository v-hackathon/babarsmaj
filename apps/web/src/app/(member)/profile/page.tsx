'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Download, FileCheck, Lock, Shield, Users } from 'lucide-react';
import { API_BASE, apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { BLOOD_GROUP_LABELS } from '@babar/shared-types';
import { Badge, Button, Card, Input, Select, Textarea } from '@/components/ui/primitives';
import {
  ButtonLoader,
  ErrorState,
  ProfileSkeleton,
  UploadLoader,
} from '@/components/loading';

export default function ProfilePage() {
  const { dict, locale, toast } = useApp();
  const qc = useQueryClient();
  const {
    data: profile,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['my-member-profile'],
    queryFn: () => apiFetch<any>('/members/me'),
  });

  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [changingPw, setChangingPw] = useState(false);
  const [uploadState, setUploadState] = useState<{
    fileName: string;
    fileSize: number;
    progress: number | null;
    cancel: () => void;
  } | null>(null);

  useEffect(() => {
    if (profile) {
      const addr = profile.addresses?.[0] || {};
      const priv = profile.privacyPreference || {};
      setForm({
        fullName: profile.fullName || '',
        middleName: profile.middleName || '',
        surname: profile.surname || '',
        gender: profile.gender || 'PREFER_NOT_TO_SAY',
        dateOfBirth: profile.dateOfBirth ? profile.dateOfBirth.slice(0, 10) : '',
        maritalStatus: profile.maritalStatus || 'SINGLE',
        bloodGroup: profile.bloodGroup || '',
        mobileNumber: profile.mobileNumber || '',
        whatsappNumber: profile.whatsappNumber || '',
        nativeVillage: profile.nativeVillage || '',
        gotra: profile.gotra || '',
        education: profile.education || '',
        occupation: profile.occupation || '',
        organizationName: profile.organizationName || '',
        skills: profile.skills || '',
        interests: profile.interests || '',
        communityParticipation: profile.communityParticipation || '',
        bio: profile.bio || '',
        addressLine1: addr.addressLine1 || '',
        city: addr.city || '',
        district: addr.district || '',
        state: addr.state || '',
        postalCode: addr.postalCode || '',
        showInDirectory: Boolean(priv.showInDirectory),
        showPhoneToMembers: Boolean(priv.showPhoneToMembers),
        showEmailToMembers: Boolean(priv.showEmailToMembers),
        showAddressToMembers: Boolean(priv.showAddressToMembers),
        showOccupation: priv.showOccupation !== false,
      });
    }
  }, [profile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/members/me', {
        method: 'PATCH',
        body: JSON.stringify({
          ...form,
          bloodGroup: form.bloodGroup || null,
        }),
      });
      toast('Complete member profile & privacy preferences saved.', 'success');
      qc.invalidateQueries({ queryKey: ['my-member-profile'] });
      qc.invalidateQueries({ queryKey: ['member-dashboard-summary'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const task = uploadWithProgress('/members/me/photo', fd, {
        fileName: file.name,
        fileSize: file.size,
        label: 'Uploading profile photo',
        onProgress: (pct) =>
          setUploadState((prev) => (prev ? { ...prev, progress: pct } : null)),
      });
      setUploadState({
        fileName: file.name,
        fileSize: file.size,
        progress: 0,
        cancel: task.abort,
      });
      await task.promise;
      toast('Profile photo updated.', 'success');
      qc.invalidateQueries({ queryKey: ['my-member-profile'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Photo upload failed', 'error');
    } finally {
      setUploadState(null);
    }
  }

  async function handleUploadDoc(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('documentType', 'IDENTITY_PROOF');
    try {
      const task = uploadWithProgress('/members/me/documents', fd, {
        fileName: file.name,
        fileSize: file.size,
        label: 'Uploading verification document',
        onProgress: (pct) =>
          setUploadState((prev) => (prev ? { ...prev, progress: pct } : null)),
      });
      setUploadState({
        fileName: file.name,
        fileSize: file.size,
        progress: 0,
        cancel: task.abort,
      });
      await task.promise;
      toast('Verification document uploaded securely.', 'success');
      qc.invalidateQueries({ queryKey: ['my-member-profile'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadState(null);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setChangingPw(true);
    try {
      await apiFetch('/auth/password/change', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      toast('Password changed successfully.', 'success');
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Password change failed', 'error');
    } finally {
      setChangingPw(false);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <ProfileSkeleton />
        <ProfileSkeleton />
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Unable to load your profile"
        description="Please retry to load your member profile and documents."
        onRetry={() => refetch()}
      />
    );
  }

  const familyLinksCount = (profile?.headedFamilies?.length || 0) + (profile?.familyMemberships?.length || 0);
  const completedChecks = [
    Boolean(profile?.fullName),
    Boolean(profile?.dateOfBirth),
    Boolean(profile?.addresses?.[0]?.city || profile?.city),
    Boolean(profile?.mobileNumber),
    Boolean(profile?.occupation || profile?.education),
  ].filter(Boolean).length;
  const profilePct = Math.round((completedChecks / 5) * 100);

  return (
    <div className="space-y-5">
      {/* Dedicated Mobile Member Profile Hero Card */}
      <Card className="md:hidden p-5 bg-[#101D38] text-white border-[#D6AD4B] space-y-4">
        <div className="flex items-center gap-3.5">
          <div className="h-16 w-16 rounded-2xl bg-[#18294A] text-[#D6AD4B] flex items-center justify-center font-bold text-xl overflow-hidden border-2 border-[#D6AD4B] shrink-0">
            {profile?.profilePhotoUrl ? (
              <img src={profile.profilePhotoUrl} alt={profile.fullName} className="h-full w-full object-cover" />
            ) : (
              (profile?.fullName || 'BC').slice(0, 2).toUpperCase()
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-extrabold text-white truncate">{profile?.fullName || dict.portal.myProfile}</h1>
            <div className="text-xs text-slate-300 truncate">{profile?.memberNumber || 'PENDING'}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <Badge tone={profile?.verificationStatus === 'VERIFIED' ? 'green' : 'gold'}>
                {profile?.verificationStatus || 'PENDING'}
              </Badge>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-200">{dict.portal.completion}</span>
            <span className="text-[#D6AD4B]">{profilePct}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#18294A] overflow-hidden">
            <div className="h-full rounded-full bg-[#D6AD4B]" style={{ width: `${profilePct}%` }} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <a
            href="#profile-edit-form"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#D6AD4B] px-3 py-2 text-xs font-bold text-[#101D38]"
          >
            {dict.portal.editProfile}
          </a>
          <Link
            href="/account/security"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/25 bg-[#18294A] px-3 py-2 text-xs font-semibold text-white"
          >
            {dict.portal.security}
          </Link>
        </div>
      </Card>

      <div className="hidden md:flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#101D35]">{dict.portal.myProfile}</h1>
          <p className="text-xs text-[#475569]">12-section verified Babar Community member record</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={profile?.verificationStatus === 'VERIFIED' ? 'green' : 'gold'}>
            {profile?.memberNumber || 'PENDING'} • {profile?.verificationStatus}
          </Badge>
          {profile?.verificationStatus === 'VERIFIED' && (
            <a href={`${API_BASE}/members/me/id-card?locale=${locale}`} target="_blank" rel="noreferrer">
              <Button variant="gold" size="sm">
                <Download className="h-3.5 w-3.5" /> ID Card PDF
              </Button>
            </a>
          )}
        </div>
      </div>

      <form id="profile-edit-form" onSubmit={handleSave} className="space-y-4">
        {/* 1. Basic Details & Photo */}
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#efeae0] pb-4">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-2xl bg-[#101D35] text-[#D6A84B] flex items-center justify-center font-bold text-xl overflow-hidden border-2 border-[#D6A84B]">
                {profile?.profilePhotoUrl ? (
                  <img src={profile.profilePhotoUrl} alt={profile.fullName} className="h-full w-full object-cover" />
                ) : (
                  (profile?.fullName || 'BC').slice(0, 2).toUpperCase()
                )}
              </div>
              <div>
                <h2 className="text-base font-bold text-[#101D35]">1. Basic Details & Profile Photo</h2>
                <label className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#28745B] cursor-pointer hover:underline">
                  <Camera className="h-3.5 w-3.5" />
                  <span>Upload Photo (JPG/PNG)</span>
                  <input type="file" accept=".jpg,.jpeg,.png,.webp" onChange={handlePhotoUpload} className="hidden" />
                </label>
              </div>
            </div>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving...' : dict.portal.saveChanges}
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold mb-1 text-[#17243A]">Full Name</label>
              <Input value={form.fullName || ''} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-[#17243A]">Middle / Father Name</label>
              <Input value={form.middleName || ''} onChange={(e) => setForm({ ...form, middleName: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-[#17243A]">Surname</label>
              <Input value={form.surname || ''} onChange={(e) => setForm({ ...form, surname: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-[#17243A]">Gender</label>
              <Select value={form.gender || 'PREFER_NOT_TO_SAY'} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-[#17243A]">Date of Birth</label>
              <Input type="date" value={form.dateOfBirth || ''} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-[#17243A]">Marital Status</label>
              <Select value={form.maritalStatus || 'SINGLE'} onChange={(e) => setForm({ ...form, maritalStatus: e.target.value })}>
                <option value="SINGLE">Single</option>
                <option value="MARRIED">Married</option>
                <option value="WIDOWED">Widowed</option>
                <option value="DIVORCED">Divorced</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-[#17243A]">Native Village (Vatan)</label>
              <Input value={form.nativeVillage || ''} onChange={(e) => setForm({ ...form, nativeVillage: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1 text-[#17243A]">Gotra / Sub-clan</label>
              <Input value={form.gotra || ''} onChange={(e) => setForm({ ...form, gotra: e.target.value })} />
            </div>
          </div>
        </Card>

        {/* 2. Contact & 7. Blood Group */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-5 space-y-3">
            <h2 className="text-base font-bold text-[#101D35]">2. Contact Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Mobile Number</label>
                <Input value={form.mobileNumber || ''} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">WhatsApp Number</label>
                <Input value={form.whatsappNumber || ''} onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })} />
              </div>
            </div>
            <div className="text-xs text-[#475569]">
              Verified Account Email: <strong className="text-[#101D35]">{profile?.user?.email}</strong>
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#101D35]">7. Blood Group</h2>
              <Link href="/blood-donors-portal" className="text-xs font-semibold text-[#28745B] hover:underline">
                Blood Donor Network →
              </Link>
            </div>
            <Select value={form.bloodGroup || ''} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
              <option value="">Not specified</option>
              {Object.entries(BLOOD_GROUP_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </Select>
          </Card>
        </div>

        {/* 3. Address & 4. Family Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="p-5 lg:col-span-2 space-y-3">
            <h2 className="text-base font-bold text-[#101D35]">3. Address Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-xs font-semibold mb-1">Address Line</label>
                <Input value={form.addressLine1 || ''} onChange={(e) => setForm({ ...form, addressLine1: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">City</label>
                <Input value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">District</label>
                <Input value={form.district || ''} onChange={(e) => setForm({ ...form, district: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">State</label>
                <Input value={form.state || ''} onChange={(e) => setForm({ ...form, state: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Postal Code</label>
                <Input value={form.postalCode || ''} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} />
              </div>
            </div>
          </Card>

          <Card className="p-5 flex flex-col justify-between">
            <div>
              <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
                <Users className="h-4 w-4 text-[#28745B]" /> 4. Family Info
              </h2>
              <p className="mt-2 text-xs text-[#475569]">
                {familyLinksCount > 0
                  ? `Linked with ${familyLinksCount} family record(s).`
                  : 'Link your family household and members with mutual consent.'}
              </p>
            </div>
            <Link href="/family" className="mt-4">
              <Button variant="outline" size="sm" className="w-full">Manage Family Tree →</Button>
            </Link>
          </Card>
        </div>

        {/* 5. Education & 6. Occupation & Skills */}
        <Card className="p-5 space-y-3">
          <h2 className="text-base font-bold text-[#101D35]">5. Education & 6. Occupation / Skills</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Highest Education</label>
              <Input value={form.education || ''} onChange={(e) => setForm({ ...form, education: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Occupation / Role</label>
              <Input value={form.occupation || ''} onChange={(e) => setForm({ ...form, occupation: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Organization / Business</label>
              <Input value={form.organizationName || ''} onChange={(e) => setForm({ ...form, organizationName: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Skills & Certifications (comma-separated)</label>
            <Input
              placeholder="e.g., Java, Accounting, Tally, Project Management"
              value={form.skills || ''}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">About / Bio</label>
            <Textarea rows={2} value={form.bio || ''} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </div>
        </Card>

        {/* 8. Interests & Community Participation */}
        <Card className="p-5 space-y-3">
          <h2 className="text-base font-bold text-[#101D35]">8. Interests & Community Participation</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Personal & Professional Interests</label>
              <Input
                placeholder="e.g., Youth mentorship, Cultural heritage, Entrepreneurship"
                value={form.interests || ''}
                onChange={(e) => setForm({ ...form, interests: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Community Participation / Volunteering</label>
              <Input
                placeholder="e.g., Students' Convention Volunteer, Blood Drive Coordinator"
                value={form.communityParticipation || ''}
                onChange={(e) => setForm({ ...form, communityParticipation: e.target.value })}
              />
            </div>
          </div>
        </Card>

        {/* 11. Privacy Preferences */}
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#28745B]" /> 11. Privacy Preferences
            </h2>
            <Link href="/profile/privacy" className="text-xs font-semibold text-[#28745B] hover:underline">
              Dedicated Privacy Page →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <label className="flex items-center gap-2 rounded-lg bg-[#F7F6F2] p-2.5">
              <input type="checkbox" checked={Boolean(form.showInDirectory)} onChange={(e) => setForm({ ...form, showInDirectory: e.target.checked })} />
              <span>List verified profile in Community Directory</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg bg-[#F7F6F2] p-2.5">
              <input type="checkbox" checked={Boolean(form.showPhoneToMembers)} onChange={(e) => setForm({ ...form, showPhoneToMembers: e.target.checked })} />
              <span>Allow signed-in verified members to see phone</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg bg-[#F7F6F2] p-2.5">
              <input type="checkbox" checked={Boolean(form.showEmailToMembers)} onChange={(e) => setForm({ ...form, showEmailToMembers: e.target.checked })} />
              <span>Allow signed-in verified members to see email</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg bg-[#F7F6F2] p-2.5">
              <input type="checkbox" checked={Boolean(form.showAddressToMembers)} onChange={(e) => setForm({ ...form, showAddressToMembers: e.target.checked })} />
              <span>Allow signed-in verified members to see address</span>
            </label>
          </div>
          <div className="pt-2 space-y-2">
            {uploadState && (
              <UploadLoader
                fileName={uploadState.fileName}
                fileSize={uploadState.fileSize}
                progress={uploadState.progress}
                onCancel={uploadState.cancel}
              />
            )}
            <ButtonLoader type="submit" loading={saving} loadingText="Saving...">
              {dict.portal.saveChanges}
            </ButtonLoader>
          </div>
        </Card>
      </form>

      {/* 9. Registered Events & 10. Verification Documents */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#101D35]">9. Registered Events</h2>
            <Link href="/conventions" className="text-xs font-semibold text-[#28745B] hover:underline">
              View All Events →
            </Link>
          </div>
          {!profile?.eventRegistrations?.length ? (
            <p className="text-xs text-[#475569]">No recent event registrations yet.</p>
          ) : (
            <div className="space-y-2">
              {profile.eventRegistrations.map((reg: any) => (
                <div key={reg.id} className="rounded-lg bg-[#F7F6F2] px-3 py-2 text-xs flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#101D35]">{reg.event?.title || 'Community Event'}</div>
                    <div className="text-[#475569]">
                      {reg.event?.category} {reg.event?.startAt ? `• ${new Date(reg.event.startAt).toLocaleDateString()}` : ''}
                    </div>
                  </div>
                  <Badge tone="green">{reg.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
            <FileCheck className="h-4 w-4 text-[#28745B]" /> 10. Verification Documents
          </h2>
          <p className="text-xs text-[#475569]">Upload ID proof (JPG, PNG, PDF). Stored privately with expiring signed URLs.</p>
          <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={handleUploadDoc} className="text-xs" />
          <div className="space-y-2">
            {profile?.documents?.map((doc: any) => (
              <div key={doc.id} className="flex items-center justify-between rounded-lg bg-[#F7F6F2] px-3 py-2 text-xs">
                <span className="truncate">{doc.fileName}</span>
                <a href={doc.signedUrl} target="_blank" rel="noreferrer" className="font-semibold text-[#28745B] underline shrink-0">
                  Signed View
                </a>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* 12. Security Settings & Change Password */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#D6A84B]" /> 12. Security Settings & Password
          </h2>
          <Link href="/account/security" className="text-xs font-semibold text-[#28745B] hover:underline">
            Manage Active Sessions & DPDP Export →
          </Link>
        </div>
        <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold mb-1">Current Password</label>
            <Input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">New Password (min 8 chars)</label>
            <Input
              type="password"
              required
              minLength={8}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            />
          </div>
          <ButtonLoader
            type="submit"
            variant="outline"
            loading={changingPw}
            loadingText="Updating..."
          >
            {dict.portal.changePassword}
          </ButtonLoader>
        </form>
      </Card>
    </div>
  );
}
