import { describe, expect, it } from 'vitest';
import { loadInEnglish } from '../../test/english';
import { defaultQuoteLanguage, quoteFirstLanguage, resolveQuoteLanguage } from './quoteSettings';

describe('the language of the quotes', () => {
  it('is the language of the app if nothing is chosen, also in an old backup', () => {
    expect(defaultQuoteLanguage()).toBe('nl');
    expect(resolveQuoteLanguage(undefined)).toBe('nl');
    expect(resolveQuoteLanguage({})).toBe('nl');
  });
  it('keeps what was chosen: English, Dutch and Uit', () => {
    expect(resolveQuoteLanguage({ quoteLanguage: 'en' })).toBe('en');
    expect(resolveQuoteLanguage({ quoteLanguage: 'nl' })).toBe('nl');
    expect(resolveQuoteLanguage({ quoteLanguage: 'off' })).toBe('off');
  });
  it('falls back on the advice with something odd', () => {
    expect(resolveQuoteLanguage({ quoteLanguage: 'fr' })).toBe('nl');
    expect(resolveQuoteLanguage({ quoteLanguage: 3 })).toBe('nl');
  });
  it('after a training Uit on Vandaag means the advice, a choice is followed', () => {
    expect(quoteFirstLanguage({ quoteLanguage: 'off' })).toBe('nl');
    expect(quoteFirstLanguage({ quoteLanguage: 'en' })).toBe('en');
    expect(quoteFirstLanguage(undefined)).toBe('nl');
  });
  it('in an English app the advice is English', async () => {
    const english = await loadInEnglish(() => import('./quoteSettings'));
    expect(english.defaultQuoteLanguage()).toBe('en');
    expect(english.resolveQuoteLanguage({})).toBe('en');
    expect(english.resolveQuoteLanguage({ quoteLanguage: 'nl' })).toBe('nl');
  });
});
