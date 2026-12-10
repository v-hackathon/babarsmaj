import { describe, it, expect } from 'vitest';
import { getDictionary, pickLocalizedField, translateKey } from '../lib/i18n';
import en from '../../messages/en.json';
import gu from '../../messages/gu.json';
import hi from '../../messages/hi.json';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const next = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' ? collectKeys(v as Record<string, unknown>, next) : [next];
  });
}

describe('Multilingual i18n dictionaries', () => {
  it('has identical translation key coverage across en, gu, and hi', () => {
    const enKeys = collectKeys(en).sort();
    const guKeys = collectKeys(gu).sort();
    const hiKeys = collectKeys(hi).sort();
    expect(guKeys).toEqual(enKeys);
    expect(hiKeys).toEqual(enKeys);
  });

  it('preserves Gujarati and Hindi Unicode taglines', () => {
    expect(translateKey(getDictionary('gu'), 'brand.tagline')).toContain('એક સમાજ');
    expect(translateKey(getDictionary('hi'), 'brand.tagline')).toContain('एक समाज');
  });

  it('picks localized CMS fields cleanly', () => {
    const row = { titleEn: 'Hello', titleGu: 'નમસ્તે', titleHi: 'नमस्ते' };
    expect(pickLocalizedField(row, 'title', 'gu')).toBe('નમસ્તે');
    expect(pickLocalizedField(row, 'title', 'hi')).toBe('नमस्ते');
    expect(pickLocalizedField(row, 'title', 'en')).toBe('Hello');
  });
});
