'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Clock,
  FileWarning,
  FileX,
  Gauge,
  GitCompare,
  HelpCircle,
  Home,
  Inbox,
  LayoutDashboard,
  Lock,
  LogIn,
  MailCheck,
  MapPinOff,
  PhoneCall,
  RefreshCw,
  SearchX,
  ServerCrash,
  ShieldAlert,
  Trash2,
  UserX,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import {
  ErrorActionKey,
  ErrorDescriptor,
  ErrorIconKind,
} from '@/lib/error-catalog';

const ICON_MAP: Record<ErrorIconKind, React.ComponentType<{ className?: string }>> = {
  'shield-alert': ShieldAlert,
  lock: Lock,
  'search-x': SearchX,
  ban: Ban,
  clock: Clock,
  'git-compare': GitCompare,
  trash: Trash2,
  'file-warning': FileWarning,
  'file-x': FileX,
  'alert-triangle': AlertTriangle,
  gauge: Gauge,
  'server-crash': ServerCrash,
  wrench: Wrench,
  'wifi-off': WifiOff,
  'mail-check': MailCheck,
  inbox: Inbox,
  'user-x': UserX,
  'map-pin-off': MapPinOff,
};

export interface BrandedErrorViewProps {
  descriptor: ErrorDescriptor;
  customMessage?: string;
  referenceId?: string;
  expectedCompletionAt?: string | null;
  onRetry?: () => void;
  embedded?: boolean;
}

export function BrandedErrorView({
  descriptor,
  customMessage,
  referenceId,
  expectedCompletionAt,
  onRetry,
  embedded = false,
}: BrandedErrorViewProps) {
  const router = useRouter();
  const Icon = ICON_MAP[descriptor.icon] || AlertTriangle;
  const currentYear = new Date().getFullYear();

  const iconBgClass =
    descriptor.tone === 'red'
      ? 'bg-red-50 text-[#991B1B] border-red-200'
      : descriptor.tone === 'amber'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : descriptor.tone === 'gold'
          ? 'bg-[#FDF6E2] text-[#111D35] border-[#D6AA48]'
          : 'bg-[#EEF2F7] text-[#111D35] border-[#cbd5e1]';

  function renderAction(action: ErrorActionKey, idx: number) {
    const primary = idx === 0;
    const primaryCls =
      'inline-flex items-center justify-center gap-2 rounded-xl bg-[#D6AA48] hover:bg-[#c59a3a] px-5 py-2.5 text-sm font-bold text-[#111D35] shadow-xs transition-colors cursor-pointer';
    const secondaryCls =
      'inline-flex items-center justify-center gap-2 rounded-xl bg-[#111D35] hover:bg-[#1a2c4f] px-5 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer';
    const outlineCls =
      'inline-flex items-center justify-center gap-2 rounded-xl border border-[#111D35]/20 bg-[#F7F6F2] hover:bg-[#ebe7dc] px-4 py-2.5 text-sm font-semibold text-[#111D35] transition-colors cursor-pointer';

    const cls = primary ? primaryCls : idx === 1 ? secondaryCls : outlineCls;

    switch (action) {
      case 'homepage':
        return (
          <Link key={action} href="/" className={cls}>
            <Home className="h-4 w-4 shrink-0" />
            <span>Go to Homepage</span>
          </Link>
        );
      case 'go-back':
        return (
          <button
            key={action}
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined' && window.history.length > 1) {
                router.back();
              } else {
                router.push('/');
              }
            }}
            className={cls}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Go Back</span>
          </button>
        );
      case 'login-again':
        return (
          <Link key={action} href="/login" className={cls}>
            <LogIn className="h-4 w-4 shrink-0" />
            <span>Login Again</span>
          </Link>
        );
      case 'contact-support':
        return (
          <Link key={action} href="/contact" className={cls}>
            <PhoneCall className="h-4 w-4 shrink-0" />
            <span>Contact Support</span>
          </Link>
        );
      case 'try-again':
        return (
          <button
            key={action}
            type="button"
            onClick={() => {
              if (onRetry) {
                onRetry();
              } else if (typeof window !== 'undefined') {
                window.location.reload();
              }
            }}
            className={cls}
          >
            <RefreshCw className="h-4 w-4 shrink-0" />
            <span>Try Again</span>
          </button>
        );
      case 'refresh-page':
        return (
          <button
            key={action}
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') window.location.reload();
            }}
            className={cls}
          >
            <RefreshCw className="h-4 w-4 shrink-0" />
            <span>Refresh Page</span>
          </button>
        );
      case 'visit-help-center':
        return (
          <Link key={action} href="/faq" className={cls}>
            <HelpCircle className="h-4 w-4 shrink-0" />
            <span>Visit Help Center</span>
          </Link>
        );
      case 'return-dashboard':
        return (
          <Link key={action} href="/dashboard" className={cls}>
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>Return to Dashboard</span>
          </Link>
        );
      case 'verify-email':
        return (
          <Link key={action} href="/register" className={cls}>
            <MailCheck className="h-4 w-4 shrink-0" />
            <span>Verify Email</span>
          </Link>
        );
      case 'members-directory':
        return (
          <Link key={action} href="/members-directory" className={cls}>
            <Home className="h-4 w-4 shrink-0" />
            <span>Members Directory</span>
          </Link>
        );
      case 'admin-overview':
        return (
          <Link key={action} href="/admin" className={cls}>
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>Return to Admin Overview</span>
          </Link>
        );
      case 'admin-directory':
        return (
          <Link key={action} href="/admin/website-administration" className={cls}>
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>Website Administrators</span>
          </Link>
        );
    }
  }

  return (
    <div
      className={
        embedded
          ? 'py-8 px-3 sm:px-6 flex items-center justify-center'
          : 'min-h-screen flex flex-col bg-[#F7F6F2]'
      }
    >
      <div
        className={
          embedded
            ? 'w-full max-w-2xl mx-auto'
            : 'flex-1 flex items-center justify-center px-4 py-10 sm:py-14'
        }
      >
        <div className="w-full max-w-2xl rounded-3xl bg-white border border-[#e5dfd0] shadow-xl overflow-hidden">
          {/* Branded Top Band */}
          <div className="bg-[#101D35] px-5 sm:px-7 py-4 border-b-4 border-[#D6AA48] flex flex-wrap items-center justify-between gap-3">
            <Link href="/" className="inline-flex items-center gap-3 min-w-0">
              <BrandLogo variant="offline" priority />
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#D6AA48]">
                  Babar Community
                </div>
                <div className="text-xs text-slate-200 truncate">
                  Official Digital Platform
                </div>
              </div>
            </Link>
            <span className="inline-flex items-center rounded-full bg-[#172744] border border-[#D6AA48]/50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#D6AA48]">
              {descriptor.badge}
            </span>
          </div>

          {/* Centered Error Content */}
          <div className="p-6 sm:p-10 text-center space-y-5">
            <div className="flex flex-col items-center gap-3">
              <div
                className={`h-16 w-16 sm:h-20 sm:w-20 rounded-2xl border-2 flex items-center justify-center shadow-xs ${iconBgClass}`}
              >
                <Icon className="h-8 w-8 sm:h-10 sm:w-10" />
              </div>
              {descriptor.codeLabel && (
                <div className="text-4xl sm:text-5xl font-black tracking-tight text-[#101D35]">
                  {descriptor.codeLabel}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#101D35]">
                {descriptor.title}
              </h1>
              <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-xl mx-auto">
                {customMessage || descriptor.description}
              </p>
            </div>

            {/* Maintenance ETA notice if provided */}
            {expectedCompletionAt && (
              <div className="rounded-2xl border border-[#D6AA48]/60 bg-[#FDF9EE] px-4 py-3 text-xs sm:text-sm text-[#101D35] max-w-lg mx-auto">
                <span className="font-bold">Expected Completion Time: </span>
                <span>{expectedCompletionAt}</span>
              </div>
            )}

            {/* Recovery Instructions Box */}
            {descriptor.instructions.length > 0 && (
              <div className="rounded-2xl border border-[#e7e1d3] bg-[#FDFCF9] p-4 sm:p-5 text-left max-w-lg mx-auto space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#101D35]">
                  Recommended Steps
                </div>
                <ul className="space-y-1.5 text-xs sm:text-sm text-[#334155] list-disc pl-5">
                  {descriptor.instructions.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Friendly Reference ID for Support */}
            {referenceId && (
              <div className="inline-flex items-center gap-2 rounded-lg bg-[#F7F6F2] border border-[#d6cfc0] px-3 py-1.5 text-xs text-[#475569]">
                <span>Support Reference ID:</span>
                <code className="font-mono font-bold text-[#101D35]">{referenceId}</code>
              </div>
            )}

            {/* Relevant Recovery Navigation */}
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              {descriptor.actions.map((act, idx) => renderAction(act, idx))}
            </div>
          </div>
        </div>
      </div>

      {!embedded && (
        <footer className="mt-auto border-t-2 border-[#D6AA48]/60 bg-[#101D35] text-white px-4 sm:px-6 py-4">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-slate-200 font-medium">
              © {currentYear}{' '}
              <span className="font-bold text-[#D6AA48]">Babar Community</span>
              <span className="mx-2 text-slate-400">|</span>
              <span className="text-slate-300">Developed by</span>{' '}
              <span className="font-bold tracking-wide text-[#D6AA48]">Therynox</span>
            </span>
            <Link href="/contact" className="text-slate-300 hover:text-[#D6AA48]">
              Support &amp; Help Desk →
            </Link>
          </div>
        </footer>
      )}
    </div>
  );
}
