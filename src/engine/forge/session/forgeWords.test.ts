import { describe, expect, it } from 'vitest';
import { CALM_WORDS, effortWords, forgeLabels, refillText, emptyForgeNeed, resolveForgeWords } from './forgeWords';
import { INTENSITY } from '../../../data/workoutStructure';
import { FIRST_STRENGTH_LINE, FORGE_READ_LINES } from '../../../data/forgeReadLines';

describe('forgeWords', () => {
  it('without a choice plain; only jargon is technical language', () => {
    expect(resolveForgeWords(undefined)).toBe('plain');
    expect(resolveForgeWords('x')).toBe('plain');
    expect(resolveForgeWords('jargon')).toBe('jargon');
  });

  it('the headings: Plan, Over and Zwaarte, or the technical language', () => {
    expect(forgeLabels('plain')).toMatchObject({ plan: 'Plan', over: 'Over', effort: 'Zwaarte', reps: 'Herh.', repsSpoken: 'Herhalingen' });
    expect(forgeLabels('jargon')).toMatchObject({ plan: 'Voorschrift', over: 'RIR', effort: 'Zwaarte (RPE)' });
  });

  it('RPE 3-4 becomes plain words, the template text stays', () => {
    expect(effortWords('Rustig tempo (RPE 3-4/10).', 'plain')).toBe(`Rustig tempo (${CALM_WORDS}).`);
    expect(effortWords('rustig houden (RPE 3-4)', 'plain')).toBe(`rustig houden (${CALM_WORDS})`);
    expect(effortWords('RPE 5-6', 'plain')).toBe('RPE 5-6');
    expect(effortWords('RPE 3-4', 'jargon')).toBe('RPE 3-4');
    expect(INTENSITY[2].rpe).toBe('RPE 3-4');
  });

  it('the sheet Zo lees je dit: Plan, Herh., Over, F, W, Kern, Bijwerk and 1RM, without dash characters', () => {
    expect(FORGE_READ_LINES.map((l) => l.head)).toEqual(['Plan', 'Herh.', 'Over', 'F', 'W', 'Kern', 'Bijwerk', '1RM']);
    for (const l of FORGE_READ_LINES) expect(`${l.head} ${l.text}`).not.toMatch(/[–—]/);
    expect(FORGE_READ_LINES[2].text).toMatch(/Twijfel je tussen twee, kies de laagste/);
    expect(FIRST_STRENGTH_LINE).toBe('Kies een gewicht dat licht voelt. Je moet er nog een paar over hebben.');
  });
});

describe('forgeWords: Over and RIR in the notices', () => {
  it('Gewoon says what you had left, Precies says RIR', () => {
    for (const m of ['rir', 'rir_and_help'] as const) {
      expect(refillText(m, 'plain')).toContain('wat je over had');
      expect(refillText(m, 'plain')).not.toMatch(/RIR/);
      expect(refillText(m, 'jargon')).toContain('(RIR)');
    }
    expect(refillText('help', 'plain')).toBe(refillText('help', 'jargon'));
    expect(emptyForgeNeed('plain')).not.toMatch(/RIR/);
    expect(emptyForgeNeed('jargon')).toMatch(/RIR/);
  });

  it('RPE 3-4/10 in a guide text follows Woorden', () => {
    const how = 'Continu rustig lopen. RPE 3-4/10, gesprekstempo.';
    expect(effortWords(how, 'plain')).toBe(`Continu rustig lopen. ${CALM_WORDS}, gesprekstempo.`);
    expect(effortWords(how, 'jargon')).toBe(how);
  });
});
