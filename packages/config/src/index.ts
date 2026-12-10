export const BRAND_COLORS = {
  primaryNavy: '#101E38',
  secondaryNavy: '#172744',
  gold: '#D6AD4B',
  background: '#F7F6F1',
  white: '#FFFFFF',
  green: '#23785B',
  text: '#17243A',
  secondaryText: '#475569',
} as const;

export const SUPPORTED_LOCALES = ['gu', 'hi', 'en'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: SupportedLocale = 'gu';

export const LOCALE_LABELS: Record<SupportedLocale, { native: string; english: string; short: string }> = {
  gu: { native: 'ગુજરાતી', english: 'Gujarati', short: 'ગુજ' },
  hi: { native: 'हिन्दी', english: 'Hindi', short: 'हिं' },
  en: { native: 'English', english: 'English', short: 'EN' },
};

export const TAGLINES: Record<SupportedLocale, string> = {
  gu: 'એક સમાજ, એક પરિવાર, એક ડિજિટલ પ્લેટફોર્મ.',
  en: 'One Community. One Family. One Digital Platform.',
  hi: 'एक समाज, एक परिवार, एक डिजिटल प्लेटफॉर्म।',
};
