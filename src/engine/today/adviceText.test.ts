import { describe, expect, it } from 'vitest';
import { adviceBrief, adviceLead, firstSentence } from './adviceText';

describe('firstSentence', () => {
  it('gives the first sentence with its full stop', () => {
    expect(firstSentence('Je testloop had 2:04 stilstand. Met Akkoord verandert er iets.')).toBe('Je testloop had 2:04 stilstand.');
  });
  it('does not cut in the middle of a number or abbreviation', () => {
    expect(firstSentence('Rond 2.5 km, ca. 20 minuten. Daarna rust.')).toBe('Rond 2.5 km, ca. 20 minuten.');
  });
  it('keeps a text with one sentence whole', () => {
    expect(firstSentence('Rust vandaag')).toBe('Rust vandaag');
    expect(firstSentence('Rust vandaag.')).toBe('Rust vandaag.');
  });
  it('also knows a question mark as an end', () => {
    expect(firstSentence('Klaar voor meer? Dan gaat de lat omhoog.')).toBe('Klaar voor meer?');
  });
  it('leaves out whitespace', () => {
    expect(firstSentence('  Kort.  Lang.  ')).toBe('Kort.');
  });
});

describe('adviceLead and adviceBrief', () => {
  const base = { effect: 'Eerste zin. Tweede zin.' };
  it('takes lead if it is there, otherwise the first sentence', () => {
    expect(adviceLead({ ...base, lead: 'Eigen lead.' })).toBe('Eigen lead.');
    expect(adviceLead(base)).toBe('Eerste zin.');
  });
  it('brief falls back on lead', () => {
    expect(adviceBrief({ ...base, brief: 'Di 2:04 stilgestaan' })).toBe('Di 2:04 stilgestaan');
    expect(adviceBrief({ ...base, lead: 'Eigen lead.' })).toBe('Eigen lead.');
    expect(adviceBrief(base)).toBe('Eerste zin.');
  });
});
