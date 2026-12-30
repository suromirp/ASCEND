import { describe, expect, it } from 'vitest';
import { paceInWords } from './paceInWords';

describe('a pace in words for the watch', () => {
  it.each([[340, 'vijf veertig'], [360, 'zes nul nul'], [365, 'zes nul vijf'], [252, 'vier twaalf'], [322, 'vijf tweeëntwintig'], [719.6, 'twaalf nul nul']])('%d is %s', (sec, text) => {
    expect(paceInWords(sec)).toBe(text);
  });

  it('never holds a digit, over every pace a series can have (2:30 to 15:00)', () => {
    for (let s = 150; s <= 900; s++) expect(paceInWords(s)).toMatch(/^\p{L}+( \p{L}+)+$/u);
  });
});
