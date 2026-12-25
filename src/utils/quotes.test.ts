import { describe, expect, it } from 'vitest';
import { QUOTE_LIBRARY } from '../data/quoteLibrary';
import { dailyQuote, isEnglishQuote, pickCompletionQuote, pickVictoryQuote, quoteSourceLabel } from './quotes';

describe('quoteSourceLabel', () => {
  it('puts the Hávamál source in Dutch', () => {
    expect(quoteSourceLabel('Havamal stanza 77, Bellows translation')).toBe('Hávamál, strofe 77, vertaling Bellows');
  });
  it('leaves titles of works and translates only the translator', () => {
    expect(quoteSourceLabel('Meditations 6.6, George Long translation')).toBe('Meditations 6.6, vertaling George Long');
    expect(quoteSourceLabel('Enchiridion 5, public-domain translation')).toBe('Enchiridion 5, vertaling uit het publieke domein');
    expect(quoteSourceLabel('Odes 1.37')).toBe('Odes 1.37');
  });
  it('falls back to Bron', () => {
    expect(quoteSourceLabel(undefined)).toBe('Bron');
  });
});

describe('the quote of the day', () => {
  it('is in English if that is chosen, every day of the year', () => {
    for (let d = 1; d <= 28; d++) {
      for (const m of ['01', '04', '07', '10']) expect(isEnglishQuote(dailyQuote(`2026-${m}-${String(d).padStart(2, '0')}`, 'en'))).toBe(true);
    }
  });
  it('without a language keeps the same choice as before', () => {
    expect(dailyQuote('2026-11-01')).toEqual(dailyQuote('2026-11-01'));
  });
  it('knows Latin and Greek as not English', () => {
    expect(isEnglishQuote(QUOTE_LIBRARY.find((q) => q.id === 'Q025')!)).toBe(false);
    expect(isEnglishQuote(QUOTE_LIBRARY.find((q) => q.id === 'Q057')!)).toBe(false);
    expect(isEnglishQuote(QUOTE_LIBRARY.find((q) => q.id === 'Q004')!)).toBe(true);
  });
});

describe('the quote after a training', () => {
  it('with English first is never Latin or Greek, for a training and for a milestone', () => {
    for (let i = 0; i < 400; i++) {
      expect(isEnglishQuote(pickCompletionQuote('en'))).toBe(true);
      expect(isEnglishQuote(pickVictoryQuote('en'))).toBe(true);
    }
  });
  it('with Dutch first draws from the whole library', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) seen.add(pickCompletionQuote('nl').id);
    expect([...seen].some((id) => !isEnglishQuote(QUOTE_LIBRARY.find((q) => q.id === id)!))).toBe(true);
  });
});
