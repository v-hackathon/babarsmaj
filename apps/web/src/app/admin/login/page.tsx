'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Lock, Mail, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AuthUserSummary, PublicAuthConfig } from '@babar/shared-types';
import { API_BASE, apiFetch, ApiError } from '@/lib/api';
import { extractOtpCooldownSeconds, resolvePostAuthDestination } from '@/lib/post-auth';
import { getOAuthErrorMessage } from '@/lib/oauth-errors';
import { useApp } from '@/components/providers';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { GoogleLinkConfirmCard } from '@/components/auth/GoogleLinkConfirmCard';
import { Button, Card, Input, Skeleton } from '@/components/ui/primitives';
import { ButtonLoader, FormLoader } from '@/components/loading';

function AdminLoginInner() {
  const { user, dict, refreshUser, logout, toast } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();

  const { data: authCfg } = useQuery({
    queryKey: ['auth-config'],
    queryFn: () => apiFetch<PublicAuthConfig>('/auth/config'),
  });

  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const oauthLinkToken = searchParams.get('oauth_link');
  const oauthErrorMessage = getOAuthErrorMessage(searchParams.get('oauth_error'));

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setInterval(() => {
      setOtpCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [otpCooldown]);

  useEffect(() => {
    if (user?.onboarding?.isAdminPortalUser) {
      router.replace(
        resolvePostAuthDestination(user, { appTarget: 'admin' }),
      );
    }
  }, [user, router]);

  if (oauthLinkToken) {
    return (
      <div className="min-h-screen bg-[#101D35] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <GoogleLinkConfirmCard
            token={oauthLinkToken}
            backHref="/admin/login"
            appTarget="admin"
          />
        </div>
      </div>
    );
  }

  const emailPasswordEnabled = authCfg ? authCfg.emailPasswordLoginEnabled : true;
  const otpEnabled = authCfg ? authCfg.otpLoginEnabled : true;
  const googleEnabled = authCfg ? authCfg.googleLoginEnabled && authCfg.loginEnabled : false;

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
          rememberMe: false,
          appTarget: 'admin',
        }),
      });
      await refreshUser();
      toast('Administrator authentication successful.', 'success');
      router.replace(
        resolvePostAuthDestination(res.user, { appTarget: 'admin' }),
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Admin sign-in failed.';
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
      toast('If this administrator account exists, a 6-digit OTP has been sent.', 'info');
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setOtpCooldown(extractOtpCooldownSeconds(err));
      }
      const msg = err instanceof ApiError ? err.message : 'Unable to send verification code.';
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
          appTarget: 'admin',
        }),
      });
      await refreshUser();
      toast('Administrator verified cleanly.', 'success');
      router.replace(
        resolvePostAuthDestination(res.user, { appTarget: 'admin' }),
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'OTP verification failed.';
      setFormError(msg);
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#101D35] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Card className="p-6 sm:p-8 border-[#D6A84B]">
          <div className="text-center mb-6">
            <div className="mb-3 flex justify-center">
              <BrandLogo variant="portal" priority />
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#101D35] px-3 py-1 text-xs font-semibold text-[#D6A84B] mb-2">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{dict.nav.adminPortal}</span>
            </div>
            <h1 className="text-2xl font-bold text-[#101D35]">{dict.adminAuth.title}</h1>
            <p className="mt-1 text-sm text-[#475569]">{dict.adminAuth.subtitle}</p>
          </div>

          {user && !user.onboarding?.isAdminPortalUser && (
            <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 text-sm text-amber-950" data-testid="admin-login-member-blocked">
              <div className="flex items-start gap-2 font-semibold">
                <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                <span>{dict.adminAuth.memberNotice}</span>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={logout} className="min-h-[40px]">
                  {dict.nav.logout}
                </Button>
                <Link href="/dashboard">
                  <Button size="sm" variant="primary" className="min-h-[40px]">
                    {dict.nav.memberPortal}
                  </Button>
                </Link>
              </div>
            </div>
          )}

          {(oauthErrorMessage || formError) && (
            <div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-[#991B1B] flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{oauthErrorMessage || formError}</span>
            </div>
          )}

          {googleEnabled && (
            <div className="mb-5">
              <a
                href={`${API_BASE}/auth/google?intent=login&appTarget=admin&returnTo=/admin`}
                data-testid="admin-google-login-button"
                className="w-full inline-flex min-h-[44px] items-center justify-center gap-2.5 rounded-xl border border-[#d6cfc0] bg-white hover:bg-[#FDFCF9] px-4 py-2.5 text-sm font-semibold text-[#101D35] shadow-xs transition-colors"
              >
                <span>Continue with Authorized Google Account</span>
              </a>
              {(emailPasswordEnabled || otpEnabled) && (
                <div className="relative my-4 flex items-center justify-center">
                  <span className="h-px w-full bg-[#efeae0]" />
                  <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-[#475569] shrink-0">
                    Or Admin Credentials
                  </span>
                  <span className="h-px w-full bg-[#efeae0]" />
                </div>
              )}
            </div>
          )}

          {emailPasswordEnabled && otpEnabled && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#F7F6F2] mb-5">
              <button
                type="button"
                onClick={() => setMode('password')}
                className={`min-h-[42px] py-2 rounded-md text-sm font-semibold cursor-pointer ${
                  mode === 'password' ? 'bg-white text-[#101D35] shadow-xs' : 'text-[#475569]'
                }`}
              >
                {dict.auth.passwordTab}
              </button>
              <button
                type="button"
                onClick={() => setMode('otp')}
                className={`min-h-[42px] py-2 rounded-md text-sm font-semibold cursor-pointer ${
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
                  data-testid="admin-login-email"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">{dict.auth.password}</label>
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  data-testid="admin-login-password"
                />
              </div>
              <FormLoader loading={loading} loadingText="Verifying admin privileges..." errorMessage={null} />
              <ButtonLoader
                type="submit"
                className="w-full min-h-[46px]"
                loading={loading}
                loadingText="Signing In..."
                data-testid="admin-login-submit"
              >
                <Lock className="h-4 w-4" />
                {dict.auth.submitLogin}
              </ButtonLoader>
            </form>
          ) : otpEnabled ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold mb-1">{dict.auth.email}</label>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              {!otpSent ? (
                <ButtonLoader
                  type="button"
                  onClick={handleSendOtp}
                  className="w-full min-h-[46px]"
                  loading={loading}
                  disabled={!email || otpCooldown > 0}
                  loadingText="Sending OTP..."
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
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                    />
                  </div>
                  <ButtonLoader
                    type="submit"
                    className="w-full min-h-[46px]"
                    loading={loading}
                    loadingText="Verifying..."
                  >
                    {dict.auth.verifyOtp}
                  </ButtonLoader>
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    disabled={otpCooldown > 0 || loading}
                    className="text-xs font-semibold text-[#28745B] hover:underline disabled:text-slate-400 cursor-pointer"
                  >
                    {otpCooldown > 0 ? `${dict.oauthLink.resendIn} ${otpCooldown}s` : dict.auth.sendOtp}
                  </button>
                </>
              )}
            </form>
          ) : null}

          <div className="mt-6 rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-3.5 text-xs text-[#475569] leading-relaxed" data-testid="admin-no-public-reg-notice">
            {dict.adminAuth.noPublicReg}
          </div>

          <div className="mt-4 text-center text-xs">
            <Link href="/login" className="font-semibold text-[#101D35] hover:underline">
              ← {dict.nav.login}
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#101D35] flex items-center justify-center p-4"><Skeleton className="h-96 w-full max-w-md" /></div>}>
      <AdminLoginInner />
    </Suspense>
  );
}
