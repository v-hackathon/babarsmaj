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
import { usePathname, useRouter } from 'next/navigation';
import {
  hasCompletedWelcomeThisSession,
  shouldAutoShowWelcomeForPath,
  WELCOME_STATE_EVENT,
} from '@/components/loading/welcome-session';

export type AppRuntimeMode = 'app' | 'website';

export type AppExperience =
  | 'desktop-browser'
  | 'desktop-pwa'
  | 'mobile-browser'
  | 'android-app';

export type AppDetectionSource =
  | 'native-bridge'
  | 'app-user-agent'
  | 'twa-referrer'
  | 'standalone-display'
  | 'explicit-query'
  | 'browser';

export type ClientPlatform = 'android' | 'ios' | 'desktop' | 'other';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export interface BabarAndroidBridge {
  isApp?: () => boolean;
  getVersion?: () => string;
  goBack?: () => boolean;
  exitApp?: () => void;
  openExternalUrl?: (url: string) => void;
  onNavigationStateChange?: (payload: { pathname: string; canGoBack: boolean }) => void;
  requestNotificationPermission?: () => Promise<boolean> | boolean;
}

declare global {
  interface Window {
    BabarAndroidApp?: BabarAndroidBridge;
    Android?: { isApp?: () => boolean };
    ReactNativeWebView?: unknown;
  }
}

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || '1.0.0';
const DISMISS_STORAGE_KEY = 'bc_install_dismissed_at';
const INSTALLED_STORAGE_KEY = 'bc_pwa_installed';
const APP_MODE_OVERRIDE_KEY = 'bc_app_mode_override';
const DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

const ELIGIBLE_POPUP_PATHS = new Set([
  '/',
  '/about',
  '/leadership',
  '/news',
  '/community-directory',
  '/members-directory',
  '/jobs',
  '/careers',
  '/events',
  '/live',
  '/gallery',
  '/welfare',
  '/blood-donors',
  '/scholarships',
  '/students-education',
  '/contact',
]);

interface AppModeContextValue {
  mode: AppRuntimeMode;
  experience: AppExperience;
  isAppMode: boolean;
  isDesktopPwa: boolean;
  isInstalledApp: boolean;
  detectionSource: AppDetectionSource;
  appVersion: string;
  platform: ClientPlatform;
  canNativeInstall: boolean;
  isInstalled: boolean;
  isSecureContextForInstall: boolean;
  popupOpen: boolean;
  installGuideOnly: boolean;
  promptNativeInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  dismissPopup: () => void;
  openInstallPromotion: () => Promise<void>;
  handleBackNavigation: (fallbackHref?: string) => void;
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
}

const AppModeContext = createContext<AppModeContextValue | null>(null);

export function useAppMode() {
  const ctx = useContext(AppModeContext);
  if (!ctx) throw new Error('useAppMode must be used within AppModeProvider');
  return ctx;
}

function detectClientPlatform(): ClientPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return 'desktop';
  return 'other';
}

function detectRuntimeState(): {
  experience: AppExperience;
  mode: AppRuntimeMode;
  source: AppDetectionSource;
} {
  if (typeof window === 'undefined') {
    return { experience: 'desktop-browser', mode: 'website', source: 'browser' };
  }

  try {
    const params = new URLSearchParams(window.location.search);
    const paramMode = params.get('app_mode') || params.get('source');
    if (
      paramMode === 'apk' ||
      paramMode === 'app' ||
      paramMode === 'android' ||
      paramMode === '1' ||
      paramMode === 'twa'
    ) {
      window.sessionStorage.setItem(APP_MODE_OVERRIDE_KEY, 'android-app');
      document.cookie = 'bc_app_mode=apk; path=/; SameSite=Lax';
    } else if (paramMode === 'website' || paramMode === 'browser' || paramMode === '0') {
      window.sessionStorage.removeItem(APP_MODE_OVERRIDE_KEY);
      document.cookie = 'bc_app_mode=; path=/; max-age=0; SameSite=Lax';
      const uaReset = navigator.userAgent || '';
      const isMob = /Android|iPhone|iPad|iPod/i.test(uaReset) || window.innerWidth < 768;
      return {
        experience: isMob ? 'mobile-browser' : 'desktop-browser',
        mode: 'website',
        source: 'browser',
      };
    }
  } catch {
    // Ignore storage/URL access failure
  }

  // 1. Explicit native Android / WebView JS bridge
  if (
    window.BabarAndroidApp ||
    typeof window.Android?.isApp === 'function' ||
    window.ReactNativeWebView
  ) {
    return { experience: 'android-app', mode: 'app', source: 'native-bridge' };
  }

  // 2. Explicit Android APK User-Agent token or Android WebView (; wv) marker
  const ua = navigator.userAgent || '';
  if (
    /BabarCommunityApp\/|BabarSamajAPK\/|BabarAndroidApp/i.test(ua) ||
    (/Android/i.test(ua) && /\bwv\b/.test(ua))
  ) {
    return { experience: 'android-app', mode: 'app', source: 'app-user-agent' };
  }

  // 3. Android Trusted Web Activity (TWA) referrer
  if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
    return { experience: 'android-app', mode: 'app', source: 'twa-referrer' };
  }

  // 4. Session override stored from explicit APK launch query param
  try {
    if (window.sessionStorage.getItem(APP_MODE_OVERRIDE_KEY) === 'android-app') {
      return { experience: 'android-app', mode: 'app', source: 'explicit-query' };
    }
  } catch {
    // Ignore storage error
  }

  // 5. Installed standalone PWA display mode:
  // IMPORTANT: Desktop PWAs (Windows/macOS/Linux >=768px) MUST stay in full desktop website UI!
  // Mobile bottom-nav App UI applies ONLY on Android / iOS mobile installed standalone experiences.
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const isMobileOs = /Android|iPhone|iPad|iPod/i.test(ua);

  if (isStandalone) {
    if (isMobileOs) {
      return { experience: 'android-app', mode: 'app', source: 'standalone-display' };
    }
    return { experience: 'desktop-pwa', mode: 'website', source: 'standalone-display' };
  }

  // 6. Normal browser mode (desktop vs mobile responsive website)
  if (isMobileOs || window.innerWidth < 768) {
    return { experience: 'mobile-browser', mode: 'website', source: 'browser' };
  }

  return { experience: 'desktop-browser', mode: 'website', source: 'browser' };
}

export function AppModeProvider({
  children,
  onInstallSuccessToast,
}: {
  children: React.ReactNode;
  onInstallSuccessToast?: (msg: string) => void;
}) {
  const pathname = usePathname() || '/';
  const router = useRouter();

  const [runtime, setRuntime] = useState<{
    experience: AppExperience;
    mode: AppRuntimeMode;
    source: AppDetectionSource;
  }>({
    experience: 'desktop-browser',
    mode: 'website',
    source: 'browser',
  });
  const [platform, setPlatform] = useState<ClientPlatform>('other');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isSecureContextForInstall, setIsSecureContextForInstall] = useState(true);
  const [popupOpen, setPopupOpen] = useState(false);
  const [installGuideOnly, setInstallGuideOnly] = useState(false);
  const [welcomeCompleted, setWelcomeCompleted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !shouldAutoShowWelcomeForPath(window.location.pathname) || hasCompletedWelcomeThisSession();
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sync = () => {
      setWelcomeCompleted(
        !shouldAutoShowWelcomeForPath(pathname) || hasCompletedWelcomeThisSession(),
      );
    };
    sync();
    const onWelcomeState = (ev: Event) => {
      const detail = (ev as CustomEvent<{ active?: boolean }>).detail;
      if (detail?.active) {
        setWelcomeCompleted(false);
        setPopupOpen(false);
      } else {
        setWelcomeCompleted(hasCompletedWelcomeThisSession() || !shouldAutoShowWelcomeForPath(pathname));
      }
    };
    window.addEventListener(WELCOME_STATE_EVENT, onWelcomeState);
    return () => window.removeEventListener(WELCOME_STATE_EVENT, onWelcomeState);
  }, [pathname]);

  const autoTriggeredThisSessionRef = useRef(false);
  const autoPopupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshDetection = useCallback(() => {
    const next = detectRuntimeState();
    setRuntime(next);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.bcMode = next.mode;
      document.documentElement.dataset.bcExperience = next.experience;
      document.documentElement.dataset.bcModeSource = next.source;
    }
    if (next.experience === 'android-app' || next.experience === 'desktop-pwa') {
      setIsInstalled(true);
      setPopupOpen(false);
    }
  }, []);

  useEffect(() => {
    setPlatform(detectClientPlatform());
    if (typeof window !== 'undefined') {
      const host = window.location.hostname;
      const isLocal = host === 'localhost' || host === '127.0.0.1';
      setIsSecureContextForInstall(window.isSecureContext || isLocal);

      try {
        if (window.localStorage.getItem(INSTALLED_STORAGE_KEY) === '1') {
          setIsInstalled(true);
        }
      } catch {
        // Ignore storage error
      }
    }

    refreshDetection();
    const lateBridgeTimer = setTimeout(refreshDetection, 180);

    const media = window.matchMedia?.('(display-mode: standalone)');
    const wcoMedia = window.matchMedia?.('(display-mode: window-controls-overlay)');
    const onDisplayModeChange = () => refreshDetection();
    media?.addEventListener?.('change', onDisplayModeChange);
    wcoMedia?.addEventListener?.('change', onDisplayModeChange);
    window.addEventListener('resize', onDisplayModeChange);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      setPopupOpen(false);
      setInstallGuideOnly(false);
      try {
        window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      } catch {
        // Ignore
      }
      onInstallSuccessToast?.('Babar Community App installed cleanly on your device.');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      clearTimeout(lateBridgeTimer);
      media?.removeEventListener?.('change', onDisplayModeChange);
      wcoMedia?.removeEventListener?.('change', onDisplayModeChange);
      window.removeEventListener('resize', onDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [refreshDetection, onInstallSuccessToast]);

  // Synchronize Android WebView bridge back navigation status on route change
  const canGoBack =
    pathname !== '/' || (typeof window !== 'undefined' && window.history.length > 1);

  useEffect(() => {
    if (runtime.mode === 'app') {
      try {
        window.BabarAndroidApp?.onNavigationStateChange?.({ pathname, canGoBack });
      } catch {
        // Non-fatal bridge sync error
      }
    }
  }, [runtime.mode, pathname, canGoBack]);

  const handleBackNavigation = useCallback(
    (fallbackHref = '/') => {
      // Close any open accessible dialog/sheet first before popping route history
      if (typeof document !== 'undefined') {
        const activeDialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
        if (activeDialogs.length > 0) {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          return;
        }
      }

      if (pathname !== '/') {
        if (typeof window !== 'undefined' && window.history.length > 1) {
          router.back();
        } else {
          router.push(fallbackHref);
        }
        return;
      }

      window.BabarAndroidApp?.exitApp?.();
    },
    [pathname, router],
  );

  // Listen for native Android back button dispatches & external link taps while in APK mode
  useEffect(() => {
    const onNativeBack = (e: Event) => {
      e.preventDefault?.();
      handleBackNavigation('/');
    };

    window.addEventListener('babar:android-back', onNativeBack);
    document.addEventListener('backbutton', onNativeBack);

    const onExternalAnchorClick = (e: MouseEvent) => {
      if (runtime.mode !== 'app') return;
      const target = (e.target as HTMLElement | null)?.closest('a');
      if (!target) return;
      const href = target.getAttribute('href');
      if (!href || href.startsWith('/') || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }
      try {
        const parsed = new URL(href, window.location.origin);
        if (parsed.origin !== window.location.origin) {
          e.preventDefault();
          if (window.BabarAndroidApp?.openExternalUrl) {
            window.BabarAndroidApp.openExternalUrl(parsed.toString());
          } else {
            window.open(parsed.toString(), '_blank', 'noopener,noreferrer');
          }
        }
      } catch {
        // Invalid URL ignored
      }
    };

    document.addEventListener('click', onExternalAnchorClick);
    return () => {
      window.removeEventListener('babar:android-back', onNativeBack);
      document.removeEventListener('backbutton', onNativeBack);
      document.removeEventListener('click', onExternalAnchorClick);
    };
  }, [runtime.mode, handleBackNavigation]);

  // Website-mode auto-promotion popup (once per cooldown window; never in installed Android/Desktop app or admin/auth/offline)
  useEffect(() => {
    if (
      runtime.experience === 'android-app' ||
      runtime.experience === 'desktop-pwa' ||
      isInstalled
    ) {
      return;
    }
    if (!welcomeCompleted) return;
    if (autoTriggeredThisSessionRef.current) return;
    if (!ELIGIBLE_POPUP_PATHS.has(pathname)) return;

    try {
      const dismissedRaw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
      if (dismissedRaw) {
        const elapsed = Date.now() - Number(dismissedRaw);
        if (!Number.isNaN(elapsed) && elapsed < DISMISS_COOLDOWN_MS) {
          return;
        }
      }
    } catch {
      // Proceed cleanly if storage unavailable
    }

    const shouldAutoShow = Boolean(deferredPrompt) || platform === 'android' || platform === 'ios';
    if (!shouldAutoShow) return;

    const timer = setTimeout(() => {
      if (!welcomeCompleted) return;
    if (autoTriggeredThisSessionRef.current) return;
      try {
        const dismissedNow = window.localStorage.getItem(DISMISS_STORAGE_KEY);
        if (dismissedNow) return;
      } catch {
        // Ignore
      }
      autoTriggeredThisSessionRef.current = true;
      setInstallGuideOnly(false);
      setPopupOpen(true);
    }, 2000);
    autoPopupTimerRef.current = timer;

    return () => {
      clearTimeout(timer);
      if (autoPopupTimerRef.current === timer) autoPopupTimerRef.current = null;
    };
  }, [runtime.experience, isInstalled, pathname, deferredPrompt, platform, welcomeCompleted]);

  const dismissPopup = useCallback(() => {
    if (autoPopupTimerRef.current) {
      clearTimeout(autoPopupTimerRef.current);
      autoPopupTimerRef.current = null;
    }
    setPopupOpen(false);
    setInstallGuideOnly(false);
    autoTriggeredThisSessionRef.current = true;
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage error
    }
  }, []);

  const promptNativeInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        setPopupOpen(false);
        setInstallGuideOnly(false);
        try {
          window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
        } catch {
          // Ignore
        }
        return 'accepted';
      }
      dismissPopup();
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt, dismissPopup]);

  const openInstallPromotion = useCallback(async () => {
    if (autoPopupTimerRef.current) {
      clearTimeout(autoPopupTimerRef.current);
      autoPopupTimerRef.current = null;
    }
    autoTriggeredThisSessionRef.current = true;
    if (deferredPrompt) {
      const res = await promptNativeInstall();
      if (res !== 'unavailable') return;
    }
    setInstallGuideOnly(true);
    setPopupOpen(true);
  }, [deferredPrompt, promptNativeInstall]);

  const requestNotificationPermission = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (window.BabarAndroidApp?.requestNotificationPermission) {
      const granted = await window.BabarAndroidApp.requestNotificationPermission();
      return granted ? 'granted' : 'denied';
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    if (Notification.permission === 'granted') return 'granted';
    return await Notification.requestPermission();
  }, []);

  const appVersion = useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        return window.BabarAndroidApp?.getVersion?.() || APP_VERSION;
      } catch {
        return APP_VERSION;
      }
    }
    return APP_VERSION;
  }, []);

  const value = useMemo<AppModeContextValue>(
    () => ({
      mode: runtime.mode,
      experience: runtime.experience,
      isAppMode: runtime.experience === 'android-app',
      isDesktopPwa: runtime.experience === 'desktop-pwa',
      isInstalledApp:
        runtime.experience === 'android-app' || runtime.experience === 'desktop-pwa',
      detectionSource: runtime.source,
      appVersion,
      platform,
      canNativeInstall: Boolean(deferredPrompt),
      isInstalled,
      isSecureContextForInstall,
      popupOpen,
      installGuideOnly,
      promptNativeInstall,
      dismissPopup,
      openInstallPromotion,
      handleBackNavigation,
      requestNotificationPermission,
    }),
    [
      runtime,
      appVersion,
      platform,
      deferredPrompt,
      isInstalled,
      isSecureContextForInstall,
      popupOpen,
      installGuideOnly,
      promptNativeInstall,
      dismissPopup,
      openInstallPromotion,
      handleBackNavigation,
      requestNotificationPermission,
    ],
  );

  return <AppModeContext.Provider value={value}>{children}</AppModeContext.Provider>;
}
