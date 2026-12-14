'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Lock, Mail } from 'lucide-react';
import { AuthUserSummary, PublicAuthConfig } from '@babar/shared-types';
import { API_BASE, apiFetch, ApiError } from '@/lib/api';
import { extractOtpCooldownSeconds, resolvePostAuthDestination } from '@/lib/post-auth';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { Card, Input, Skeleton } from '@/components/ui/primitives';
import { ButtonLoader, FormLoader } from '@/components/loading';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { GoogleLinkConfirmCard } from '@/components/auth/GoogleLinkConfirmCard';
import { getOAuthErrorMessage } from '@/lib/oauth-errors';

function GoogleIcon() {
  return (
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
  );
}

function LoginFormInner() {
  const { dict, refreshUser, toast } = useApp();
  const { isAppMode } = useAppMode();
  const router = useRouter();
  const searchParams = useSearchParams();

  const { data: authCfg } = useQuery({
    queryKey: ['auth-config'],
    queryFn: () => apiFetch<PublicAuthConfig>('/auth/config'),
  });

  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const oauthErrorCode = searchParams.get('oauth_error');
  const oauthErrorMessage = getOAuthErrorMessage(oauthErrorCode);
  const oauthLinkToken = searchParams.get('oauth_link');

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setInterval(() => {
      setOtpCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [otpCooldown]);

  if (oauthLinkToken) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <GoogleLinkConfirmCard token={oauthLinkToken} backHref="/login" appTarget="member" />
      </div>
    );
  }

  const loginEnabled = authCfg ? authCfg.loginEnabled : true;
  const emailPasswordEnabled = authCfg ? authCfg.emailPasswordLoginEnabled : true;
  const otpEnabled = authCfg ? authCfg.otpLoginEnabled : true;
  const googleEnabled = authCfg ? authCfg.googleLoginEnabled && authCfg.loginEnabled : false;
  const forgotEnabled = authCfg ? authCfg.forgotPasswordEnabled : true;
  const rememberEnabled = authCfg ? authCfg.rememberMeEnabled : true;
  const regEnabled = authCfg ? authCfg.publicRegistrationEnabled : true;

  useEffect(() => {
    if (!emailPasswordEnabled && otpEnabled) {
      setMode('otp');
    } else if (emailPasswordEnabled && !otpEnabled) {
      setMode('password');
    }
  }, [emailPasswordEnabled, otpEnabled]);

  async function handlePasswordLogin(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setFormError(null);
    try {
      const res = await apiFetch<{ user: AuthUserSummary }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          rememberMe: rememberEnabled ? rememberMe : false,
          ...(isAppMode ? { appTarget: 'member' } : {}),
        }),
      });
      await refreshUser();
      toast('Signed in successfully.', 'success');
      router.push(resolvePostAuthDestination(res.user));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Login failed';
      setFormError(msg);
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendOtp() {
    if (loading || otpCooldown > 0) return;
    setLoading(true);
    setFormError(null);
    try {
      await apiFetch('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ email, purpose: 'LOGIN' }),
      });
      setOtpSent(true);
      setOtpCooldown(60);
      toast('If the email exists, a 6-digit OTP has been sent.', 'info');
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setOtpCooldown(extractOtpCooldownSeconds(err));
      }
      const msg = err instanceof ApiError ? err.message : 'Could not send OTP';
      setFormError(msg);
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setFormError(null);
    try {
      const res = await apiFetch<{ user: AuthUserSummary }>('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          email,
          code: otpCode,
          ...(isAppMode ? { appTarget: 'member' } : {}),
        }),
      });
      await refreshUser();
      toast('Verified and signed in.', 'success');
      router.push(resolvePostAuthDestination(res.user));
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'OTP verification failed';
      setFormError(msg);
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="p-6 sm:p-8">
        <div className="text-center mb-6">
          <div className="mb-3 flex justify-center">
            <BrandLogo variant="portal" priority />
          </div>
          <h1 className="text-2xl font-bold text-[#101D35]">{dict.auth.loginTitle}</h1>
          <p className="mt-1 text-sm text-[#475569]">{dict.auth.loginSubtitle}</p>
        </div>

        {(oauthErrorMessage || formError) && (
          <div className="mb-4 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-[#991B1B] flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{oauthErrorMessage || formError}</span>
          </div>
        )}

        {!loginEnabled ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-center space-y-2 text-sm text-amber-900">
            <p className="font-bold">Sign-In Temporarily Disabled</p>
            <p className="text-xs leading-relaxed">
              {authCfg?.loginDisabledMessage ||
                'Member sign-in is temporarily disabled by the platform administrator.'}
            </p>
          </div>
        ) : (
          <>
            {googleEnabled && (
              <div className="mb-5">
                <a
                  href={`${API_BASE}/auth/google?intent=login&returnTo=/dashboard`}
                  data-testid="google-login-button"
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#d6cfc0] bg-white hover:bg-[#FDFCF9] px-4 py-2.5 text-sm font-semibold text-[#101D35] shadow-xs transition-colors"
                >
                  <GoogleIcon />
                  <span>Continue with Google</span>
                </a>
                {(emailPasswordEnabled || otpEnabled) && (
                  <div className="relative my-4 flex items-center justify-center">
                    <span className="h-px w-full bg-[#efeae0]" />
                    <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-[#475569] shrink-0">
                      Or Sign In with Email
                    </span>
                    <span className="h-px w-full bg-[#efeae0]" />
                  </div>
                )}
              </div>
            )}

            {emailPasswordEnabled && otpEnabled && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#F7F6F2] mb-6">
                <button
                  type="button"
                  onClick={() => setMode('password')}
                  className={`py-2 rounded-md text-sm font-semibold cursor-pointer ${
                    mode === 'password' ? 'bg-white text-[#101D35] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  {dict.auth.passwordTab}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('otp')}
                  className={`py-2 rounded-md text-sm font-semibold cursor-pointer ${
                    mode === 'otp' ? 'bg-white text-[#101D35] shadow-xs' : 'text-[#475569]'
                  }`}
                >
                  {dict.auth.otpTab}
                </button>
              </div>
            )}

            {mode === 'password' && emailPasswordEnabled ? (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">{dict.auth.email}</label>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-1">{dict.auth.password}</label>
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  {rememberEnabled ? (
                    <label className="inline-flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#D6AA48]"
                      />
                      Remember me
                    </label>
                  ) : (
                    <span />
                  )}

                  {forgotEnabled && (
                    <Link
                      href="/forgot-password"
                      className="text-xs font-semibold text-[#28745B] hover:underline"
                    >
                      {dict.auth.forgotPassword}
                    </Link>
                  )}
                </div>

                <FormLoader
                  loading={loading}
                  loadingText="Authenticating member credentials..."
                  errorMessage={null}
                />
                <ButtonLoader
                  type="submit"
                  className="w-full"
                  loading={loading}
                  loadingText="Authenticating..."
                >
                  <Lock className="h-4 w-4" />
                  {dict.auth.submitLogin}
                </ButtonLoader>
              </form>
            ) : otpEnabled ? (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold mb-1">{dict.auth.email}</label>
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                {!otpSent ? (
                  <ButtonLoader
                    type="button"
                    onClick={handleSendOtp}
                    className="w-full"
                    loading={loading}
                    loadingText="Sending OTP..."
                    disabled={!email}
                  >
                    <Mail className="h-4 w-4" />
                    {dict.auth.sendOtp}
                  </ButtonLoader>
                ) : (
                  <>
                    <div>
                      <label className="block text-sm font-semibold mb-1">{dict.auth.otpCode}</label>
                      <Input
                        maxLength={6}
                        required
                        placeholder="123456"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                      />
                    </div>
                    <FormLoader
                      loading={loading}
                      loadingText="Verifying one-time passcode..."
                      errorMessage={null}
                    />
                    <ButtonLoader
                      type="submit"
                      className="w-full"
                      loading={loading}
                      loadingText="Verifying..."
                    >
                      {dict.auth.verifyOtp}
                    </ButtonLoader>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={otpCooldown > 0 || loading}
                        className="font-semibold text-[#28745B] hover:underline disabled:text-slate-400 cursor-pointer min-h-[36px]"
                      >
                        {otpCooldown > 0 ? `${dict.oauthLink.resendIn} ${otpCooldown}s` : dict.auth.sendOtp}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode('');
                        }}
                        className="font-semibold text-[#475569] hover:underline cursor-pointer min-h-[36px]"
                      >
                        {dict.onboarding.back}
                      </button>
                    </div>
                  </>
                )}
              </form>
            ) : !googleEnabled ? (
              <p className="text-center text-xs text-[#475569]">
                No sign-in methods are currently enabled. Contact your administrator.
              </p>
            ) : null}
          </>
        )}

        {regEnabled && (
          <p className="mt-6 text-center text-sm text-[#475569]">
            {dict.auth.noAccount}{' '}
            <Link href="/register" className="font-semibold text-[#101D35] hover:underline">
              {dict.nav.register}
            </Link>
          </p>
        )}
        {!isAppMode && (
          <p className="mt-3 text-center text-xs text-[#475569]">
            <Link href="/admin/login" className="font-semibold text-[#101D35] hover:underline">
              {dict.adminAuth.title} →
            </Link>
          </p>
        )}
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-12"><Skeleton className="h-96" /></div>}>
      <LoginFormInner />
    </Suspense>
  );
}
