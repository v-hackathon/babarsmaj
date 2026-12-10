'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  Home,
  RefreshCw,
  ServerCrash,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { LOCALE_LABELS, SUPPORTED_LOCALES } from '@babar/config';
import { useApp } from '@/components/providers';
import { useConnectivity } from '@/components/network/ConnectivityProvider';
import { BrandLogo } from '@/components/brand/BrandLogo';

export default function OfflinePage() {
  const { locale, setLocale, dict } = useApp();
  const {
    status,
    isChecking,
    lastConnectedAt,
    hasCachedHome,
    checkConnectivity,
  } = useConnectivity();

  const lastConnectedLabel = useMemo(() => {
    if (!lastConnectedAt) return dict.offline.notRecordedYet;
    try {
      return new Date(lastConnectedAt).toLocaleString();
    } catch {
      return dict.offline.notRecordedYet;
    }
  }, [lastConnectedAt, dict.offline.notRecordedYet]);

  const isRestored = status === 'restored' || status === 'online';
  const isServerDown = status === 'server_unavailable';
  const isReconnecting = status === 'reconnecting' || isChecking;

  return (
    <div className="min-h-[calc(100vh-180px)] bg-gradient-to-b from-[#F7F6F2] via-[#FAF9F5] to-white py-8 sm:py-12 px-4 flex items-center justify-center">
      <div className="w-full max-w-2xl">
        <div className="rounded-3xl bg-white border border-[#E6D4BC] shadow-xl overflow-hidden">
          {/* Heritage Maroon & Burgundy Top Header Band */}
          <div className="bg-[#111F38] px-5 sm:px-8 py-5 text-white border-b-4 border-[#D8AD49]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <BrandLogo variant="offline" priority />
                <div className="min-w-0">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#F3D999] truncate">
                    {dict.brand.trustLabel}
                  </div>
                  <div className="text-sm sm:text-base font-bold truncate">
                    {dict.offline.platformTitle}
                  </div>
                </div>
              </div>

              {/* Offline-capable Language Switcher */}
              <div
                className="flex items-center gap-1 rounded-xl bg-black/20 p-1 border border-white/15"
                role="group"
                aria-label="Language switcher"
              >
                {SUPPORTED_LOCALES.map((loc) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocale(loc)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      locale === loc
                        ? 'bg-[#D8AD49] text-[#111F38]'
                        : 'text-[#F7F6F2] hover:bg-white/10'
                    }`}
                  >
                    {LOCALE_LABELS[loc].native}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Main Offline Body */}
          <div className="p-6 sm:p-10 text-center space-y-6">
            {/* Animated Wi-Fi Disconnected / Restored Illustration */}
            <div className="relative mx-auto w-28 h-28 flex items-center justify-center">
              <div
                className={`absolute inset-0 rounded-full transition-all duration-500 ${
                  isRestored
                    ? 'bg-emerald-100 scale-105'
                    : isReconnecting
                      ? 'bg-[#F7F6F2] ring-4 ring-[#111F38]/20 animate-ping'
                      : 'bg-[#F7F6F2] ring-4 ring-[#111F38]/10 animate-pulse'
                }`}
              />
              <div
                className={`relative z-10 w-24 h-24 rounded-full border-2 flex items-center justify-center shadow-sm ${
                  isRestored
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-700'
                    : 'bg-[#F7F6F2] border-[#d6cfc0] text-[#111F38]'
                }`}
              >
                {isRestored ? (
                  <CheckCircle2 className="h-11 w-11 text-emerald-700" />
                ) : isServerDown ? (
                  <ServerCrash className="h-11 w-11 text-[#111F38]" />
                ) : isReconnecting ? (
                  <Wifi className="h-11 w-11 text-[#111F38] animate-pulse" />
                ) : (
                  <svg
                    viewBox="0 0 48 48"
                    className="h-12 w-12"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M7 18.5C16.4 9.5 31.6 9.5 41 18.5"
                      stroke="#111F38"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      opacity="0.35"
                    />
                    <path
                      d="M13.5 25C19.3 19.5 28.7 19.5 34.5 25"
                      stroke="#24765B"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      opacity="0.65"
                    />
                    <path
                      d="M19.8 31.3C22.1 29.1 25.9 29.1 28.2 31.3"
                      stroke="#111F38"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                    <circle cx="24" cy="36.5" r="2.6" fill="#111F38" />
                    <path
                      d="M10 10L38 38"
                      stroke="#9F1239"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </svg>
                )}
              </div>
            </div>

            {/* Connection Status Pill */}
            <div className="flex justify-center">
              <div
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold border ${
                  isRestored
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : isReconnecting
                      ? 'bg-[#F7F6F2] text-[#111F38] border-[#D8AD49]'
                      : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isRestored
                      ? 'bg-emerald-600'
                      : isReconnecting
                        ? 'bg-[#D6A84B] animate-ping'
                        : 'bg-[#111F38]'
                  }`}
                />
                <span>
                  {isRestored
                    ? dict.offline.statusRestored
                    : isReconnecting
                      ? dict.offline.statusReconnecting
                      : isServerDown
                        ? dict.offline.statusServerUnavailable
                        : dict.offline.statusOffline}
                </span>
              </div>
            </div>

            {/* Required Titles & Friendly Message */}
            <div className="space-y-2 max-w-lg mx-auto">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111F38] tracking-tight">
                {dict.offline.platformTitle}
              </h1>
              <p className="text-base sm:text-lg font-bold text-[#17243A]">
                &ldquo;{dict.offline.tagline}&rdquo;
              </p>
              <p className="text-sm sm:text-base text-[#4A2D34] leading-relaxed pt-1">
                {isServerDown ? dict.offline.serverUnavailableDesc : dict.offline.message}
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
              <button
                type="button"
                disabled={isChecking}
                onClick={() => checkConnectivity(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#111F38] hover:bg-[#1a2d4f] text-white font-bold text-sm shadow-sm active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${isChecking ? 'animate-spin' : ''}`} />
                {isChecking ? dict.offline.checkingButton : dict.offline.retryButton}
              </button>

              <Link
                href="/?cached=1"
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#F7F6F2] text-[#111F38] border border-[#cbd5e1] font-bold text-sm hover:bg-[#ede9de] transition-colors"
              >
                <Home className="h-4 w-4 text-[#111F38]" />
                {dict.offline.openCachedHome}
              </Link>
            </div>

            {/* Last Connected & Cached Status Grid */}
            <div className="grid sm:grid-cols-2 gap-3 text-left pt-2">
              <div className="rounded-2xl bg-[#F7F6F2] border border-[#e5dfd0] p-4 flex items-start gap-3">
                <Clock className="h-5 w-5 text-[#111F38] shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-[#111F38]">{dict.offline.lastConnected}</div>
                  <div className="text-[#5C3D44]">{lastConnectedLabel}</div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#F7F6F2] border border-[#e5dfd0] p-4 flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-[#24765B] shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-[#111F38]">
                    {hasCachedHome ? dict.offline.cachedHomeReady : dict.offline.statusOffline}
                  </div>
                  <div className="text-[#475569]">{dict.offline.privacyGuarantee}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
