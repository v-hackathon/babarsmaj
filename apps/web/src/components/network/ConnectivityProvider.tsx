'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  RefreshCw,
  ServerCrash,
  WifiOff,
  X,
} from 'lucide-react';
import { Dictionary } from '@/lib/i18n';
import { BRAND_LOGO_ALT, BRAND_LOGO_SRC } from '@/components/brand/BrandLogo';

export type ConnectivityState =
  | 'online'
  | 'slow'
  | 'reconnecting'
  | 'server_unavailable'
  | 'offline'
  | 'restored';

interface ConnectivityContextValue {
  status: ConnectivityState;
  isChecking: boolean;
  lastConnectedAt: number | null;
  hasCachedHome: boolean;
  apiReachable: boolean;
  checkConnectivity: (manual?: boolean) => Promise<boolean>;
}

const ConnectivityContext = createContext<ConnectivityContextValue | null>(null);

export function useConnectivity() {
  const ctx = useContext(ConnectivityContext);
  if (!ctx) {
    throw new Error('useConnectivity must be used within ConnectivityProvider');
  }
  return ctx;
}

const LAST_ONLINE_STORAGE_KEY = 'bc_last_online_at';

export function ConnectivityProvider({
  children,
  dict,
}: {
  children: React.ReactNode;
  dict: Dictionary;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();

  const [status, setStatus] = useState<ConnectivityState>('online');
  const [isChecking, setIsChecking] = useState(false);
  const [lastConnectedAt, setLastConnectedAt] = useState<number | null>(null);
  const [hasCachedHome, setHasCachedHome] = useState(false);
  const [apiReachable, setApiReachable] = useState(true);
  const [dismissedSlow, setDismissedSlow] = useState(false);

  const retryStepRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoreTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasDegradedRef = useRef(false);
  const prevUrlRef = useRef<string>('/');
  const statusRef = useRef<ConnectivityState>(status);
  statusRef.current = status;
  const hasMountedCheckRef = useRef(false);
  const slowSetAtRef = useRef<number>(0);

  // Remember last non-offline route so recovery can return cleanly
  useEffect(() => {
    if (pathname && pathname !== '/offline') {
      const qs = typeof window !== 'undefined' ? window.location.search : '';
      prevUrlRef.current = qs ? `${pathname}${qs}` : pathname;
    }
  }, [pathname]);

  // Load persisted last-online timestamp and check cached homepage status
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTs = window.localStorage.getItem(LAST_ONLINE_STORAGE_KEY);
    if (savedTs && !Number.isNaN(Number(savedTs))) {
      setLastConnectedAt(Number(savedTs));
    }
    if ('caches' in window) {
      window.caches
        .match('/')
        .then((hit) => setHasCachedHome(Boolean(hit)))
        .catch(() => undefined);
    }
  }, []);

  const recordSuccessfulConnection = useCallback(() => {
    const now = Date.now();
    setLastConnectedAt(now);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LAST_ONLINE_STORAGE_KEY, String(now));
      } catch {
        // Ignore quota errors
      }
    }
  }, []);

  const hasActiveUserInput = () => {
    if (typeof document === 'undefined') return false;
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  };

  const handleRecovered = useCallback(() => {
    recordSuccessfulConnection();
    retryStepRef.current = 0;
    setApiReachable(true);

    if (wasDegradedRef.current) {
      wasDegradedRef.current = false;
      setStatus('restored');
      setDismissedSlow(false);

      // Soft refresh React Query data without losing typed input
      queryClient.invalidateQueries().catch(() => undefined);

      // Refresh RSC softly only when user is not actively typing in a form field
      if (!hasActiveUserInput() && pathname !== '/offline') {
        try {
          router.refresh();
        } catch {
          // Ignore refresh failure
        }
      }

      if (pathname === '/offline') {
        const fromParam =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('from')
            : null;
        const target =
          fromParam && fromParam.startsWith('/') && !fromParam.startsWith('//')
            ? fromParam
            : prevUrlRef.current && prevUrlRef.current !== '/offline'
              ? prevUrlRef.current
              : '/';
        setTimeout(() => {
          router.replace(target);
        }, 900);
      }

      if (restoreTimerRef.current) clearTimeout(restoreTimerRef.current);
      restoreTimerRef.current = setTimeout(() => {
        setStatus((curr) => (curr === 'restored' ? 'online' : curr));
      }, 3600);
    } else {
      setStatus('online');
    }
  }, [pathname, queryClient, recordSuccessfulConnection, router]);

  const checkConnectivity = useCallback(
    async (manual = false): Promise<boolean> => {
      if (typeof window === 'undefined') return true;
      setIsChecking(true);
      if (manual && statusRef.current !== 'online') {
        setStatus('reconnecting');
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

      try {
        const res = await fetch('/api/health?deep=1', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });
        const elapsed =
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

        if (!res.ok) {
          wasDegradedRef.current = true;
          setApiReachable(false);
          setStatus(navigator.onLine === false ? 'offline' : 'server_unavailable');
          return false;
        }

        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          apiReachable?: boolean;
        };

        if (data.apiReachable === false) {
          wasDegradedRef.current = true;
          setApiReachable(false);
          setStatus('server_unavailable');
          return false;
        }

        if (elapsed > 3200 && statusRef.current === 'online') {
          slowSetAtRef.current = Date.now();
          setStatus('slow');
          setDismissedSlow(false);
          return true;
        }

        handleRecovered();
        return true;
      } catch {
        wasDegradedRef.current = true;
        setApiReachable(false);
        const isBrowserOffline =
          typeof navigator !== 'undefined' && navigator.onLine === false;
        setStatus(isBrowserOffline ? 'offline' : 'server_unavailable');
        return false;
      } finally {
        clearTimeout(timer);
        setIsChecking(false);
      }
    },
    [handleRecovered],
  );

  // Initial verification + browser online/offline listeners + connection quality + asset fallbacks
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (!hasMountedCheckRef.current) {
      hasMountedCheckRef.current = true;
      if (navigator.onLine === false) {
        wasDegradedRef.current = true;
        setStatus('offline');
      } else {
        // Quietly verify real connectivity & cache warm state once on mount
        checkConnectivity(false);
      }
    }

    const onOffline = () => {
      wasDegradedRef.current = true;
      setApiReachable(false);
      setStatus('offline');
    };

    const onOnline = () => {
      wasDegradedRef.current = true;
      setStatus('reconnecting');
      checkConnectivity(true);
    };

    const onNetworkSignal = (ev: Event) => {
      const detail = (ev as CustomEvent<{ kind?: string }>).detail;
      if (!detail?.kind) return;

      if (detail.kind === 'OFFLINE') {
        wasDegradedRef.current = true;
        setApiReachable(false);
        setStatus('offline');
      } else if (detail.kind === 'SERVER_UNAVAILABLE') {
        // Double check with same-origin health endpoint to separate OFFLINE vs SERVER_UNAVAILABLE
        wasDegradedRef.current = true;
        checkConnectivity(false);
      } else if (detail.kind === 'TIMEOUT' || detail.kind === 'SLOW') {
        setStatus((curr) => {
          if (curr === 'offline' || curr === 'server_unavailable') return curr;
          slowSetAtRef.current = Date.now();
          setDismissedSlow(false);
          return 'slow';
        });
      } else if (detail.kind === 'OK') {
        if (wasDegradedRef.current) {
          handleRecovered();
        } else {
          recordSuccessfulConnection();
          setStatus((curr) =>
            curr === 'slow' && Date.now() - slowSetAtRef.current > 4000 ? 'online' : curr,
          );
        }
      }
    };

    // Global asset error handler for failed external/public images, stylesheets, and script chunks
    const onAssetError = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (target.tagName === 'IMG') {
        const img = target as HTMLImageElement;
        if (img.dataset.bcFallbackApplied) return;
        // Skip components that explicitly manage their own fallback
        if (img.dataset.noGlobalFallback === 'true') return;
        img.dataset.bcFallbackApplied = '1';
        img.alt = img.alt || BRAND_LOGO_ALT;
        img.src = BRAND_LOGO_SRC;
        return;
      }
      if (target.tagName === 'SCRIPT' || target.tagName === 'LINK') {
        wasDegradedRef.current = true;
        checkConnectivity(false);
      }
    };

    const onUnhandledRejection = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason as { name?: string; message?: string } | undefined;
      const msg = String(reason?.message || '');
      if (
        reason?.name === 'ChunkLoadError' ||
        msg.includes('Loading chunk') ||
        msg.includes('Failed to fetch dynamically imported module')
      ) {
        wasDegradedRef.current = true;
        checkConnectivity(false);
      }
    };

    const conn = (
      navigator as Navigator & {
        connection?: {
          effectiveType?: string;
          addEventListener?: (t: string, fn: () => void) => void;
          removeEventListener?: (t: string, fn: () => void) => void;
        };
      }
    ).connection;

    const onConnectionChange = () => {
      if (navigator.onLine === false) {
        onOffline();
      } else if (conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') {
        setStatus((curr) => (curr === 'online' ? 'slow' : curr));
      } else if (wasDegradedRef.current) {
        checkConnectivity(true);
      }
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('bc:network-signal', onNetworkSignal as EventListener);
    window.addEventListener('error', onAssetError, true);
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    conn?.addEventListener?.('change', onConnectionChange);

    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('bc:network-signal', onNetworkSignal as EventListener);
      window.removeEventListener('error', onAssetError, true);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      conn?.removeEventListener?.('change', onConnectionChange);
    };
  }, [checkConnectivity, handleRecovered, recordSuccessfulConnection]);

  // Controlled backoff auto-retry loop while offline / server unavailable / reconnecting
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    const degraded =
      status === 'offline' || status === 'server_unavailable' || status === 'reconnecting';
    if (!degraded) return;

    const scheduleNext = () => {
      const delays = [3000, 5000, 8000, 12000, 18000];
      const delay = delays[Math.min(retryStepRef.current, delays.length - 1)];
      retryTimerRef.current = setTimeout(async () => {
        if (document.visibilityState === 'visible') {
          retryStepRef.current += 1;
          await checkConnectivity(false);
        }
      }, delay);
    };

    scheduleNext();

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkConnectivity(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [status, checkConnectivity]);

  const value = useMemo<ConnectivityContextValue>(
    () => ({
      status,
      isChecking,
      lastConnectedAt,
      hasCachedHome,
      apiReachable,
      checkConnectivity,
    }),
    [status, isChecking, lastConnectedAt, hasCachedHome, apiReachable, checkConnectivity],
  );

  const showFloatingBar =
    pathname !== '/offline' &&
    status !== 'online' &&
    !(status === 'slow' && dismissedSlow);

  return (
    <ConnectivityContext.Provider value={value}>
      {children}

      {showFloatingBar && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 md:bottom-4 left-3 right-3 md:left-auto md:right-4 md:max-w-md z-50"
        >
          <div
            className={`rounded-2xl border shadow-lg px-4 py-3 flex items-start gap-3 transition-all ${
              status === 'restored'
                ? 'bg-[#ECFDF5] border-[#86EFAC] text-[#14532D]'
                : status === 'slow'
                  ? 'bg-[#F7F6F2] border-[#D8AD49] text-[#111F38]'
                  : 'bg-[#111F38] border-[#D8AD49] text-white'
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {status === 'restored' ? (
                <CheckCircle2 className="h-5 w-5 text-[#15803D]" />
              ) : status === 'reconnecting' || isChecking ? (
                <RefreshCw className="h-5 w-5 animate-spin text-[#D6A84B]" />
              ) : status === 'server_unavailable' ? (
                <ServerCrash className="h-5 w-5 text-[#D6A84B]" />
              ) : status === 'slow' ? (
                <Gauge className="h-5 w-5 text-[#111F38]" />
              ) : (
                <WifiOff className="h-5 w-5 text-[#D6A84B]" />
              )}
            </div>

            <div className="flex-1 min-w-0 text-xs leading-relaxed">
              <div className="font-bold">
                {status === 'restored'
                  ? dict.offline.statusRestored
                  : status === 'reconnecting'
                    ? dict.offline.statusReconnecting
                    : status === 'server_unavailable'
                      ? dict.offline.statusServerUnavailable
                      : status === 'slow'
                        ? dict.offline.statusSlow
                        : dict.offline.statusOffline}
              </div>
              <p className="opacity-90 mt-0.5">
                {status === 'restored'
                  ? dict.offline.restoredBanner
                  : status === 'server_unavailable'
                    ? dict.offline.serverBanner
                    : status === 'slow'
                      ? dict.offline.slowBanner
                      : dict.offline.offlineBanner}
              </p>

              {(status === 'offline' || status === 'server_unavailable') && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={() => checkConnectivity(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D8AD49] text-[#111F38] px-2.5 py-1 text-[11px] font-bold hover:bg-[#e1b968] cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3 w-3 ${isChecking ? 'animate-spin' : ''}`} />
                    {dict.offline.retryButton}
                  </button>
                  {status === 'offline' && hasCachedHome && pathname !== '/' && (
                    <Link
                      href="/?cached=1"
                      className="inline-flex items-center gap-1 rounded-lg bg-white/15 text-white px-2.5 py-1 text-[11px] font-semibold hover:bg-white/25"
                    >
                      {dict.offline.openCachedHome}
                    </Link>
                  )}
                  <Link
                    href={`/offline?from=${encodeURIComponent(prevUrlRef.current || '/')}`}
                    className="inline-flex items-center gap-1 text-[11px] underline text-[#F7F6F2]"
                  >
                    <AlertTriangle className="h-3 w-3" /> Details
                  </Link>
                </div>
              )}
            </div>

            {status === 'slow' && (
              <button
                type="button"
                aria-label="Dismiss notice"
                onClick={() => setDismissedSlow(true)}
                className="p-1 rounded hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </ConnectivityContext.Provider>
  );
}
