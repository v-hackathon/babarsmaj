import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import gu from '../../messages/gu.json';
import hi from '../../messages/hi.json';
import {
  buildWelcomeSequenceScreens,
  hasCompletedWelcomeThisSession,
  markWelcomeCompletedThisSession,
  normalizeWelcomePathname,
  shouldAutoShowWelcomeForPath,
  WELCOME_SCREEN_DURATIONS_MS,
  WELCOME_SESSION_KEY,
} from '../components/loading/welcome-session';

describe('Welcome Intro session, route gating & multilingual sequence', () => {
  it('builds the exact 4-screen multilingual welcome sequence across en, gu, and hi', () => {
    const enScreens = buildWelcomeSequenceScreens(en);
    expect(enScreens).toHaveLength(4);
    expect(enScreens.map((s) => s.message)).toEqual([
      'Welcome to Babar Community',
      'Connecting Our Community, Building Our Future.',
      'Discover Members, Jobs, Matrimonial Services, Scholarships, Welfare and Community Events.',
      'Together We Grow, Together We Connect.',
    ]);

    const guScreens = buildWelcomeSequenceScreens(gu);
    expect(guScreens).toHaveLength(4);
    expect(guScreens.map((s) => s.message)).toEqual([
      'બારબર સમાજમાં આપનું હાર્દિક સ્વાગત છે',
      'આપણા સમાજને જોડીએ, ઉજ્જવળ ભવિષ્ય બનાવીએ.',
      'સભ્યો, નોકરીઓ, લગ્ન, શિષ્યવૃત્તિ, કલ્યાણ યોજનાઓ અને સામાજિક કાર્યક્રમો વિશે જાણો.',
      'સાથે મળીને આગળ વધીએ, સાથે મળીને જોડાઈએ.',
    ]);

    const hiScreens = buildWelcomeSequenceScreens(hi);
    expect(hiScreens).toHaveLength(4);
    expect(hiScreens.map((s) => s.message)).toEqual([
      'बाबर समाज में आपका हार्दिक स्वागत है',
      'अपने समाज को जोड़ें, उज्ज्वल भविष्य बनाएं।',
      'सदस्य, नौकरियां, वैवाहिक सेवाएं, छात्रवृत्ति, कल्याण योजनाएं और सामुदायिक कार्यक्रम जानें।',
      'साथ मिलकर आगे बढ़ें, साथ मिलकर जुड़ें।',
    ]);

    expect(WELCOME_SCREEN_DURATIONS_MS).toEqual([1800, 2000, 2400, 2000]);
  });

  it('normalizes home and sub-paths cleanly', () => {
    expect(normalizeWelcomePathname('/')).toBe('/');
    expect(normalizeWelcomePathname('')).toBe('/');
    expect(normalizeWelcomePathname('/?app_mode=apk')).toBe('/');
    expect(normalizeWelcomePathname('/login/')).toBe('/login');
  });

  it('auto-shows only on initial home launch and leaves auth/admin/navigation uninterrupted', () => {
    expect(shouldAutoShowWelcomeForPath('/')).toBe(true);
    expect(shouldAutoShowWelcomeForPath('/?source=pwa')).toBe(true);
    expect(shouldAutoShowWelcomeForPath('/login')).toBe(false);
    expect(shouldAutoShowWelcomeForPath('/register')).toBe(false);
    expect(shouldAutoShowWelcomeForPath('/forgot-password')).toBe(false);
    expect(shouldAutoShowWelcomeForPath('/dashboard')).toBe(false);
    expect(shouldAutoShowWelcomeForPath('/admin')).toBe(false);
    expect(shouldAutoShowWelcomeForPath('/events')).toBe(false);
  });

  it('tracks session completion so the intro is not repeated in the same active session', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, val: string) => {
        store.set(key, val);
      },
    };

    expect(hasCompletedWelcomeThisSession(mockStorage)).toBe(false);
    markWelcomeCompletedThisSession(mockStorage);
    expect(store.get(WELCOME_SESSION_KEY)).toBe('1');
    expect(hasCompletedWelcomeThisSession(mockStorage)).toBe(true);
  });

  it('handles storage access failures safely without throwing', () => {
    const brokenStorage = {
      getItem: () => {
        throw new Error('QuotaExceededError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    };

    expect(hasCompletedWelcomeThisSession(brokenStorage)).toBe(false);
    expect(() => markWelcomeCompletedThisSession(brokenStorage)).not.toThrow();
  });
});
