'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { RefreshCw, Sparkles, X } from 'lucide-react';
import { useLoading } from '@/hooks/useLoading';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import {
  hasCompletedWelcomeThisSession,
  shouldAutoShowWelcomeForPath,
  WELCOME_STATE_EVENT,
} from '@/components/loading/welcome-session';
import {
  clearObsoleteRuntimeCachesSafe,
  isUserPerformingCriticalAction,
  resolveUpdateVersionKey,
  shouldDisplayUpdateBanner,
  UPDATE_BANNER_MESSAGE,
  UPDATE_BROADCAST_CHANNEL,
  UPDATE_CHECK_COOLDOWN_MS,
  UPDATE_CHECK_INTERVAL_MS,
} from './sw-update-helpers';

declare global {
  interface Window {
    __bcSwCheckForUpdates?: () => Promise<void>;
  }
}

export function SwUpdateProvider() {
  const pathname = usePathname() || '/';
  const { isAppMode } = useAppMode();
  const { activeApiCount, activePageCount, transfers } = useLoading();

  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [waitingRev, setWaitingRev] = useState<number>(0);
  const [initialBuildId, setInitialBuildId] = useState<string | null>(null);
  const [serverBuildId, setServerBuildId] = useState<string | null>(null);
  const [dismissedVersionKey, setDismissedVersionKey] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const [hasDirtyForm, setHasDirtyForm] = useState(false);
  const [hasSubmittingForm, setHasSubmittingForm] = useState(false);
  const [hasBlockingDialog, setHasBlockingDialog] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      shouldAutoShowWelcomeForPath(window.location.pathname) &&
      !hasCompletedWelcomeThisSession()
    );
  });

  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const initialBuildIdRef = useRef<string | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const userRequestedUpdateRef = useRef<boolean>(false);
  const reloadedRef = useRef<boolean>(false);
  const submitCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const performReloadOnce = useCallback(() => {
    if (reloadedRef.current || typeof window === 'undefined') return;
    reloadedRef.current = true;
    window.location.reload();
  }, []);

  // Reset form dirty/submit tracking on route transitions
  useEffect(() => {
    setHasDirtyForm(false);
    setHasSubmittingForm(false);
    if (submitCooldownTimerRef.current) {
      clearTimeout(submitCooldownTimerRef.current);
      submitCooldownTimerRef.current = null;
    }
  }, [pathname]);

  // Track active form input, form submissions, and modal dialogs so updates never interrupt work
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const refreshDialogPresence = () => {
      const hasModal = Boolean(
        document.querySelector('[role="dialog"][aria-modal="true"]'),
      );
      setHasBlockingDialog(hasModal);
    };

    const onWelcomeState = (ev: Event) => {
      const detail = (ev as CustomEvent<{ active?: boolean }>).detail;
      if (detail?.active) {
        setHasBlockingDialog(true);
      } else {
        setTimeout(refreshDialogPresence, 60);
      }
    };

    const onFormInput = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const form = target.closest('form');
      if (!form) return;
      if (
        target instanceof HTMLInputElement &&
        (target.type === 'search' || target.getAttribute('role') === 'searchbox')
      ) {
        return;
      }
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target.isContentEditable
      ) {
        setHasDirtyForm(true);
      }
    };

    const onFormSubmit = () => {
      setHasSubmittingForm(true);
      if (submitCooldownTimerRef.current) {
        clearTimeout(submitCooldownTimerRef.current);
      }
      submitCooldownTimerRef.current = setTimeout(() => {
        setHasSubmittingForm(false);
        setHasDirtyForm(false);
        submitCooldownTimerRef.current = null;
      }, 2000);
    };

    refreshDialogPresence();
    const observer = new MutationObserver(refreshDialogPresence);
    observer.observe(document.body, { childList: true, subtree: true });

    window.addEventListener(WELCOME_STATE_EVENT, onWelcomeState);
    document.addEventListener('input', onFormInput, true);
    document.addEventListener('change', onFormInput, true);
    document.addEventListener('submit', onFormSubmit, true);

    return () => {
      observer.disconnect();
      window.removeEventListener(WELCOME_STATE_EVENT, onWelcomeState);
      document.removeEventListener('input', onFormInput, true);
      document.removeEventListener('change', onFormInput, true);
      document.removeEventListener('submit', onFormSubmit, true);
      if (submitCooldownTimerRef.current) {
        clearTimeout(submitCooldownTimerRef.current);
      }
    };
  }, []);

  const checkServerBuildVersion = useCallback(async () => {
    if (typeof window === 'undefined' || !navigator.onLine) return;
    try {
      const res = await fetch('/api/version', {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { buildId?: string };
      const buildId = typeof data?.buildId === 'string' ? data.buildId.trim() : '';
      if (!buildId) return;

      if (!initialBuildIdRef.current) {
        initialBuildIdRef.current = buildId;
        setInitialBuildId(buildId);
      } else if (buildId !== initialBuildIdRef.current) {
        setServerBuildId(buildId);
        // Also ask browser to inspect sw.js in case a matching SW update exists
        regRef.current?.update().catch(() => undefined);
      }
    } catch {
      // Ignore transient offline / aborted version checks
    }
  }, []);

  const checkForUpdates = useCallback(
    async (force = false) => {
      if (typeof window === 'undefined') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const now = Date.now();
      if (!force && now - lastCheckAtRef.current < UPDATE_CHECK_COOLDOWN_MS) {
        return;
      }
      lastCheckAtRef.current = now;

      const reg =
        regRef.current ||
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration().catch(() => undefined)
          : undefined);
      if (reg && !regRef.current) {
        regRef.current = reg;
      }

      await Promise.all([
        reg?.update().catch(() => undefined),
        checkServerBuildVersion(),
      ]);
    },
    [checkServerBuildVersion],
  );

  // Register Service Worker cleanly and watch update lifecycle
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.__bcSwCheckForUpdates = () => checkForUpdates(true);

    let mounted = true;
    let currentReg: ServiceWorkerRegistration | null = null;
    let onUpdateFound: (() => void) | null = null;
    let bcChannel: BroadcastChannel | null = null;

    const attachWaitingState = (reg: ServiceWorkerRegistration) => {
      if (!mounted) return;
      if (reg.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(reg.waiting);
        setWaitingRev((r) => (r === 0 ? 1 : r));
      }
    };

    const onControllerChange = () => {
      // Reload only when user explicitly clicked "Update Now"; brief delay lets activate() finish cache cleanup
      if (userRequestedUpdateRef.current) {
        setTimeout(() => {
          performReloadOnce();
        }, 120);
      }
    };

    if ('BroadcastChannel' in window) {
      try {
        bcChannel = new BroadcastChannel(UPDATE_BROADCAST_CHANNEL);
        bcChannel.onmessage = (ev) => {
          if (ev?.data?.type === 'DISMISS_VERSION' && typeof ev.data.versionKey === 'string') {
            setDismissedVersionKey(ev.data.versionKey);
          }
        };
      } catch {
        bcChannel = null;
      }
    }

    // Initial server build capture
    checkServerBuildVersion();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          if (!mounted) return;
          currentReg = reg;
          regRef.current = reg;
          attachWaitingState(reg);

          onUpdateFound = () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (!mounted) return;
              if (
                installing.state === 'installed' &&
                navigator.serviceWorker.controller
              ) {
                setWaitingWorker(reg.waiting || installing);
                setWaitingRev((r) => r + 1);
              }
            });
          };

          reg.addEventListener('updatefound', onUpdateFound);
        })
        .catch(() => undefined);
    }

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    }, UPDATE_CHECK_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    };
    const onFocus = () => {
      void checkForUpdates(false);
    };
    const onOnline = () => {
      void checkForUpdates(true);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);

    return () => {
      mounted = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
      if (currentReg && onUpdateFound) {
        currentReg.removeEventListener('updatefound', onUpdateFound);
      }
      bcChannel?.close();
      delete window.__bcSwCheckForUpdates;
    };
  }, [checkForUpdates, checkServerBuildVersion, performReloadOnce]);

  const versionKey = resolveUpdateVersionKey({
    waitingScriptUrl: waitingWorker ? `${waitingWorker.scriptURL}#${waitingRev}` : null,
    initialBuildId,
    serverBuildId,
  });

  const hasActiveTransfer = transfers.some((t) => t.status === 'active');
  const isUserBusy = isUserPerformingCriticalAction({
    activeApiCount,
    activePageCount,
    hasActiveTransfer,
    hasSubmittingForm,
    hasDirtyForm,
    hasBlockingDialog,
  });

  const showBanner = shouldDisplayUpdateBanner({
    versionKey,
    dismissedVersionKey,
    isUpdating,
    isUserBusy,
  });

  const handleDismiss = useCallback(() => {
    if (!versionKey) return;
    setDismissedVersionKey(versionKey);
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        const ch = new BroadcastChannel(UPDATE_BROADCAST_CHANNEL);
        ch.postMessage({ type: 'DISMISS_VERSION', versionKey });
        ch.close();
      } catch {
        // Ignore broadcast errors
      }
    }
  }, [versionKey]);

  const handleUpdateNow = useCallback(async () => {
    if (isUpdating) return;
    setIsUpdating(true);
    userRequestedUpdateRef.current = true;

    try {
      const targetWaiting = waitingWorker || regRef.current?.waiting || null;

      if (targetWaiting) {
        // Clear old runtime caches (preserving new waiting SW's precached shell), then activate waiting SW.
        await Promise.race([
          clearObsoleteRuntimeCachesSafe(),
          new Promise((resolve) => setTimeout(resolve, 600)),
        ]);

        // Wait until the waiting worker finishes activating (cleans old caches & claims clients) before reload
        const activatedPromise = new Promise<void>((resolve) => {
          const onState = () => {
            if (targetWaiting.state === 'activated' || targetWaiting.state === 'redundant') {
              targetWaiting.removeEventListener('statechange', onState);
              resolve();
            }
          };
          targetWaiting.addEventListener('statechange', onState);
          setTimeout(() => {
            targetWaiting.removeEventListener('statechange', onState);
            resolve();
          }, 2500);
        });

        targetWaiting.postMessage({ type: 'SKIP_WAITING' });
        await activatedPromise;
        performReloadOnce();
        return;
      }

      // Deployment buildId changed without a new sw.js: purge runtime caches and re-warm shell cleanly
      await Promise.race([
        clearObsoleteRuntimeCachesSafe(),
        new Promise((resolve) => setTimeout(resolve, 800)),
      ]);
      if (regRef.current?.active) {
        await new Promise<void>((resolve) => {
          const channel = new MessageChannel();
          const timer = setTimeout(resolve, 1000);
          channel.port1.onmessage = () => {
            clearTimeout(timer);
            resolve();
          };
          try {
            regRef.current?.active?.postMessage(
              { type: 'CLEAR_PUBLIC_AND_STATIC_CACHES' },
              [channel.port2],
            );
          } catch {
            clearTimeout(timer);
            resolve();
          }
        });
      }
      await regRef.current?.update().catch(() => undefined);
      performReloadOnce();
    } catch {
      performReloadOnce();
    }
  }, [isUpdating, performReloadOnce, waitingWorker]);

  if (!showBanner) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="pwa-update-banner"
      className={`fixed left-4 right-4 sm:left-6 sm:right-auto sm:w-full sm:max-w-md z-[9998] ${
        isAppMode ? 'bottom-36 md:bottom-6' : 'bottom-24 md:bottom-6'
      }`}
    >
      <div className="rounded-2xl bg-[#101D38] text-white border-2 border-[#D6AD4B] shadow-[0_20px_50px_-12px_rgba(16,29,56,0.6)] p-4 flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D6AD4B]/15 border border-[#D6AD4B]/40 text-[#D6AD4B] mt-0.5">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold leading-snug text-white">
              {UPDATE_BANNER_MESSAGE}
            </p>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss update notification"
              data-testid="pwa-update-dismiss-button"
              className="h-7 w-7 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUpdateNow}
              disabled={isUpdating}
              data-testid="pwa-update-now-button"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D6AD4B] hover:bg-[#c59b3a] disabled:opacity-60 px-4 py-2 text-xs font-bold text-[#101D38] shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isUpdating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isUpdating ? 'Updating...' : 'Update Now'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
