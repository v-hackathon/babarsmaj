'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { BiodataPhotoCropper } from '@/components/matrimonial/BiodataPhotoCropper';
import { computeAgeFromDob } from '@/components/matrimonial/MatrimonialGuidelinesBanner';
import { Badge, Card, Input, Select, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, FormLoader, UploadLoader } from '@/components/loading';

export default function MatrimonialCreatePage() {
  const { toast } = useApp();
  const router = useRouter();
  const qc = useQueryClient();
  const [submitting, setSubmitting] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPct, setPhotoPct] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [form, setForm] = useState({
    profileFor: 'BRIDE',
    fullName: '',
    dateOfBirth: '',
    heightCm: '165',
    maritalStatus: 'NEVER_MARRIED',
    education: '',
    occupation: '',
    annualIncomeRange: '',
    city: '',
    district: '',
    state: 'Gujarat',
    nativeVillage: '',
    fatherName: '',
    motherName: '',
    siblingsCount: '1',
    aboutSelf: '',
    partnerExpectations: '',
    contactShareConsent: true,
    photoShareConsent: true,
    rulesAccepted: false,
  });

  const calculatedAge = computeAgeFromDob(form.dateOfBirth);
  const minRequiredAge = form.profileFor === 'GROOM' ? 21 : 18;
  const isUnderage = calculatedAge !== null && calculatedAge < minRequiredAge;

  async function handleCreateProfile(e: React.FormEvent) {
    e.preventDefault();
    if (calculatedAge === null || isUnderage) {
      toast(`Candidate must be at least ${minRequiredAge} years old for ${form.profileFor}.`, 'error');
      return;
    }
    if (!form.rulesAccepted) {
      toast('Please accept the Matrimonial Rules & Guidelines before submitting.', 'error');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    setPhotoPct(photoFile ? 0 : null);
    try {
      const created = await apiFetch<{ id: string }>('/matrimonial/profiles', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          heightCm: Number(form.heightCm) || undefined,
          siblingsCount: Number(form.siblingsCount) || 0,
        }),
      });

      if (photoFile && created?.id) {
        const fd = new FormData();
        fd.append('file', photoFile);
        const task = uploadWithProgress(`/matrimonial/profiles/${created.id}/photos`, fd, {
          fileName: photoFile.name,
          fileSize: photoFile.size,
          label: 'Uploading matrimonial photograph',
          onProgress: (pct) => setPhotoPct(pct),
        });
        await task.promise;
      }

      toast('Biodata submitted for Matrimonial Committee verification.', 'success');
      qc.invalidateQueries({ queryKey: ['matrimonial-mine'] });
      router.push('/matrimonial/my-profiles');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Submission failed';
      setSubmitError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="p-6 max-w-4xl">
      <h2 className="text-xl font-bold text-[#101D35] mb-1">Create Matrimonial Biodata</h2>
      <p className="text-xs text-[#475569] mb-5">
        Strict age verification applies (Bride 18+, Groom 21+). Age is calculated automatically from Date of Birth.
      </p>

      <form onSubmit={handleCreateProfile} className="space-y-5">
        <BiodataPhotoCropper
          onPhotoReady={(file) => setPhotoFile(file)}
          label="Upload Profile Photograph (Optional during draft • Moderated before display)"
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Profile For *</label>
            <Select value={form.profileFor} onChange={(e) => setForm({ ...form, profileFor: e.target.value })}>
              <option value="BRIDE">Bride (18+ years)</option>
              <option value="GROOM">Groom (21+ years)</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name *</label>
            <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold">Date of Birth *</label>
              {calculatedAge !== null && (
                <Badge tone={isUnderage ? 'red' : 'green'}>Age: {calculatedAge} yrs</Badge>
              )}
            </div>
            <Input
              type="date"
              required
              max={new Date().toISOString().slice(0, 10)}
              value={form.dateOfBirth}
              onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
            />
            {isUnderage && (
              <p className="text-[11px] font-semibold text-red-700 mt-1">
                Minimum legal age for {form.profileFor} is {minRequiredAge} years.
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Education *</label>
            <Input required value={form.education} onChange={(e) => setForm({ ...form, education: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Occupation *</label>
            <Input required value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Annual Income Range</label>
            <Input placeholder="e.g. ₹6-10 LPA" value={form.annualIncomeRange} onChange={(e) => setForm({ ...form, annualIncomeRange: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Height (cm)</label>
            <Input type="number" min={120} max={230} value={form.heightCm} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Marital Status</label>
            <Select value={form.maritalStatus} onChange={(e) => setForm({ ...form, maritalStatus: e.target.value })}>
              <option value="NEVER_MARRIED">Never Married</option>
              <option value="DIVORCED">Divorced</option>
              <option value="WIDOWED">Widowed</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Siblings Count</label>
            <Input type="number" min={0} max={15} value={form.siblingsCount} onChange={(e) => setForm({ ...form, siblingsCount: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">City *</label>
            <Input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">District *</label>
            <Input required value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">State *</label>
            <Input required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Father&apos;s Name *</label>
            <Input required value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Mother&apos;s Name *</label>
            <Input required value={form.motherName} onChange={(e) => setForm({ ...form, motherName: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Native Village (Vatan)</label>
            <Input value={form.nativeVillage} onChange={(e) => setForm({ ...form, nativeVillage: e.target.value })} />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">About Candidate</label>
          <Textarea rows={2} value={form.aboutSelf} onChange={(e) => setForm({ ...form, aboutSelf: e.target.value })} />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Partner Expectations</label>
          <Textarea rows={2} value={form.partnerExpectations} onChange={(e) => setForm({ ...form, partnerExpectations: e.target.value })} />
        </div>

        <div className="rounded-xl bg-[#F7F6F2] border border-[#e5dfd0] p-4 space-y-2.5 text-xs">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.photoShareConsent} onChange={(e) => setForm({ ...form, photoShareConsent: e.target.checked })} />
            <span>Show approved photograph to verified signed-in community members &amp; include in Biodata PDF</span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.contactShareConsent} onChange={(e) => setForm({ ...form, contactShareConsent: e.target.checked })} />
            <span>Share my mobile/email contact details ONLY upon mutual interest acceptance</span>
          </label>
          <label className="flex items-start gap-2 font-semibold text-[#101D35] pt-1 border-t border-[#e5dfd0]">
            <input type="checkbox" required checked={form.rulesAccepted} onChange={(e) => setForm({ ...form, rulesAccepted: e.target.checked })} className="mt-0.5" />
            <span>I accept the Babar Community Matrimonial Rules &amp; Guidelines and confirm all submitted information is true and accurate. *</span>
          </label>
        </div>

        {submitting && photoFile && (
          <UploadLoader
            fileName={photoFile.name}
            fileSize={photoFile.size}
            progress={photoPct}
          />
        )}
        <FormLoader
          loading={submitting}
          loadingText="Saving biodata & submitting for committee review..."
          errorMessage={submitError}
        />
        <ButtonLoader
          type="submit"
          loading={submitting}
          loadingText="Submitting Biodata..."
          disabled={isUnderage}
        >
          Submit Biodata for Approval
        </ButtonLoader>
      </form>
    </Card>
  );
}
