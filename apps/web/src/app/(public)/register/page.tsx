'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema } from '@babar/validation';
import { AuthUserSummary, LocaleCode, PublicAuthConfig } from '@babar/shared-types';
import { LOCALE_LABELS, SUPPORTED_LOCALES } from '@babar/config';
import { AlertCircle, UserX } from 'lucide-react';
import { API_BASE, apiFetch, ApiError } from '@/lib/api';
import { getOAuthErrorMessage } from '@/lib/oauth-errors';
import { extractOtpCooldownSeconds, resolvePostAuthDestination } from '@/lib/post-auth';
import { useApp } from '@/components/providers';
import { Button, Card, Input, Select, Skeleton } from '@/components/ui/primitives';
import { ButtonLoader, FormLoader } from '@/components/loading';
import { BrandLogo } from '@/components/brand/BrandLogo';

type RegisterFormValues = {
  fullName: string;
  email: string;
  mobileNumber?: string;
  city?: string;
  password: string;
  preferredLanguage: LocaleCode;
  privacyConsent: true;
  termsAccepted: true;
};

function RegisterFormInner() {
  const { locale, dict, t, refreshUser, toast } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();

  const { data: authCfg, isLoading: cfgLoading } = useQuery({
    queryKey: ['auth-config'],
    queryFn: () => apiFetch<PublicAuthConfig>('/auth/config'),
  });

  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  const oauthError = searchParams.get('oauth_error');

  useEffect(() => {
    apiFetch<Array<{ id: string; name: string }>>('/cities/public')
      .then((res) => setCities(res || []))
      .catch(() => {});
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      preferredLanguage: locale as LocaleCode,
    },
  });

  const publicRegEnabled = authCfg ? authCfg.publicRegistrationEnabled : true;
  const emailRegEnabled = authCfg ? authCfg.emailRegistrationEnabled : true;
  const googleRegEnabled = authCfg ? authCfg.googleRegistrationEnabled && authCfg.publicRegistrationEnabled : false;

  async function onSubmit(values: RegisterFormValues) {
    setFormError(null);
    try {
      const res = await apiFetch<{
        user: AuthUserSummary;
        verificationRequired: boolean;
        accessToken?: string;
      }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      if (res.verificationRequired) {
        setRegisteredEmail(values.email);
        setResendCooldown(60);
        setStep('otp');
        toast('Account created! Enter the 6-digit verification OTP sent to your email.', 'success');
      } else {
        await refreshUser();
        toast('Account created! Please finish setting up your community profile.', 'success');
        router.push(resolvePostAuthDestination(res.user));
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Registration failed';
      setFormError(msg);
      toast(msg, 'error');
    }
  }

  async function handleResendOtp() {
    if (resending || resendCooldown > 0 || !registeredEmail) return;
    setResending(true);
    setFormError(null);
    try {
      await apiFetch('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ email: registeredEmail, purpose: 'EMAIL_VERIFICATION' }),
      });
      setResendCooldown(60);
      toast('A new verification code has been sent to your email.', 'info');
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setResendCooldown(extractOtpCooldownSeconds(err));
      }
      const msg = err instanceof ApiError ? err.message : 'Could not resend OTP';
      setFormError(msg);
      toast(msg, 'error');
    } finally {
      setResending(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (verifying) return;
    setVerifying(true);
    setFormError(null);
    try {
      const res = await apiFetch<{ user: AuthUserSummary }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ email: registeredEmail, code: otpCode }),
      });
      await refreshUser();
      toast('Email verified! Complete your profile to get started.', 'success');
      router.push(resolvePostAuthDestination(res.user));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Invalid OTP';
      setFormError(msg);
      toast(msg, 'error');
    } finally {
      setVerifying(false);
    }
  }

  if (cfgLoading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <Card className="p-6 sm:p-8">
        <div className="mb-4 flex justify-center sm:justify-start">
          <BrandLogo variant="portal" priority />
        </div>
        <h1 className="text-2xl font-bold text-[#101D35]">{dict.auth.registerTitle}</h1>
        <p className="mt-1 text-sm text-[#475569] mb-6">{dict.auth.registerSubtitle}</p>

        {oauthError && (
          <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-[#991B1B] flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              {getOAuthErrorMessage(oauthError, authCfg?.registrationDisabledMessage)}
            </span>
          </div>
        )}

        {!publicRegEnabled || (!emailRegEnabled && !googleRegEnabled) ? (
          <div
            data-testid="registration-disabled-notice"
            className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-center space-y-3"
          >
            <UserX className="h-9 w-9 text-amber-700 mx-auto" />
            <h2 className="text-base font-bold text-[#101D35]">
              Public Registration is Currently Closed
            </h2>
            <p className="text-xs text-[#475569] leading-relaxed">
              {authCfg?.registrationDisabledMessage ||
                'New public account registrations are temporarily paused. Existing registered users can continue signing in.'}
            </p>
            <div className="pt-1">
              <Link href="/login">
                <Button variant="gold" size="sm">
                  Sign In to Existing Account
                </Button>
              </Link>
            </div>
          </div>
        ) : step === 'form' ? (
          <>
            {googleRegEnabled && (
              <div className="mb-5">
                <a
                  href={`${API_BASE}/auth/google?intent=register&returnTo=/dashboard`}
                  data-testid="google-register-button"
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#d6cfc0] bg-white hover:bg-[#FDFCF9] px-4 py-2.5 text-sm font-semibold text-[#101D35] shadow-xs transition-colors"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </a>
                {emailRegEnabled && (
                  <div className="relative my-4 flex items-center justify-center">
                    <span className="h-px w-full bg-[#efeae0]" />
                    <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-[#475569] shrink-0">
                      Or Register with Email
                    </span>
                    <span className="h-px w-full bg-[#efeae0]" />
                  </div>
                )}
              </div>
            )}

            {emailRegEnabled && (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">{dict.auth.fullName}</label>
                  <Input {...register('fullName')} />
                  {errors.fullName?.message && (
                    <p className="mt-1 text-xs text-red-700">{t(errors.fullName.message)}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1">{dict.auth.email}</label>
                  <Input type="email" {...register('email')} />
                  {errors.email?.message && (
                    <p className="mt-1 text-xs text-red-700">{t(errors.email.message)}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold mb-1">{dict.auth.mobile}</label>
                    <Input {...register('mobileNumber')} placeholder="+919876543210" />
                    {errors.mobileNumber?.message && (
                      <p className="mt-1 text-xs text-red-700">{t(errors.mobileNumber.message)}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-1">
                      {dict.auth.preferredLanguage}
                    </label>
                    <Select {...register('preferredLanguage')}>
                      {SUPPORTED_LOCALES.map((loc) => (
                        <option key={loc} value={loc}>
                          {LOCALE_LABELS[loc].native}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1">City / Region</label>
                  <Input
                    list="babar-city-options"
                    placeholder="e.g. Rajkot, Ahmedabad, Surat, Vadodara..."
                    {...register('city')}
                  />
                  <datalist id="babar-city-options">
                    {cities.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-1">{dict.auth.password}</label>
                  <Input type="password" {...register('password')} />
                  {errors.password?.message && (
                    <p className="mt-1 text-xs text-red-700">{t(errors.password.message)}</p>
                  )}
                </div>

                <div className="space-y-2 pt-2">
                  <label className="flex items-start gap-2.5 text-sm">
                    <input type="checkbox" {...register('privacyConsent')} className="mt-1 h-4 w-4" />
                    <span>
                      {dict.auth.privacyConsent}{' '}
                      <Link href="/privacy-policy" className="underline text-[#28745B]">
                        ({dict.nav.privacy})
                      </Link>
                    </span>
                  </label>
                  {errors.privacyConsent?.message && (
                    <p className="text-xs text-red-700">{t(errors.privacyConsent.message)}</p>
                  )}

                  <label className="flex items-start gap-2.5 text-sm">
                    <input type="checkbox" {...register('termsAccepted')} className="mt-1 h-4 w-4" />
                    <span>
                      {dict.auth.termsAccepted}{' '}
                      <Link href="/terms" className="underline text-[#28745B]">
                        ({dict.nav.terms})
                      </Link>
                    </span>
                  </label>
                  {errors.termsAccepted?.message && (
                    <p className="text-xs text-red-700">{t(errors.termsAccepted.message)}</p>
                  )}
                </div>

                <FormLoader
                  loading={isSubmitting}
                  loadingText="Creating your Babar Community account..."
                  errorMessage={formError}
                />
                <ButtonLoader
                  type="submit"
                  className="w-full"
                  loading={isSubmitting}
                  loadingText="Creating Account..."
                >
                  {dict.auth.submitRegister}
                </ButtonLoader>
              </form>
            )}
          </>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <p className="text-sm text-[#202938]">
              Verification code sent to <strong>{registeredEmail}</strong>.
            </p>
            <div>
              <label className="block text-sm font-semibold mb-1">{dict.auth.otpCode}</label>
              <Input
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
              />
            </div>
            <FormLoader
              loading={verifying}
              loadingText="Verifying OTP..."
              errorMessage={formError}
            />
            <ButtonLoader
              type="submit"
              className="w-full"
              loading={verifying}
              loadingText="Verifying..."
            >
              {dict.auth.verifyOtp}
            </ButtonLoader>
            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendCooldown > 0 || resending}
                className="font-semibold text-[#28745B] hover:underline disabled:text-slate-400 cursor-pointer min-h-[36px]"
              >
                {resendCooldown > 0 ? `${dict.oauthLink.resendIn} ${resendCooldown}s` : dict.auth.sendOtp}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep('form');
                  setOtpCode('');
                }}
                className="font-semibold text-[#475569] hover:underline cursor-pointer min-h-[36px]"
              >
                {dict.onboarding.back}
              </button>
            </div>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-[#475569]">
          {dict.auth.hasAccount}{' '}
          <Link href="/login" className="font-semibold text-[#101D35] hover:underline">
            {dict.nav.login}
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-12"><Skeleton className="h-96" /></div>}>
      <RegisterFormInner />
    </Suspense>
  );
}
