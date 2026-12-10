'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';
import { useLoading } from '@/hooks/useLoading';
import {
  BackgroundTaskIndicator,
  GlobalLoader,
  RouteLoader,
} from './Loaders';
import {
  WELCOME_REPLAY_EVENT,
  WELCOME_SESSION_KEY,
  WelcomeAnimation,
} from './WelcomeAnimation';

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
  const { activeApiCount, activePageCount, isNavigating, transfers, cancelTransfer } =
    useLoading();

  const [showSplash, setShowSplash] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [routeTransitioning, setRouteTransitioning] = useState(false);
  const evaluatedInitialEntryRef = useRef(false);

  // Keep first-paint non-blocking on initial navigation (LCP/FCP friendly).
  // Welcome animation remains available anytime via "Replay Welcome" trigger.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (evaluatedInitialEntryRef.current) return;
    evaluatedInitialEntryRef.current = true;
    try {
      window.localStorage.removeItem('bc_welcome_completed');
      window.sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
      window.sessionStorage.setItem('bc_splash_seen', '1');
    } catch {
      // Ignore storage errors
    }
  }, [pathname]);

  // Listen for manual replay trigger from Settings / Footer
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onReplay = () => {
      setShowSplash(false);
      setShowWelcome(true);
    };
    window.addEventListener(WELCOME_REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(WELCOME_REPLAY_EVENT, onReplay);
  }, []);

  const replayWelcome = useCallback(() => {
    setShowSplash(false);
    setShowWelcome(true);
  }, []);

  const completeWelcome = useCallback(() => {
    setShowWelcome(false);
  }, []);

  // End route navigation indicator cleanly on route change commit
  useEffect(() => {
    setRouteTransitioning(false);
  }, [pathname]);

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
