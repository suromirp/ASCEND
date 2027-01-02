import { describe, expect, it } from 'vitest';
import { ageMax, birthYearFits, shownHeartRate } from './ageMax';
import { heartHead } from './heartSheet';

const TODAY = '2026-06-15';

describe('a first maximum from the year of birth', () => {
  it('is an estimate beside an empty field, and says so', () => {
    expect(ageMax({ birthYear: 1986 }, TODAY)).toBe(180);
    expect(shownHeartRate({ birthYear: 1986 }, TODAY)).toEqual({ hr: { maxHr: 180 }, estimated: true });
    const head = heartHead({}, undefined, 180);
    expect([head.title, head.lead]).toEqual(['Je maximum ligt rond 180', expect.stringContaining('schatting')]);
  });
  it('gives way to any number: your own, of your runs, or a threshold for the zones', () => {
    const own = { maxHr: 191 };
    expect(ageMax({ birthYear: 1986, heartRate: own }, TODAY)).toBeUndefined();
    expect(shownHeartRate({ birthYear: 1986, heartRate: own }, TODAY)).toEqual({ hr: own, estimated: false });
    expect(shownHeartRate({ birthYear: 1986, heartRate: { lthr: 165 } }, TODAY)).toEqual({ hr: { lthr: 165 }, estimated: false });
    expect(ageMax({ birthYear: 1986, heartRate: { lthr: 185 } }, TODAY)).toBeUndefined();
    expect(ageMax({ birthYear: 1986, ownMaxHr: 'off' }, TODAY)).toBeUndefined();
  });
  it('a year that cannot be right gives nothing', () => {
    for (const year of [undefined, '1986', 1986.5, 1900, 2026, NaN]) expect([birthYearFits(year, TODAY), ageMax({ birthYear: year }, TODAY)]).toEqual([false, undefined]);
  });
});
