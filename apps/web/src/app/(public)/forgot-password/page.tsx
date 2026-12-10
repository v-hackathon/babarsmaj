'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { PublicAuthConfig } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Button, Card, Input } from '@/components/ui/primitives';
import { BrandLogo } from '@/components/brand/BrandLogo';

export default function ForgotPasswordPage() {
  const { dict, toast } = useApp();
  const router = useRouter();
  const { data: authCfg } = useQuery({
    queryKey: ['auth-config'],
    queryFn: () => apiFetch<PublicAuthConfig>('/auth/config'),
  });

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const forgotEnabled = authCfg ? authCfg.forgotPasswordEnabled : true;

  async function requestResetOtp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ email, purpose: 'PASSWORD_RESET' }),
      });
      setSent(true);
      toast('Reset OTP sent if account exists.', 'info');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to request reset', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function submitReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/auth/password/reset', {
        method: 'POST',
        body: JSON.stringify({ email, code, newPassword }),
      });
      toast('Password updated. Please sign in.', 'success');
      router.push('/login');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Reset failed', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="p-6 sm:p-8">
        <div className="mb-4 flex justify-center sm:justify-start">
          <BrandLogo variant="portal" priority />
        </div>
        <h1 className="text-2xl font-bold text-[#101D35] mb-4">{dict.auth.resetTitle}</h1>
        {!forgotEnabled ? (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 space-y-2">
            <p className="font-bold">Password Recovery Disabled</p>
            <p>
              Self-service password reset is currently disabled. Please contact your city administrator or support team.
            </p>
            <Link href="/login" className="inline-block font-semibold underline">
              Back to Login
            </Link>
          </div>
        ) : !sent ? (
          <form onSubmit={requestResetOtp} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold mb-1">{dict.auth.email}</label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {dict.auth.sendOtp}
            </Button>
          </form>
        ) : (
          <form onSubmit={submitReset} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold mb-1">{dict.auth.otpCode}</label>
              <Input maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1">New Password</label>
              <Input type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              Reset Password
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
