'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  LayoutDashboard,
  Lock,
  LogIn,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { ErrorActionKey, ErrorDescriptor } from '@/lib/error-catalog';

export function AdminErrorView({
  descriptor,
  customMessage,
  referenceId,
  onRetry,
  standalone = false,
}: {
  descriptor: ErrorDescriptor;
  customMessage?: string;
  referenceId?: string;
  onRetry?: () => void;
  standalone?: boolean;
}) {
  const router = useRouter();
  const year = new Date().getFullYear();

  function renderAction(action: ErrorActionKey, idx: number) {
    const cls =
      idx === 0
        ? 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#D6AA48] hover:bg-[#c59a3a] px-4 py-2.5 text-xs sm:text-sm font-bold text-[#101D35] cursor-pointer'
        : 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#101D35] hover:bg-[#1a2c4f] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white cursor-pointer';

    switch (action) {
      case 'admin-overview':
        return (
          <Link key={action} href="/admin" className={cls}>
            <LayoutDashboard className="h-4 w-4" />
            Return to Admin Overview
          </Link>
        );
      case 'admin-directory':
        return (
          <Link key={action} href="/admin/website-administration" className={cls}>
            <Users className="h-4 w-4" />
            Website Administrators
          </Link>
        );
      case 'login-again':
        return (
          <Link key={action} href="/login" className={cls}>
            <LogIn className="h-4 w-4" />
            Login Again
          </Link>
        );
      case 'return-dashboard':
        return (
          <Link key={action} href="/dashboard" className={cls}>
            <LayoutDashboard className="h-4 w-4" />
            Member Dashboard
          </Link>
        );
      case 'go-back':
        return (
          <button
            key={action}
            type="button"
            onClick={() => router.back()}
            className={cls}
          >
            <ArrowLeft className="h-4 w-4" />
            Go Back
          </button>
        );
      case 'try-again':
        return (
          <button
            key={action}
            type="button"
            onClick={() => (onRetry ? onRetry() : window.location.reload())}
            className={cls}
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </button>
        );
      case 'contact-support':
        return (
          <Link key={action} href="/contact" className={cls}>
            <PhoneCall className="h-4 w-4" />
            Contact Main Administrator
          </Link>
        );
      default:
        return (
          <Link key={action} href="/" className={cls}>
            Go to Homepage
          </Link>
        );
    }
  }

  return (
    <div
      className={
        standalone
          ? 'min-h-screen flex flex-col bg-[#F7F6F2]'
          : 'py-8 px-2 sm:px-4 flex items-center justify-center'
      }
    >
      <div className={standalone ? 'flex-1 flex items-center justify-center p-4' : 'w-full max-w-2xl'}>
        <div className="w-full max-w-2xl rounded-2xl bg-white border border-[#e5dfd0] shadow-lg overflow-hidden">
          <div className="bg-[#101D35] px-5 py-4 border-b-4 border-[#D6AA48] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BrandLogo variant="compact" priority />
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#D6AA48]">
                  Babar Community
                </div>
                <div className="text-xs font-semibold text-white">
                  Community Administration Portal
                </div>
              </div>
            </div>
            <span className="rounded-full bg-[#172744] border border-[#D6AA48]/50 px-3 py-1 text-xs font-bold text-[#D6AA48]">
              {descriptor.badge}
            </span>
          </div>

          <div className="p-6 sm:p-8 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center text-[#991B1B]">
              {descriptor.tone === 'navy' ? (
                <Lock className="h-7 w-7 text-[#101D35]" />
              ) : (
                <ShieldAlert className="h-7 w-7" />
              )}
            </div>

            {descriptor.codeLabel && (
              <div className="text-3xl font-black text-[#101D35]">{descriptor.codeLabel}</div>
            )}

            <h1 className="text-xl sm:text-2xl font-bold text-[#101D35]">{descriptor.title}</h1>
            <p className="text-sm text-[#475569] leading-relaxed max-w-lg mx-auto">
              {customMessage || descriptor.description}
            </p>

            {descriptor.instructions.length > 0 && (
              <div className="rounded-xl border border-[#e7e1d3] bg-[#FDFCF9] p-4 text-left max-w-lg mx-auto text-xs text-[#334155] space-y-1">
                <div className="font-bold uppercase tracking-wider text-[#101D35] mb-1">
                  Administration Guidance
                </div>
                <ul className="list-disc pl-5 space-y-1">
                  {descriptor.instructions.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            )}

            {referenceId && (
              <div className="inline-flex items-center gap-2 rounded-lg bg-[#F7F6F2] border border-[#d6cfc0] px-3 py-1.5 text-xs text-[#475569]">
                <span>Incident Reference ID:</span>
                <code className="font-mono font-bold text-[#101D35]">{referenceId}</code>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              {descriptor.actions.map((a, idx) => renderAction(a, idx))}
            </div>
          </div>
        </div>
      </div>

      {standalone && (
        <footer className="mt-auto border-t-2 border-[#D6AA48]/60 bg-[#101D35] text-white px-5 py-3.5">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-200">
              © {year} <strong className="text-[#D6AA48]">Babar Community</strong> | Developed by{' '}
              <strong className="text-[#D6AA48]">Therynox</strong>
            </span>
          </div>
        </footer>
      )}
    </div>
  );
}
