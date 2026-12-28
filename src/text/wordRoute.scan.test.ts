// The owner's word for a round you run or walk is "route", never "lus". This reads every source
// file with Dutch app text and refuses the old word. The knowledge articles keep it for the strap of a pole and a
// lace; ids of settings in the code keep their name, and the settings search still finds the old word as a keyword.
import { describe, expect, it } from 'vitest';

const TEXTS = import.meta.glob<string>(
  ['../**/*.{ts,tsx}', '!../**/en.ts', '!../data/knowledge/**', '!../test/fixtures/**', '!./wordRoute.scan.test.ts'],
  { query: '?raw', import: 'default', eager: true },
);
const OLD = /\b[Ll]us(sen|je|jes)?\b(?!-langer)/;

describe('the word for a round is route', () => {
  it('no source file says "lus"', () => {
    expect(Object.keys(TEXTS).length).toBeGreaterThan(1000);
    const found = Object.entries(TEXTS).flatMap(([path, text]) => text.split('\n').flatMap((line, i) => (OLD.test(line.replace(/keywords: \[[^\]]*\]/, '')) ? [`${path}:${i + 1}`] : [])));
    expect(found).toEqual([]);
  });
});
