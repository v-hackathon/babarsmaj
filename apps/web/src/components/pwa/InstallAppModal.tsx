'use client';

import React, { useEffect } from 'react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  Share,
  ShieldCheck,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { useAppMode } from './AppModeProvider';

export function InstallAppModal() {
  const {
    isAppMode,
    isInstalledApp,
    canNativeInstall,
    platform,
    isSecureContextForInstall,
    popupOpen,
    installGuideOnly,
    promptNativeInstall,
    dismissPopup,
  } = useAppMode();

  useEffect(() => {
    if (!popupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissPopup();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [popupOpen, dismissPopup]);

  if (isAppMode || isInstalledApp || !popupOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-[#101E38]/65 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bc-install-modal-title"
      onClick={dismissPopup}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white border-t-4 sm:border-2 border-[#D6AD4B] shadow-2xl overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Brand Header */}
        <div className="bg-[#101E38] text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-[#D6AD4B]/40">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo variant="compact" priority />
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#D6AD4B]">
                Babar Community
              </div>
              <h2
                id="bc-install-modal-title"
                className="text-base sm:text-lg font-bold text-white leading-snug"
              >
                Get the Babar Community App
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissPopup}
            aria-label="Close install prompt"
            className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-sm text-[#17243A] leading-relaxed">
            Stay connected with community members, events, jobs, education, welfare and important
            announcements from your mobile.
          </p>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#F7F6F1] border border-[#e5dfd0] px-2 py-2.5">
              <Smartphone className="h-4 w-4 text-[#101E38] mx-auto mb-1" />
              <div className="text-[11px] font-semibold text-[#101E38]">App Navigation</div>
            </div>
            <div className="rounded-xl bg-[#F7F6F1] border border-[#e5dfd0] px-2 py-2.5">
              <WifiOff className="h-4 w-4 text-[#23785B] mx-auto mb-1" />
              <div className="text-[11px] font-semibold text-[#101E38]">Offline Ready</div>
            </div>
            <div className="rounded-xl bg-[#F7F6F1] border border-[#e5dfd0] px-2 py-2.5">
              <ShieldCheck className="h-4 w-4 text-[#9A6B12] mx-auto mb-1" />
              <div className="text-[11px] font-semibold text-[#101E38]">Secure Access</div>
            </div>
          </div>

          {/* Native install available -> show Install App button cleanly */}
          {canNativeInstall && !installGuideOnly ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={promptNativeInstall}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#D6AD4B] hover:bg-[#c59b38] text-[#101E38] font-bold text-sm px-4 py-3 shadow-sm cursor-pointer transition-colors"
              >
                <Download className="h-4 w-4 shrink-0" />
                Install App
              </button>
              <button
                type="button"
                onClick={dismissPopup}
                className="inline-flex items-center justify-center rounded-xl border border-[#d6cfc0] bg-[#F7F6F1] hover:bg-[#ebe5d8] text-[#17243A] font-semibold text-sm px-4 py-3 cursor-pointer transition-colors"
              >
                Maybe Later
              </button>
            </div>
          ) : (
            /* Native prompt unavailable -> show clear Home Screen installation instructions without a dead Install App button */
            <div className="space-y-3">
              <div className="rounded-xl bg-[#F7F6F1] border border-[#e5dfd0] p-3.5 space-y-2 text-xs text-[#17243A]">
                <div className="font-bold text-[#101E38] flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#23785B] shrink-0" />
                  <span>Add Babar Community to Your Home Screen</span>
                </div>

                {platform === 'ios' ? (
                  <ol className="list-decimal list-inside space-y-1 text-[#475569]">
                    <li>
                      Tap the{' '}
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#101E38]">
                        <Share className="h-3.5 w-3.5" /> Share
                      </span>{' '}
                      button in Safari.
                    </li>
                    <li>
                      Scroll down and select{' '}
                      <strong className="text-[#101E38]">Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong className="text-[#101E38]">Add</strong> to launch in app mode.
                    </li>
                  </ol>
                ) : platform === 'android' ? (
                  <ol className="list-decimal list-inside space-y-1 text-[#475569]">
                    <li>
                      Tap the{' '}
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[#101E38]">
                        <MoreVertical className="h-3.5 w-3.5" /> Menu
                      </span>{' '}
                      icon in Android Chrome.
                    </li>
                    <li>
                      Tap <strong className="text-[#101E38]">Install app</strong> or{' '}
                      <strong className="text-[#101E38]">Add to Home screen</strong>.
                    </li>
                    <li>Confirm installation to open Babar Community from your home screen.</li>
                  </ol>
                ) : (
                  <ol className="list-decimal list-inside space-y-1 text-[#475569]">
                    <li>
                      Click the <strong className="text-[#101E38]">Install Babar Community</strong>{' '}
                      icon in your Chrome or Edge address bar.
                    </li>
                    <li>
                      Or open browser menu →{' '}
                      <strong className="text-[#101E38]">Save and Share / Install Page as App</strong>.
                    </li>
                  </ol>
                )}

                {!isSecureContextForInstall && (
                  <p className="text-[11px] font-medium text-[#9A6B12] pt-1">
                    Note: Android Chrome disables app installation over plain HTTP LAN addresses
                    (such as <code>http://...</code>). Use an HTTPS origin or local HTTPS tunnel to
                    enable native PWA installation.
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={dismissPopup}
                  className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl border border-[#d6cfc0] bg-[#101E38] hover:bg-[#172744] text-white font-semibold text-sm px-5 py-2.5 cursor-pointer transition-colors"
                >
                  Maybe Later
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
