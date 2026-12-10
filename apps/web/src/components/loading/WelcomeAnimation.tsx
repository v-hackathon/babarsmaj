'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { ArrowRight } from 'lucide-react';
import { useApp } from '@/components/providers';
import { BrandLogo } from '@/components/brand/BrandLogo';

export const WELCOME_REPLAY_EVENT = 'bc:replay-welcome';
export const WELCOME_SESSION_KEY = 'bc_welcome_tab_shown';

export function triggerWelcomeReplay() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(WELCOME_REPLAY_EVENT));
}

interface WelcomeStep {
  id: number;
  durationMs: number;
  text: string;
  fontClass: string;
  isBrandIntro?: boolean;
  isFinale?: boolean;
}

const WELCOME_STEPS: WelcomeStep[] = [
  {
    id: 0,
    durationMs: 700,
    text: 'Welcome',
    fontClass: '',
  },
  {
    id: 1,
    durationMs: 700,
    text: 'स्वागत है',
    fontClass: 'font-hi',
  },
  {
    id: 2,
    durationMs: 700,
    text: 'સ્વાગત છે',
    fontClass: 'font-gu',
  },
  {
    id: 3,
    durationMs: 1000,
    text: 'Welcome to Babar Community',
    fontClass: '',
    isBrandIntro: true,
  },
  {
    id: 4,
    durationMs: 2000,
    text: 'બાબર સમાજમાં આપનું હાર્દિક સ્વાગત છે',
    fontClass: 'font-gu',
    isFinale: true,
  },
];

export function WelcomeAnimation({
  active,
  onComplete,
}: {
  active: boolean;
  onComplete: () => void;
}) {
  const { locale, dict } = useApp();
  const [stepIndex, setStepIndex] = useState(0);
  const [exiting, setExiting] = useState(false);

  const finish = useCallback(
    (fast = false) => {
      setExiting((alreadyExiting) => {
        if (alreadyExiting) return true;
        try {
          window.sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
        } catch {
          // Ignore storage quota / privacy mode blocks
        }
        setTimeout(() => {
          onComplete();
        }, fast ? 220 : 450);
        return true;
      });
    },
    [onComplete],
  );

  // Reset state whenever activated
  useEffect(() => {
    if (!active) return;
    setStepIndex(0);
    setExiting(false);
  }, [active]);

  // Sequential step playback
  useEffect(() => {
    if (!active || exiting) return;

    const current = WELCOME_STEPS[stepIndex];
    if (!current) {
      finish(false);
      return;
    }

    const timer = setTimeout(() => {
      if (stepIndex < WELCOME_STEPS.length - 1) {
        setStepIndex((idx) => idx + 1);
      } else {
        finish(false);
      }
    }, current.durationMs);

    return () => clearTimeout(timer);
  }, [active, exiting, stepIndex, finish]);

  // Allow Escape key to skip
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finish(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, finish]);

  if (!active) return null;

  const step = WELCOME_STEPS[stepIndex] || WELCOME_STEPS[WELCOME_STEPS.length - 1];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Babar Community Welcome Introduction"
      className={clsx(
        'fixed inset-0 z-[95] flex flex-col items-center justify-center bg-[#111D35] bg-[radial-gradient(ellipse_at_center,#172744_0%,#111D35_74%)] text-white px-6 select-none transition-opacity ease-out',
        exiting ? 'opacity-0 pointer-events-none duration-450' : 'opacity-100 duration-300',
      )}
    >
      {/* Top Bar: Subtle wordmark + Skip control */}
      <div className="absolute top-0 inset-x-0 px-5 sm:px-8 py-5 flex items-center justify-between">
        <span className="text-xs sm:text-sm font-semibold tracking-[0.22em] uppercase text-[#D6AA48]/90">
          Babar Samaj
        </span>
        <button
          type="button"
          onClick={() => finish(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 hover:bg-white/10 hover:border-[#D6AA48]/60 px-4 py-1.5 text-xs sm:text-sm font-medium text-white/90 hover:text-white transition-colors cursor-pointer"
        >
          <span>{dict.welcomeIntro.skip}</span>
          <ArrowRight className="h-3.5 w-3.5 text-[#D6AA48]" />
        </button>
      </div>

      {/* Main Typographic Motion Stage */}
      <div className="w-full max-w-4xl mx-auto text-center px-2 flex flex-col items-center">
        <div className="mb-7 sm:mb-9">
          <BrandLogo variant="welcome" priority />
        </div>
        {step.isFinale ? (
          <div key={step.id} className="bc-welcome-finale space-y-5">
            <div className="mx-auto h-px w-16 bg-gradient-to-r from-transparent via-[#D6AA48] to-transparent" />
            <h1 className="font-gu text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white leading-[1.32] drop-shadow-[0_4px_24px_rgba(0,0,0,0.35)]">
              {step.text}
            </h1>
            <p className="font-gu text-lg sm:text-2xl md:text-[26px] font-medium text-[#D6AA48] leading-relaxed">
              એક સમાજ, એક પરિવાર, એક ડિજિટલ પ્લેટફોર્મ.
            </p>
            {locale !== 'gu' && (
              <p className="text-xs sm:text-sm text-white/65 tracking-wide pt-1">
                {locale === 'hi'
                  ? dict.welcomeIntro.localizedCaptionHi
                  : dict.welcomeIntro.localizedCaptionEn}
              </p>
            )}
          </div>
        ) : step.isBrandIntro ? (
          <div
            key={step.id}
            style={{ '--step-duration': `${step.durationMs}ms` } as React.CSSProperties}
            className="bc-welcome-step"
          >
            <h2 className="text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white">
              <span className="block text-xs sm:text-sm font-semibold uppercase tracking-[0.28em] text-[#D6AA48] mb-3">
                {'Welcome to '}
              </span>
              Babar Community
            </h2>
          </div>
        ) : (
          <div
            key={step.id}
            style={{ '--step-duration': `${step.durationMs}ms` } as React.CSSProperties}
            className={clsx(
              'bc-welcome-step text-4xl sm:text-6xl md:text-7xl font-semibold tracking-tight text-white leading-tight',
              step.fontClass,
            )}
          >
            {step.text}
          </div>
        )}
      </div>

      {/* Minimal Progress Indicator Dots */}
      <div
        aria-hidden="true"
        className="absolute bottom-8 inset-x-0 flex items-center justify-center gap-2"
      >
        {WELCOME_STEPS.map((s, idx) => (
          <span
            key={s.id}
            className={clsx(
              'h-1.5 rounded-full transition-all duration-300',
              idx === stepIndex
                ? 'w-7 bg-[#D6AA48]'
                : idx < stepIndex
                  ? 'w-2.5 bg-[#D6AA48]/50'
                  : 'w-2 bg-white/20',
            )}
          />
        ))}
      </div>
    </div>
  );
}
