import { describe, expect, it } from 'vitest';

// Regel 4 (docs/beslissingen/2026-11-29-regel-4-beendag-sage.md): amber is alleen "hier moet je iets mee".
// Een amber kopje bestaat niet: een waarschuwend kopje is `<Eyebrow warn>` (gedempt, met een amber stip).
// De beendag is sage, in Stand (LegCalendar) en in Week (WeekRidge).
const SOURCES = {
  ...import.meta.glob<string>('../**/*.tsx', { query: '?raw', import: 'default', eager: true }),
};
const AMBER_EYEBROW = /<Eyebrow\b[^>]*--color-warning/;

describe('amber alleen voor waarschuwing', () => {
  const files = Object.entries(SOURCES).filter(([path]) => !path.endsWith('.test.tsx'));

  it('vindt de bestanden', () => {
    expect(files.some(([p]) => p.endsWith('stand/LegCalendar.tsx'))).toBe(true);
    expect(files.some(([p]) => p.endsWith('WeekRidge.tsx'))).toBe(true);
  });

  it('geen Eyebrow met amber als kleur', () => {
    expect(files.filter(([, src]) => AMBER_EYEBROW.test(src)).map(([p]) => p)).toEqual([]);
  });

  it('de beendag is nooit amber', () => {
    const leg = files.filter(([p]) => p.endsWith('stand/LegCalendar.tsx') || p.endsWith('WeekRidge.tsx'));
    expect(leg.filter(([, src]) => src.includes('--color-warning')).map(([p]) => p)).toEqual([]);
  });
});
