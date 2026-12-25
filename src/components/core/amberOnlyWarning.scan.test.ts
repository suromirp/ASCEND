import { describe, expect, it } from 'vitest';

// Amber only means that something needs attention, so an amber eyebrow does not exist: a warning eyebrow is `<Eyebrow
// warn>` (dim, with an amber dot). A leg day is sage in LegCalendar and WeekRidge.
const SOURCES = {
  ...import.meta.glob<string>('../../**/*.tsx', { query: '?raw', import: 'default', eager: true }),
};
const AMBER_EYEBROW = /<Eyebrow\b[^>]*--color-warning/;

describe('amber only for warnings', () => {
  const files = Object.entries(SOURCES).filter(([path]) => !path.endsWith('.test.tsx'));

  it('finds the files', () => {
    expect(files.some(([p]) => p.endsWith('standing/LegCalendar.tsx'))).toBe(true);
    expect(files.some(([p]) => p.endsWith('WeekRidge.tsx'))).toBe(true);
  });

  it('no Eyebrow with amber as colour', () => {
    expect(files.filter(([, src]) => AMBER_EYEBROW.test(src)).map(([p]) => p)).toEqual([]);
  });

  it('the leg day is never amber', () => {
    const leg = files.filter(([p]) => p.endsWith('standing/LegCalendar.tsx') || p.endsWith('WeekRidge.tsx'));
    expect(leg.filter(([, src]) => src.includes('--color-warning')).map(([p]) => p)).toEqual([]);
  });
});
