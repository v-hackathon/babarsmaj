'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useLoading } from '@/hooks/useLoading';
import {
  BackgroundTaskIndicator,
  GlobalLoader,
  RouteLoader,
} from './Loaders';
import {
  WELCOME_REPLAY_EVENT,
  WelcomeAnimation,
} from './WelcomeAnimation';
import {
  hasCompletedWelcomeThisSession,
  markWelcomeCompletedThisSession,
  shouldAutoShowWelcomeForPath,
} from './welcome-session';

interface LoadingContextValue {
  isInitialReady: boolean;
  isRouteBusy: boolean;
  beginRouteNavigation: () => void;
  replayWelcome: () => void;
}

const LoadingContext = createContext<LoadingContextValue>({
  isInitialReady: true,
  isRouteBusy: false,
  beginRouteNavigation: () => undefined,
  replayWelcome: () => undefined,
});

export function useLoadingContext() {
  return useContext(LoadingContext);
}

export function LoadingProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { activeApiCount, activePageCount, isNavigating, transfers, cancelTransfer } =
    useLoading();

  const [showSplash, setShowSplash] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [routeTransitioning, setRouteTransitioning] = useState(false);
  const evaluatedInitialEntryRef = useRef(false);
  const openedViaReplayRef = useRef(false);
  const redirectingHomeRef = useRef(false);

  // Show the branded Welcome Intro once per active browser/app session on initial '/' launch.
  // Direct /login, /register, /admin, and deep-linked routes remain uninterrupted.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (typeof document !== 'undefined') {
      delete document.documentElement.dataset.bcWelcomePending;
    }
    if (evaluatedInitialEntryRef.current) return;
    evaluatedInitialEntryRef.current = true;

    try {
      window.localStorage.removeItem('bc_welcome_completed');
    } catch {
      // Ignore storage errors
    }

    if (shouldAutoShowWelcomeForPath(pathname) && !hasCompletedWelcomeThisSession()) {
      openedViaReplayRef.current = false;
      setShowSplash(false);
      setShowWelcome(true);
      return;
    }

    // Entered directly on a non-home route (e.g. /login, /register, /admin): keep session clean
    if (!shouldAutoShowWelcomeForPath(pathname)) {
      markWelcomeCompletedThisSession();
    }
  }, [pathname]);

  // Listen for manual replay trigger from Settings / Menus / Footer
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onReplay = () => {
      openedViaReplayRef.current = true;
      setShowSplash(false);
      setShowWelcome(true);
    };
    window.addEventListener(WELCOME_REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(WELCOME_REPLAY_EVENT, onReplay);
  }, []);

  const replayWelcome = useCallback(() => {
    openedViaReplayRef.current = true;
    setShowSplash(false);
    setShowWelcome(true);
  }, []);

  const completeWelcome = useCallback(() => {
    openedViaReplayRef.current = false;
    setShowWelcome(false);
    // Automatically redirect to the main homepage when finished/skipped from a sub-route,
    // without triggering duplicate navigation or reload loops when already on '/'.
    if (!shouldAutoShowWelcomeForPath(pathname) && !redirectingHomeRef.current) {
      redirectingHomeRef.current = true;
      router.replace('/');
    }
  }, [pathname, router]);

  // End route navigation indicator cleanly on route change commit; dismiss non-replay intro if route changes
  useEffect(() => {
    setRouteTransitioning(false);
    redirectingHomeRef.current = false;
    if (showWelcome && !openedViaReplayRef.current && !shouldAutoShowWelcomeForPath(pathname)) {
      markWelcomeCompletedThisSession();
      setShowWelcome(false);
    }
  }, [pathname, showWelcome]);

  // Listen cleanly for internal link clicks to trigger the thin top RouteLoader bar
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onClick = (ev: MouseEvent) => {
      if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      const anchor = (ev.target as HTMLElement | null)?.closest('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('http') ||
        anchor.target === '_blank'
      ) {
        return;
      }
      if (href !== pathname) {
        setRouteTransitioning(true);
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [pathname]);

  // Auto safety cap so route indicator never hangs indefinitely
  useEffect(() => {
    if (!routeTransitioning) return;
    const safety = setTimeout(() => setRouteTransitioning(false), 6000);
    return () => clearTimeout(safety);
  }, [routeTransitioning]);

  const beginRouteNavigation = useCallback(() => {
    setRouteTransitioning(true);
  }, []);

  const isRouteBusy =
    routeTransitioning || isNavigating || activePageCount > 0 || activeApiCount > 0;

  return (
    <LoadingContext.Provider
      value={{
        isInitialReady: !showSplash && !showWelcome,
        isRouteBusy,
        beginRouteNavigation,
        replayWelcome,
      }}
    >
      <RouteLoader active={isRouteBusy} />
      <WelcomeAnimation active={showWelcome} onComplete={completeWelcome} />
      <GlobalLoader visible={showSplash && !showWelcome} />
      {children}
      <BackgroundTaskIndicator transfers={transfers} onCancel={cancelTransfer} />
    </LoadingContext.Provider>
  );
}
