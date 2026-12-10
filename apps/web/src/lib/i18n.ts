import en from '../../messages/en.json';
import gu from '../../messages/gu.json';
import hi from '../../messages/hi.json';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, SupportedLocale } from '@babar/config';

export type Dictionary = typeof en;

const DICTIONARIES: Record<SupportedLocale, Dictionary> = { en, gu, hi };

export function normalizeLocale(val?: string | null): SupportedLocale {
  if (val && (SUPPORTED_LOCALES as readonly string[]).includes(val)) {
    return val as SupportedLocale;
  }
  return DEFAULT_LOCALE;
}

export function getDictionary(locale: SupportedLocale): Dictionary {
  return DICTIONARIES[locale] ?? DICTIONARIES.en;
}

export function translateKey(dict: Dictionary, path: string): string {
  const parts = path.split('.');
  let cur: unknown = dict;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in cur) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return path;
    }
  }
  return typeof cur === 'string' ? cur : path;
}

export function pickLocalizedField<T extends Record<string, unknown>>(
  row: T,
  baseField: string,
  locale: SupportedLocale,
): string {
  const suffix = locale === 'gu' ? 'Gu' : locale === 'hi' ? 'Hi' : 'En';
  const candidate = row[`${baseField}${suffix}`] ?? row[baseField] ?? row[`${baseField}En`];
  return typeof candidate === 'string' ? candidate : '';
}
