'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Clock, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { AuthUserSummary } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { extractOtpCooldownSeconds, resolvePostAuthDestination } from '@/lib/post-auth';
import { useApp } from '@/components/providers';
import { Button, Card, Input, Skeleton } from '@/components/ui/primitives';
import { ButtonLoader } from '@/components/loading';

type LinkContextResponse = {
  emailHint: string;
  hasPassword: boolean;
  otpSupported: boolean;
  appTarget: 'member' | 'admin';
  expiresAt: string;
};

export function GoogleLinkConfirmCard({
  token,
  backHref = '/login',
  appTarget = 'member',
}: {
  token: string;
  backHref?: string;
  appTarget?: 'member' | 'admin';
}) {
  const { dict, refreshUser, toast } = useApp();
  const router = useRouter();

  const {
    data: ctx,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['google-link-context', token],
    queryFn: () =>
      apiFetch<LinkContextResponse>(
        `/auth/google/link-context?token=${encodeURIComponent(token)}`,
      ),
    retry: 0,
  });

  const [method, setMethod] = useState<'password' | 'otp'>('password');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (ctx && !ctx.hasPassword) {
      setMethod('otp');
    }
  }, [ctx]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  async function handleSendOtp() {
    if (sendingOtp || cooldownSeconds > 0) return;
    setSendingOtp(true);
    setErrorMsg(null);
    try {
      await apiFetch('/auth/google/link-otp', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      setOtpSent(true);
      setCooldownSeconds(60);
      toast('Verification code sent to your registered email.', 'info');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setCooldownSeconds(extractOtpCooldownSeconds(err));
        }
        setErrorMsg(err.message);
        toast(err.message, 'error');
      } else {
        setErrorMsg('Failed to send verification code.');
      }
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleConfirmLink(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ user: AuthUserSummary; redirectTo: string }>(
        '/auth/google/confirm-link',
        {
          method: 'POST',
          body: JSON.stringify(
            method === 'password'
              ? { token, method: 'password', password }
              : { token, method: 'otp', otpCode },
          ),
        },
      );
      await refreshUser();
      toast('Google account linked and verified cleanly.', 'success');
      const target =
        res.redirectTo ||
        resolvePostAuthDestination(res.user, {
          appTarget: ctx?.appTarget || appTarget,
        });
      router.replace(target);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to link Google account.';
      setErrorMsg(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <Card className="p-6 sm:p-8 space-y-4">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-11 w-full" />
      </Card>
    );
  }

  if (isError || !ctx) {
    return (
      <Card className="p-6 sm:p-8 space-y-4 border-red-200">
        <div className="flex items-start gap-2.5 text-[#991B1B]">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-bold">{dict.oauthLink.title}</h2>
            <p className="mt-1 text-sm text-[#475569]">{dict.oauthLink.expired}</p>
          </div>
        </div>
        <Link href={backHref} className="block">
          <Button variant="primary" className="w-full min-h-[44px]">
            {dict.oauthLink.backToLogin}
          </Button>
        </Link>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-8 space-y-5 border-[#D6A84B]/50">
      <div className="space-y-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#101D35] px-3 py-1 text-xs font-semibold text-[#D6A84B]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{ctx.emailHint}</span>
        </div>
        <h2 className="text-xl font-bold text-[#101D35]">{dict.oauthLink.title}</h2>
        <p className="text-sm text-[#475569]">{dict.oauthLink.subtitle}</p>
        <p className="text-xs text-[#475569] flex items-center gap-1">
          <Clock className="h-3.5 w-3.5 text-[#D6A84B]" />
          <span>
            Expires at {new Date(ctx.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </p>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-[#991B1B] flex items-start gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {ctx.hasPassword && ctx.otpSupported && (
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F7F6F2] p-1">
          <button
            type="button"
            onClick={() => setMethod('password')}
            className={`min-h-[44px] rounded-lg px-2 py-2 text-xs sm:text-sm font-semibold cursor-pointer ${
              method === 'password'
                ? 'bg-white text-[#101D35] shadow-xs'
                : 'text-[#475569]'
            }`}
          >
            {dict.oauthLink.methodPassword}
          </button>
          <button
            type="button"
            onClick={() => setMethod('otp')}
            className={`min-h-[44px] rounded-lg px-2 py-2 text-xs sm:text-sm font-semibold cursor-pointer ${
              method === 'otp' ? 'bg-white text-[#101D35] shadow-xs' : 'text-[#475569]'
            }`}
          >
            {dict.oauthLink.methodOtp}
          </button>
        </div>
      )}

      <form onSubmit={handleConfirmLink} className="space-y-4">
        {method === 'password' && ctx.hasPassword ? (
          <div>
            <label className="block text-sm font-semibold mb-1.5">
              {dict.auth.password}
            </label>
            <Input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <ButtonLoader
              type="button"
              variant="outline"
              onClick={handleSendOtp}
              loading={sendingOtp}
              disabled={cooldownSeconds > 0}
              loadingText="Sending verification code..."
              className="w-full min-h-[44px]"
            >
              <Mail className="h-4 w-4" />
              {cooldownSeconds > 0
                ? `${dict.oauthLink.resendIn} ${cooldownSeconds}s`
                : dict.oauthLink.sendOtp}
            </ButtonLoader>

            {otpSent && (
              <div>
                <label className="block text-sm font-semibold mb-1.5">
                  {dict.auth.otpCode}
                </label>
                <Input
                  maxLength={6}
                  required
                  inputMode="numeric"
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                />
              </div>
            )}
          </div>
        )}

        <ButtonLoader
          type="submit"
          className="w-full min-h-[46px]"
          loading={submitting}
          loadingText="Verifying & Linking..."
          disabled={method === 'otp' && !otpSent}
        >
          <KeyRound className="h-4 w-4" />
          {dict.oauthLink.confirmButton}
        </ButtonLoader>
      </form>

      <div className="pt-2 border-t border-[#efeae0] text-center">
        <Link
          href={backHref}
          className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[#475569] hover:text-[#101D35] hover:underline"
        >
          {dict.oauthLink.backToLogin}
        </Link>
      </div>
    </Card>
  );
}
