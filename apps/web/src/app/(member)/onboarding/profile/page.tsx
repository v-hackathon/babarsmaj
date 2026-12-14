'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Save,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { LOCALE_LABELS, SUPPORTED_LOCALES, SupportedLocale } from '@babar/config';
import { AuthUserSummary, OnboardingSummary } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, Input, Select } from '@/components/ui/primitives';
import { ButtonLoader, DashboardSkeleton, ErrorState } from '@/components/loading';

type OnboardingStatePayload = {
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
  mobileNumber: string | null;
  nativeVillage: string | null;
  gotra: string | null;
  preferredLanguage: SupportedLocale;
  city: string | null;
  address: {
    addressLine1?: string | null;
    addressLine2?: string | null;
    city?: string | null;
    district?: string | null;
    state?: string | null;
    postalCode?: string | null;
    country?: string | null;
  } | null;
  profilePhotoKey: string | null;
  profilePhotoUrl: string | null;
  privacyConsentAt: string | null;
  termsAcceptedAt: string | null;
  onboarding: OnboardingSummary;
};

const TOTAL_STEPS = 5;

export default function MemberProfileOnboardingPage() {
  const { dict, locale, setLocale, refreshUser, toast } = useApp();
  const router = useRouter();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['member-onboarding-state'],
    queryFn: () => apiFetch<OnboardingStatePayload>('/members/me/onboarding'),
  });

  const { data: cities } = useQuery({
    queryKey: ['public-cities-onboarding'],
    queryFn: () => apiFetch<Array<{ id: string; name: string }>>('/cities/public'),
  });

  const [step, setStep] = useState(1);
  const [initialized, setInitialized] = useState(false);

  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<SupportedLocale>(locale);
  const [city, setCity] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [nativeVillage, setNativeVillage] = useState('');
  const [gotra, setGotra] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Consent checkboxes NEVER default to true unless backend timestamps genuinely exist
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [saving, setSaving] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    if (data.onboarding?.profileCompleted) {
      router.replace('/dashboard');
      return;
    }

    setFullName(data.fullName || '');
    setDateOfBirth(data.dateOfBirth || '');
    setGender(data.gender || '');
    setPreferredLanguage((data.preferredLanguage as SupportedLocale) || locale);
    setCity(data.city || data.address?.city || '');
    setAddressLine1(data.address?.addressLine1 || '');
    setDistrict(data.address?.district || '');
    setStateName(data.address?.state || '');
    setPostalCode(data.address?.postalCode || '');
    setMobileNumber(data.mobileNumber || '');
    setNativeVillage(data.nativeVillage || '');
    setGotra(data.gotra || '');
    setPhotoPreview(data.profilePhotoUrl || null);

    setPrivacyConsent(Boolean(data.privacyConsentAt));
    setTermsAccepted(Boolean(data.termsAcceptedAt));

    const missing = new Set(data.onboarding?.missingFields || []);
    let initialStep = Math.min(Math.max(data.onboarding?.onboardingStep || 1, 1), TOTAL_STEPS);
    if (missing.has('fullName') || missing.has('dateOfBirth')) {
      initialStep = Math.min(initialStep, 1);
    } else if (missing.has('city')) {
      initialStep = Math.max(2, Math.min(initialStep, 2));
    }
    setStep(initialStep);
    setInitialized(true);
  }, [data, initialized, locale, router]);

  if (isLoading || (data && !initialized && !data.onboarding?.profileCompleted)) {
    return <DashboardSkeleton />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Unable to load onboarding details"
        description="Please retry to load your saved community profile."
        onRetry={() => refetch()}
      />
    );
  }

  const hasExistingConsent = Boolean(data?.privacyConsentAt && data?.termsAcceptedAt);

  function validateStep(targetStep: number): string | null {
    if (targetStep === 1) {
      if (fullName.trim().length < 2) return 'Please enter your full name (at least 2 characters).';
      if (!dateOfBirth) return 'Please select your date of birth.';
    }
    if (targetStep === 2) {
      if (city.trim().length < 2) return 'Please enter or select your city.';
    }
    if (targetStep === 3 && mobileNumber.trim()) {
      if (!/^\+?[0-9]{10,15}$/.test(mobileNumber.trim())) {
        return 'Mobile number should be 10–15 digits (optional + prefix).';
      }
    }
    return null;
  }

  function buildPartialPayload(nextStepValue: number) {
    return {
      fullName: fullName.trim() || undefined,
      dateOfBirth: dateOfBirth || undefined,
      gender: gender ? (gender as 'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY') : null,
      preferredLanguage,
      city: city.trim() || undefined,
      addressLine1: addressLine1.trim() || undefined,
      district: district.trim() || undefined,
      state: stateName.trim() || undefined,
      postalCode: postalCode.trim() || undefined,
      mobileNumber: mobileNumber.trim() || '',
      nativeVillage: nativeVillage.trim() || undefined,
      gotra: gotra.trim() || undefined,
      onboardingStep: nextStepValue,
    };
  }

  async function handleSaveProgress(targetStep = step, advance = false) {
    setStepError(null);
    const errMsg = validateStep(step);
    if (errMsg && advance) {
      setStepError(errMsg);
      return;
    }

    setSaving(true);
    try {
      const nextStepValue = advance ? Math.min(TOTAL_STEPS, step + 1) : targetStep;
      await apiFetch('/members/me/onboarding', {
        method: 'PATCH',
        body: JSON.stringify(buildPartialPayload(nextStepValue)),
      });
      if (preferredLanguage !== locale) {
        await setLocale(preferredLanguage);
      }
      if (advance) {
        setStep(nextStepValue);
      } else {
        toast('Progress saved to your account.', 'success');
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to save progress.';
      setStepError(msg);
      toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setStepError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch<{ signedUrl?: string }>('/members/me/photo', {
        method: 'POST',
        body: formData,
      });
      if (res?.signedUrl) {
        setPhotoPreview(res.signedUrl);
      }
      toast('Profile photo uploaded.', 'success');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Photo upload failed.';
      setStepError(msg);
      toast(msg, 'error');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleCompleteOnboarding(e: React.FormEvent) {
    e.preventDefault();
    setStepError(null);

    const err1 = validateStep(1);
    if (err1) {
      setStep(1);
      setStepError(err1);
      return;
    }
    const err2 = validateStep(2);
    if (err2) {
      setStep(2);
      setStepError(err2);
      return;
    }

    const finalPrivacy = hasExistingConsent || privacyConsent;
    const finalTerms = hasExistingConsent || termsAccepted;
    if (!finalPrivacy || !finalTerms) {
      setStepError('Please read and accept both the Privacy Policy and Terms & Conditions.');
      return;
    }

    setSaving(true);
    try {
      await apiFetch<AuthUserSummary>('/members/me/onboarding/complete', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          dateOfBirth,
          gender: gender ? (gender as 'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY') : null,
          preferredLanguage,
          city: city.trim(),
          addressLine1: addressLine1.trim() || undefined,
          district: district.trim() || undefined,
          state: stateName.trim() || undefined,
          postalCode: postalCode.trim() || undefined,
          mobileNumber: mobileNumber.trim() || '',
          nativeVillage: nativeVillage.trim() || undefined,
          gotra: gotra.trim() || undefined,
          privacyConsent: finalPrivacy,
          termsAccepted: finalTerms,
        }),
      });
      await refreshUser();
      await refetch();
      toast('Profile completed! Welcome to Member Home.', 'success');
      router.replace('/dashboard');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not complete onboarding.';
      setStepError(msg);
      toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  const stepsMeta = [
    { num: 1, label: dict.onboarding.stepIdentity, icon: User },
    { num: 2, label: dict.onboarding.stepAddress, icon: MapPin },
    { num: 3, label: dict.onboarding.stepContactPhoto, icon: Camera },
    { num: 4, label: dict.onboarding.stepCommunity, icon: Users },
    { num: 5, label: dict.onboarding.stepConsent, icon: ShieldCheck },
  ];

  const missingList = data?.onboarding?.missingFields || [];
  const pct = Math.round((step / TOTAL_STEPS) * 100);

  return (
    <div className="mx-auto max-w-2xl space-y-5" data-testid="member-onboarding-wizard">
      <Card className="p-5 sm:p-6 bg-[#101D35] text-white border-[#D6A84B]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="gold">{dict.onboarding.badge}</Badge>
          <span className="text-xs font-semibold text-[#D6A84B]">
            {dict.welcomeIntro.stepOf} {step} / {TOTAL_STEPS} ({pct}%)
          </span>
        </div>
        <h1 className="mt-2 text-xl sm:text-2xl font-bold">{dict.onboarding.title}</h1>
        <p className="mt-1 text-sm text-slate-200">{dict.onboarding.subtitle}</p>

        <div className="mt-4 h-2.5 w-full rounded-full bg-[#172744] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-[#D6A84B] transition-all duration-300" style={{ width: `${pct}%` }} />
        </div>

        <div className="mt-4 grid grid-cols-5 gap-1.5">
          {stepsMeta.map((s) => {
            const Icon = s.icon;
            const active = step === s.num;
            const done = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`flex flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[11px] font-semibold cursor-pointer min-h-[48px] transition-colors ${
                  active
                    ? 'bg-[#D6A84B] text-[#101D35]'
                    : done
                      ? 'bg-[#28745B] text-white'
                      : 'bg-[#172744] text-slate-300 hover:bg-[#1e3358]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate max-w-full hidden sm:inline">{s.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {missingList.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p className="font-semibold">{dict.onboarding.incompleteNotice}</p>
          <p className="mt-0.5 text-xs text-amber-900">
            Remaining required items: <strong>{missingList.join(', ')}</strong>
          </p>
        </div>
      )}

      {stepError && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-[#991B1B] flex items-start gap-2">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <span>{stepError}</span>
        </div>
      )}

      <Card className="p-5 sm:p-7">
        <form onSubmit={handleCompleteOnboarding} className="space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#101D35]">{dict.onboarding.stepIdentity}</h2>
              <div>
                <label className="block text-sm font-semibold mb-1.5">{dict.auth.fullName} *</label>
                <Input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={2}
                  data-testid="onboarding-fullname"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Date of Birth *</label>
                  <Input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    required
                    data-testid="onboarding-dob"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Gender (Optional)</label>
                  <Select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    data-testid="onboarding-gender"
                  >
                    <option value="">Prefer to skip for now</option>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                    <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                  </Select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">{dict.auth.preferredLanguage}</label>
                <Select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as SupportedLocale)}
                >
                  {SUPPORTED_LOCALES.map((loc) => (
                    <option key={loc} value={loc}>
                      {LOCALE_LABELS[loc].native} ({LOCALE_LABELS[loc].english})
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#101D35]">{dict.onboarding.stepAddress}</h2>
              <div>
                <label className="block text-sm font-semibold mb-1.5">City / Town *</label>
                <Input
                  list="onboarding-city-options"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Rajkot, Ahmedabad, Surat"
                  required
                  data-testid="onboarding-city"
                />
                <datalist id="onboarding-city-options">
                  {(cities || []).map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1.5">Street Address / Locality</label>
                <Input
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                  placeholder="House no., street, society, landmark"
                  data-testid="onboarding-address"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">District</label>
                  <Input value={district} onChange={(e) => setDistrict(e.target.value)} />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5">State</label>
                  <Input value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="Gujarat" />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5">PIN Code</label>
                  <Input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#101D35]">{dict.onboarding.stepContactPhoto}</h2>
              <div>
                <label className="block text-sm font-semibold mb-1.5">{dict.auth.mobile} (Optional)</label>
                <Input
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="+919876543210"
                  data-testid="onboarding-mobile"
                />
              </div>
              <div className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-4 space-y-3">
                <label className="block text-sm font-semibold text-[#101D35]">
                  Profile Photo (Optional)
                </label>
                <div className="flex flex-wrap items-center gap-4">
                  {photoPreview ? (
                    <img
                      src={photoPreview}
                      alt="Profile preview"
                      className="h-16 w-16 rounded-xl object-cover border border-[#D6A84B]"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#101D35] text-[#D6A84B] font-bold text-lg">
                      {(fullName || 'BC').slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                    className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-[#101D35] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#D6A84B] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#101D35]">{dict.onboarding.stepCommunity}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Native Village / Vatan (Optional)</label>
                  <Input
                    value={nativeVillage}
                    onChange={(e) => setNativeVillage(e.target.value)}
                    data-testid="onboarding-village"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Gotra (Optional)</label>
                  <Input
                    value={gotra}
                    onChange={(e) => setGotra(e.target.value)}
                    data-testid="onboarding-gotra"
                  />
                </div>
              </div>
              <p className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-3.5 text-sm text-[#475569]">
                {dict.onboarding.noSensitiveNote}
              </p>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#101D35]">{dict.onboarding.stepConsent}</h2>
              <div className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-4 space-y-2 text-sm">
                <div>
                  <span className="text-[#475569]">Full Name:</span>{' '}
                  <strong className="text-[#101D35]">{fullName || '—'}</strong>
                </div>
                <div>
                  <span className="text-[#475569]">Date of Birth:</span>{' '}
                  <strong className="text-[#101D35]">{dateOfBirth || '—'}</strong>
                </div>
                <div>
                  <span className="text-[#475569]">City:</span>{' '}
                  <strong className="text-[#101D35]">{city || '—'}</strong>
                </div>
                <div>
                  <span className="text-[#475569]">Mobile:</span>{' '}
                  <strong className="text-[#101D35]">{mobileNumber || 'Not provided'}</strong>
                </div>
              </div>

              {hasExistingConsent ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
                  <span>Your Privacy Policy &amp; Terms consent is already verified on record.</span>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-[#D6A84B]/50 bg-[#FDFCF9] p-4">
                  <label className="flex items-start gap-3 text-sm cursor-pointer min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={privacyConsent}
                      onChange={(e) => setPrivacyConsent(e.target.checked)}
                      className="mt-1 h-5 w-5 accent-[#101D35]"
                      data-testid="onboarding-privacy-checkbox"
                    />
                    <span>
                      {dict.onboarding.privacyCheck}{' '}
                      <Link href="/privacy-policy" target="_blank" className="underline text-[#28745B] font-semibold">
                        ({dict.nav.privacy})
                      </Link>
                    </span>
                  </label>
                  <label className="flex items-start gap-3 text-sm cursor-pointer min-h-[44px]">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      className="mt-1 h-5 w-5 accent-[#101D35]"
                      data-testid="onboarding-terms-checkbox"
                    />
                    <span>
                      {dict.onboarding.termsCheck}{' '}
                      <Link href="/terms" target="_blank" className="underline text-[#28745B] font-semibold">
                        ({dict.nav.terms})
                      </Link>
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#efeae0]">
            <div className="flex items-center gap-2">
              {step > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setStepError(null);
                    setStep((s) => Math.max(1, s - 1));
                  }}
                  className="min-h-[44px]"
                >
                  <ChevronLeft className="h-4 w-4" />
                  {dict.onboarding.back}
                </Button>
              )}
              <ButtonLoader
                type="button"
                variant="outline"
                loading={saving}
                loadingText={dict.onboarding.saving}
                onClick={() => handleSaveProgress(step, false)}
                className="min-h-[44px]"
                data-testid="onboarding-save-progress"
              >
                <Save className="h-4 w-4" />
                {dict.onboarding.saveProgress}
              </ButtonLoader>
            </div>

            {step < TOTAL_STEPS ? (
              <ButtonLoader
                type="button"
                variant="primary"
                loading={saving}
                loadingText={dict.onboarding.saving}
                onClick={() => handleSaveProgress(step, true)}
                className="min-h-[46px]"
                data-testid="onboarding-next"
              >
                {dict.onboarding.next}
                <ChevronRight className="h-4 w-4" />
              </ButtonLoader>
            ) : (
              <ButtonLoader
                type="submit"
                variant="gold"
                loading={saving}
                loadingText={dict.onboarding.saving}
                className="min-h-[46px]"
                data-testid="onboarding-complete-submit"
              >
                <CheckCircle2 className="h-4 w-4" />
                {dict.onboarding.finish}
              </ButtonLoader>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
}
