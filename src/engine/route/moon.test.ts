import { describe, it, expect } from 'vitest';
import { moonAge, moonIllumination, moonNote, eveningMoonNote } from './moon';

// Known moon phases (UTC, astronomical almanac): two full and two new moons in autumn 2025.
describe('moonIllumination', () => {
  it('is nearly 1 at full moon and nearly 0 at new moon', () => {
    expect(moonIllumination('2025-10-07')).toBeGreaterThan(0.97);
    expect(moonIllumination('2025-11-05')).toBeGreaterThan(0.97);
    expect(moonIllumination('2025-10-21')).toBeLessThan(0.03);
    expect(moonIllumination('2025-11-20')).toBeLessThan(0.03);
  });
  it('is halfway at a quarter', () => {
    // Last quarter.
    const v = moonIllumination('2025-10-13');
    expect(v).toBeGreaterThan(0.3);
    expect(v).toBeLessThan(0.7);
  });
  it('the age stays between 0 and 29,6 days, far back too', () => {
    for (const d of ['1990-01-01', '2000-01-06', '2025-12-31', '2040-06-15']) {
      const a = moonAge(d);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(29.6);
    }
  });
});

describe('moonNote', () => {
  it('says something at full and at new moon', () => {
    expect(moonNote('2025-10-07')).toMatchObject({ phase: 'full', text: 'Volle maan, je ziet het pad meestal zonder lamp.' });
    expect(moonNote('2025-10-21')).toMatchObject({ phase: 'new', text: 'Nieuwe maan, het wordt echt donker; neem een goede lamp mee.' });
  });
  it('stays quiet at every other phase', () => {
    expect(moonNote('2025-10-13')).toBeUndefined();
    expect(moonNote('2025-10-28')).toBeUndefined();
  });
  it('a date that is not a date gives nothing', () => {
    expect(moonNote('morgen')).toBeUndefined();
  });
});

describe('eveningMoonNote', () => {
  it('only for an evening trek or a night outdoors', () => {
    expect(eveningMoonNote('2025-10-07', { endsAfterSunset: false, overnight: false })).toBeUndefined();
    expect(eveningMoonNote('2025-10-07', { endsAfterSunset: true, overnight: false })?.phase).toBe('full');
    expect(eveningMoonNote('2025-10-07', { endsAfterSunset: false, overnight: true })?.phase).toBe('full');
    expect(eveningMoonNote('2025-10-13', { endsAfterSunset: true, overnight: true })).toBeUndefined();
  });
});
