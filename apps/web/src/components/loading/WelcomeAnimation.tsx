'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { ArrowRight } from 'lucide-react';
import { LOCALE_LABELS, SUPPORTED_LOCALES, SupportedLocale } from '@babar/config';
import { useApp } from '@/components/providers';
import { BrandLogo } from '@/components/brand/BrandLogo';
import {
  buildWelcomeSequenceScreens,
  markWelcomeCompletedThisSession,
  notifyWelcomeStateChange,
  prefersReducedMotion,
  WELCOME_REPLAY_EVENT,
  WELCOME_SESSION_KEY,
  triggerWelcomeReplay,
} from './welcome-session';

export { WELCOME_REPLAY_EVENT, WELCOME_SESSION_KEY, triggerWelcomeReplay };

export function WelcomeAnimation({
  active,
  onComplete,
}: {
  active: boolean;
  onComplete: () => void;
}) {
  const { locale, setLocale, dict } = useApp();
  const [stepIndex, setStepIndex] = useState(0);
  const [exiting, setExiting] = useState(false);

  const completedRef = useRef(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const screens = useMemo(() => buildWelcomeSequenceScreens(dict), [dict]);
  const totalScreens = screens.length;
  const activeScreen = screens[stepIndex] ?? screens[totalScreens - 1];
  const isFinalScreen = stepIndex >= totalScreens - 1;

  const fontClass =
    locale === 'gu' ? 'font-gu' : locale === 'hi' ? 'font-hi' : '';

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    markWelcomeCompletedThisSession();

    if (typeof document !== 'undefined') {
      delete document.documentElement.dataset.bcWelcomePending;
    }

    setExiting(true);
    const exitDelay = prefersReducedMotion() ? 0 : 420;
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
    }
    exitTimerRef.current = setTimeout(() => {
      notifyWelcomeStateChange(false);
      onComplete();
    }, exitDelay);
  }, [onComplete]);

  // Reset sequence state whenever activated cleanly
  useEffect(() => {
    if (!active) return;
    completedRef.current = false;
    setStepIndex(0);
    setExiting(false);
    notifyWelcomeStateChange(true);

    if (typeof document !== 'undefined') {
      delete document.documentElement.dataset.bcWelcomePending;
    }

    const prevOverflow =
      typeof document !== 'undefined' ? document.body.style.overflow : '';
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.overflow = prevOverflow;
      }
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [active]);

  // Sequential screen progression; waits until final screen duration completes before redirecting
  useEffect(() => {
    if (!active || exiting) return;

    const currentDuration = screens[stepIndex]?.durationMs ?? 2000;
    const timer = setTimeout(() => {
      if (stepIndex < totalScreens - 1) {
        setStepIndex((idx) => idx + 1);
      } else {
        finish();
      }
    }, currentDuration);

    return () => clearTimeout(timer);
  }, [active, exiting, stepIndex, totalScreens, screens, finish]);

  // Allow Escape key (and Android back-button Escape dispatch) to skip intro cleanly
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, finish]);

  if (!active) return null;

  const progressPercent = Math.round(((stepIndex + 1) / totalScreens) * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bc-welcome-heading"
      data-testid="welcome-intro-overlay"
      data-locale={locale}
      data-step-index={stepIndex}
      className={clsx(
        'bc-welcome-backdrop fixed inset-0 z-[10050] flex min-h-[100dvh] flex-col justify-between overflow-hidden bg-[#101D38] text-white select-none transition-all duration-400 ease-out',
        exiting
          ? 'opacity-0 scale-[1.015] pointer-events-none'
          : 'opacity-100 scale-100',
        fontClass,
      )}
    >
      {/* Subtle Branded Radial Canvas & Ambient Motion Layer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,#1A2D54_0%,#101D38_64%,#0A1326_100%)]" />
        <div className="bc-welcome-orb-a absolute -top-24 -left-20 h-72 w-72 sm:h-96 sm:w-96 rounded-full bg-[radial-gradient(circle,rgba(214,173,75,0.28)_0%,rgba(214,173,75,0)_70%)] blur-2xl" />
        <div className="bc-welcome-orb-b absolute -bottom-28 -right-20 h-80 w-80 sm:h-[26rem] sm:w-[26rem] rounded-full bg-[radial-gradient(circle,rgba(214,173,75,0.24)_0%,rgba(214,173,75,0)_72%)] blur-2xl" />
        <div className="bc-welcome-ring absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[22rem] w-[22rem] sm:h-[32rem] sm:w-[32rem] rounded-full border border-[#D6AD4B]/15" />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[28rem] w-[28rem] sm:h-[40rem] sm:w-[40rem] rounded-full border border-white/[0.05]" />
      </div>

      {/* Top Bar: Brand pill, optional language switcher (preserves user choice), and Skip Intro */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-2 sm:px-8 sm:pt-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#D6AD4B]/35 bg-white/[0.04] px-3 py-1 text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-[#D6AD4B]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#D6AD4B]" aria-hidden="true" />
          BABAR COMMUNITY
        </span>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Welcome language switcher"
            className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.05] p-0.5"
          >
            {SUPPORTED_LOCALES.map((loc: SupportedLocale) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocale(loc)}
                data-testid={`welcome-lang-${loc}`}
                aria-pressed={locale === loc}
                className={clsx(
                  'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer',
                  locale === loc
                    ? 'bg-[#D6AD4B] text-[#101D38]'
                    : 'text-white/80 hover:text-white',
                )}
              >
                {LOCALE_LABELS[loc].native}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={finish}
            data-testid="welcome-skip-button"
            aria-label={dict.welcomeIntro.skip}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/[0.08] hover:bg-white/[0.16] hover:border-[#D6AD4B]/80 px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            <span>{dict.welcomeIntro.skip}</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#D6AD4B]" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Center Stage: Official Logo + Sequential Animated Screen Message */}
      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 sm:px-8 py-6 text-center">
        <div className="bc-welcome-logo-in relative mb-5 sm:mb-7">
          <div
            aria-hidden="true"
            className="absolute -inset-3 rounded-3xl bg-[radial-gradient(circle,rgba(214,173,75,0.32)_0%,rgba(214,173,75,0)_72%)] blur-md"
          />
          <div className="relative">
            <BrandLogo
              variant="welcome"
              priority
              className="!border-2 !border-[#D6AD4B] !bg-white !px-4 !py-2.5 sm:!px-5 sm:!py-3 shadow-[0_18px_50px_-14px_rgba(214,173,75,0.45)]"
            />
          </div>
        </div>

        <p className="bc-welcome-fade-1 text-xs sm:text-sm font-bold uppercase tracking-[0.24em] text-[#D6AD4B]">
          {dict.welcomeIntro.brandTitle}
        </p>

        <div
          aria-hidden="true"
          className="bc-welcome-fade-1 my-4 h-px w-20 bg-gradient-to-r from-transparent via-[#D6AD4B] to-transparent"
        />

        {/* Sequential Animated Screen Message */}
        <div
          key={`${locale}-${activeScreen.index}`}
          data-testid={`welcome-screen-${activeScreen.index + 1}`}
          className="bc-welcome-screen-reveal min-h-[140px] sm:min-h-[168px] flex flex-col items-center justify-center space-y-3 sm:space-y-4 max-w-2xl"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-[#D6AD4B]/40 bg-[#D6AD4B]/10 px-3.5 py-1 text-[11px] sm:text-xs font-bold uppercase tracking-[0.18em] text-[#D6AD4B]">
            <span>{String(activeScreen.index + 1).padStart(2, '0')}</span>
            <span aria-hidden="true">•</span>
            <span>{activeScreen.label}</span>
          </span>

          <h1
            id="bc-welcome-heading"
            className={clsx(
              'font-extrabold tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.35)]',
              activeScreen.index === 2
                ? 'text-xl sm:text-3xl md:text-4xl leading-[1.35]'
                : 'text-2xl sm:text-4xl md:text-5xl leading-[1.25]',
            )}
          >
            {activeScreen.message}
          </h1>

          {isFinalScreen && (
            <p className="text-xs sm:text-sm font-medium text-[#D6AD4B]/90 pt-1">
              {dict.welcomeIntro.autoRedirectNote}
            </p>
          )}
        </div>
      </main>

      {/* Bottom Progress Indicator */}
      <footer className="relative z-10 px-6 pb-6 sm:pb-8 pt-2 flex flex-col items-center gap-3 pb-safe-bottom">
        <div
          className="w-44 sm:w-56 h-1 rounded-full bg-white/15 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          aria-label={`${dict.welcomeIntro.stepOf} ${stepIndex + 1} / ${totalScreens}`}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#D6AD4B] via-[#f1cf7c] to-[#D6AD4B] transition-all duration-500 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <div className="flex items-center justify-center gap-2" aria-hidden="true">
          {screens.map((s, idx) => (
            <span
              key={s.index}
              className={clsx(
                'h-1.5 rounded-full transition-all duration-300',
                idx === stepIndex
                  ? 'w-7 bg-[#D6AD4B]'
                  : idx < stepIndex
                    ? 'w-2.5 bg-[#D6AD4B]/60'
                    : 'w-2 bg-white/25',
              )}
            />
          ))}
        </div>
      </footer>
    </div>
  );
}
