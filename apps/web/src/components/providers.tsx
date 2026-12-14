'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const LazyAiAssistantWidget = dynamic(
  () => import('@/components/ai/AiAssistantWidget').then((m) => m.AiAssistantWidget),
  { ssr: false },
);
import { AuthUserSummary } from '@babar/shared-types';
import { DEFAULT_LOCALE, SupportedLocale } from '@babar/config';
import { Dictionary, getDictionary, normalizeLocale, translateKey } from '@/lib/i18n';
import { apiFetch, fetchCurrentUser } from '@/lib/api';
import { ConnectivityProvider } from '@/components/network/ConnectivityProvider';
import { LoadingProvider } from '@/components/loading';
import { AppModeProvider, useAppMode } from '@/components/pwa/AppModeProvider';
import { InstallAppModal } from '@/components/pwa/InstallAppModal';
import {
  hasCompletedWelcomeThisSession,
  shouldAutoShowWelcomeForPath,
  WELCOME_STATE_EVENT,
} from '@/components/loading/welcome-session';

interface AppContextValue {
  locale: SupportedLocale;
  dict: Dictionary;
  t: (path: string) => string;
  setLocale: (loc: SupportedLocale) => Promise<void>;
  user: AuthUserSummary | null;
  authLoading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  toast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProviders');
  return ctx;
}

export function AppProviders({
  children,
  initialLocale = DEFAULT_LOCALE,
}: {
  children: React.ReactNode;
  initialLocale?: SupportedLocale;
}) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );
  const [locale, setLocaleState] = useState<SupportedLocale>(initialLocale);
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [toasts, setToasts] = useState<Array<{ id: number; msg: string; tone: string }>>([]);

  const toast = useCallback((msg: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, msg, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const refreshUser = useCallback(async () => {
    setAuthLoading(true);
    const me = await fetchCurrentUser();
    setUser(me);
    if (me?.preferredLanguage) {
      const userLoc = normalizeLocale(me.preferredLanguage);
      setLocaleState(userLoc);
      if (typeof document !== 'undefined') {
        document.cookie = `bc_locale=${userLoc}; path=/; max-age=31536000; SameSite=Lax`;
      }
    }
    setAuthLoading(false);
  }, []);

  useEffect(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem('bc_locale') : null;
    if (saved) setLocaleState(normalizeLocale(saved));
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .catch(() => undefined);
    }
    refreshUser();
  }, [refreshUser]);

  const setLocale = useCallback(
    async (next: SupportedLocale) => {
      setLocaleState(next);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('bc_locale', next);
        document.cookie = `bc_locale=${next}; path=/; max-age=31536000; SameSite=Lax`;
      }
      if (user) {
        try {
          await apiFetch('/auth/language', {
            method: 'PATCH',
            body: JSON.stringify({ preferredLanguage: next }),
          });
        } catch {
          // Local preference remains updated even if offline
        }
      }
    },
    [user],
  );

  const logout = useCallback(async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const dict = getDictionary(locale);
  const t = useCallback((path: string) => translateKey(dict, path), [dict]);

  const fontClass = locale === 'gu' ? 'font-gu' : locale === 'hi' ? 'font-hi' : '';

  return (
    <QueryClientProvider client={queryClient}>
      <AppContext.Provider
        value={{ locale, dict, t, setLocale, user, authLoading, refreshUser, logout, toast }}
      >
        <AppModeProvider onInstallSuccessToast={(msg) => toast(msg, 'success')}>
          <div className={fontClass}>
            <GlobalAuthAndMaintenanceListener user={user} toast={toast} />
            <LoadingProvider>
              <ConnectivityProvider dict={dict}>{children}</ConnectivityProvider>
            </LoadingProvider>
            <AiAssistantGate />
            <InstallAppModal />
            <div
              aria-live="polite"
              className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm"
            >
              {toasts.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-lg px-4 py-3 text-sm font-medium shadow-lg border ${
                    item.tone === 'error'
                      ? 'bg-red-50 text-red-900 border-red-300'
                      : item.tone === 'success'
                        ? 'bg-[#28745B] text-white border-[#28745B]'
                        : 'bg-[#101D35] text-white border-[#D6A84B]'
                  }`}
                >
                  {item.msg}
                </div>
              ))}
            </div>
          </div>
        </AppModeProvider>
      </AppContext.Provider>
    </QueryClientProvider>
  );
}

function AiAssistantGate() {
  const pathname = usePathname() || '/';
  const { isAppMode, popupOpen } = useAppMode();
  const [activated, setActivated] = useState(false);
  const [welcomeBlocking, setWelcomeBlocking] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return shouldAutoShowWelcomeForPath(window.location.pathname) && !hasCompletedWelcomeThisSession();
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setWelcomeBlocking(
      shouldAutoShowWelcomeForPath(pathname) && !hasCompletedWelcomeThisSession(),
    );
    const onWelcomeState = (ev: Event) => {
      const detail = (ev as CustomEvent<{ active?: boolean }>).detail;
      setWelcomeBlocking(Boolean(detail?.active));
    };
    window.addEventListener(WELCOME_STATE_EVENT, onWelcomeState);
    return () => window.removeEventListener(WELCOME_STATE_EVENT, onWelcomeState);
  }, [pathname]);

  const hideOnRoute =
    welcomeBlocking ||
    popupOpen ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/error') ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/maintenance' ||
    pathname === '/offline';
  if (hideOnRoute) return null;

  if (!activated) {
    return (
      <div
        data-testid="ai-assistant-root"
        style={{ position: 'fixed', zIndex: 9999 }}
        className={`fixed right-4 z-[9999] flex flex-col items-end ${
          isAppMode ? 'bottom-20 md:bottom-20' : 'bottom-5 md:bottom-6 md:right-6'
        }`}
      >
        <div className="group relative flex items-center">
          <span
            role="tooltip"
            className="pointer-events-none mr-2 hidden whitespace-nowrap rounded-lg border border-[#F6AE2D]/60 bg-[#0F213B] px-2.5 py-1 text-xs font-semibold text-[#F6AE2D] shadow-lg md:group-hover:inline-block"
          >
            Ask Babar AI
          </span>
          <button
            type="button"
            data-testid="ai-assistant-launcher"
            title="Ask Babar AI"
            aria-label="Ask Babar AI"
            aria-expanded={false}
            onClick={() => setActivated(true)}
            className="flex items-center gap-2 rounded-full border-2 border-[#F6AE2D] bg-[#0F213B] px-3.5 py-2.5 text-white shadow-2xl transition hover:scale-105 hover:bg-[#172744] cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F6AE2D] text-[#0F213B]"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </span>
            <span className="text-xs font-bold tracking-wide text-white">Ask Babar AI</span>
          </button>
        </div>
      </div>
    );
  }

  return <LazyAiAssistantWidget defaultOpen />;
}

function GlobalAuthAndMaintenanceListener({
  user,
  toast,
}: {
  user: AuthUserSummary | null;
  toast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const onMaintenance = () => {
      if (
        pathname &&
        !pathname.startsWith('/admin') &&
        !pathname.startsWith('/login') &&
        pathname !== '/maintenance'
      ) {
        router.replace('/maintenance');
      }
    };

    const onSessionExpired = () => {
      if (!user) return;
      toast('Your session expired. Please sign in again.', 'error');
      if (pathname?.startsWith('/admin')) {
        router.push('/admin/error/admin-session-expired');
      } else if (
        pathname?.startsWith('/dashboard') ||
        pathname?.startsWith('/profile') ||
        pathname?.startsWith('/matrimonial') ||
        pathname?.startsWith('/family') ||
        pathname?.startsWith('/notifications') ||
        pathname?.startsWith('/account') ||
        pathname?.startsWith('/scholarships-portal') ||
        pathname?.startsWith('/welfare-portal') ||
        pathname?.startsWith('/blood-donors-portal') ||
        pathname?.startsWith('/conventions') ||
        pathname?.startsWith('/donations-portal') ||
        pathname?.startsWith('/jobs/candidate') ||
        pathname?.startsWith('/jobs/employer') ||
        pathname?.startsWith('/community-share')
      ) {
        router.push('/error/session-expired');
      }
    };

    window.addEventListener('bc:maintenance', onMaintenance);
    window.addEventListener('bc:session-expired', onSessionExpired);
    return () => {
      window.removeEventListener('bc:maintenance', onMaintenance);
      window.removeEventListener('bc:session-expired', onSessionExpired);
    };
  }, [pathname, router, toast, user]);

  return null;
}
