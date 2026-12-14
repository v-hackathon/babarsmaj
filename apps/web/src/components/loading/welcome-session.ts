import type { Dictionary } from '@/lib/i18n';

export const WELCOME_REPLAY_EVENT = 'bc:replay-welcome';
export const WELCOME_STATE_EVENT = 'bc:welcome-state';
export const WELCOME_SESSION_KEY = 'bc_welcome_tab_shown';

export interface WelcomeSequenceScreen {
  index: number;
  label: string;
  message: string;
  durationMs: number;
}

export const WELCOME_SCREEN_DURATIONS_MS = [1800, 2000, 2400, 2000] as const;

export function buildWelcomeSequenceScreens(
  dict: Pick<Dictionary, 'welcomeIntro'>,
): WelcomeSequenceScreen[] {
  const w = dict.welcomeIntro;
  return [
    {
      index: 0,
      label: w.step1Label,
      message: w.step1Message,
      durationMs: WELCOME_SCREEN_DURATIONS_MS[0],
    },
    {
      index: 1,
      label: w.step2Label,
      message: w.step2Message,
      durationMs: WELCOME_SCREEN_DURATIONS_MS[1],
    },
    {
      index: 2,
      label: w.step3Label,
      message: w.step3Message,
      durationMs: WELCOME_SCREEN_DURATIONS_MS[2],
    },
    {
      index: 3,
      label: w.step4Label,
      message: w.step4Message,
      durationMs: WELCOME_SCREEN_DURATIONS_MS[3],
    },
  ];
}

export function normalizeWelcomePathname(pathname?: string | null): string {
  if (!pathname) return '/';
  const cleaned = pathname.split('?')[0].split('#')[0].trim();
  if (!cleaned || cleaned === '/') return '/';
  return cleaned.replace(/\/+$/, '') || '/';
}

/**
 * Auto-display the Welcome Intro only when launching at the main homepage ('/').
 * Direct auth, admin, error, and deep-linked member routes bypass auto-intro so
 * login, registration, OAuth callbacks, and navigation stay uninterrupted.
 */
export function shouldAutoShowWelcomeForPath(pathname?: string | null): boolean {
  return normalizeWelcomePathname(pathname) === '/';
}

export function hasCompletedWelcomeThisSession(
  storage?: Pick<Storage, 'getItem'> | null,
): boolean {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.sessionStorage : null);
  if (!target) return false;
  try {
    return target.getItem(WELCOME_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function markWelcomeCompletedThisSession(
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const target =
    storage ?? (typeof window !== 'undefined' ? window.sessionStorage : null);
  if (!target) return;
  try {
    target.setItem(WELCOME_SESSION_KEY, '1');
  } catch {
    // Ignore storage quota or private-browsing blocks
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function triggerWelcomeReplay(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(WELCOME_REPLAY_EVENT));
}

export function notifyWelcomeStateChange(active: boolean): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(WELCOME_STATE_EVENT, { detail: { active } }),
  );
}
