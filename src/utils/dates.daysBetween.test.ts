import { describe, it, expect } from 'vitest';
import { addDays, daysBetween, isoWeekday, mondayOfWeek, parseISODate, toISODate } from './dates';

// Plain calculations without a cache: the functions that remember their result must give exactly the same, also for
// odd input.
function referenceAddDays(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}
function referenceWeekday(iso: string): number {
  const jsDay = parseISODate(iso).getDay();
  return jsDay === 0 ? 7 : jsDay;
}
function reference(fromIso: string, toIso: string): number {
  const a = parseISODate(fromIso).getTime();
  const b = parseISODate(toIso).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

const dates: string[] = [];
for (let y = 2025; y <= 2027; y++) {
  for (let m = 1; m <= 12; m++) {
    for (const d of [1, 15, 28, 29, 30, 31]) dates.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
}
// Around the change of the clock, the year 0000 the planner uses as "always", and input that is no date.
const odd = ['2026-03-28', '2026-03-29', '2026-03-30', '2026-10-24', '2026-10-25', '2026-10-26', '0000-01-01', '2026-02-30', '2026-13-01', '', 'geen datum', '2026-10-10T10:00:00Z', '2026-10'];

describe('remembering dates without a different outcome', () => {
  it('addDays and isoWeekday give the same as the old calculation, also a second time', () => {
    const all = [...dates, ...odd];
    for (let round = 0; round < 2; round++) {
      for (const iso of all) {
        for (const n of [0, -0, 1, -1, 6, -6, 7, 28, -52, 365, 0.5, Number.NaN]) expect(addDays(iso, n)).toBe(referenceAddDays(iso, n));
        expect(Object.is(isoWeekday(iso), referenceWeekday(iso))).toBe(true);
      }
    }
    expect(mondayOfWeek('2026-11-08')).toBe('2026-11-02');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
  });

  it('gives the same as the old calculation for every pair, also a second time', () => {
    const all = [...dates, ...odd];
    for (let round = 0; round < 2; round++) {
      for (const a of all) {
        for (const b of odd.concat(dates.slice(0, 40))) {
          expect(Object.is(daysBetween(a, b), reference(a, b))).toBe(true);
          expect(Object.is(daysBetween(b, a), reference(b, a))).toBe(true);
        }
      }
    }
  });

  it('counts an ordinary week, across the change to winter time', () => {
    expect(daysBetween('2026-10-19', '2026-10-26')).toBe(7);
    expect(daysBetween('2026-10-26', '2026-10-19')).toBe(-7);
    expect(daysBetween('2026-10-25', '2026-10-25')).toBe(0);
    expect(Number.isNaN(daysBetween('geen datum', '2026-10-25'))).toBe(true);
  });

  it('stays right when the memory gets full and starts over', () => {
    for (let i = 0; i < 25000; i++) {
      const iso = `${2000 + (i % 40)}-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`;
      daysBetween('2026-01-01', iso);
      addDays(iso, i % 97);
      isoWeekday(`${iso}x${i}`);
    }
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(30);
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(isoWeekday('2026-11-02')).toBe(1);
  });

  it('stays equal when the time zone changes between two calls', () => {
    const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
    const before = env.TZ;
    try {
      env.TZ = 'Europe/Amsterdam';
      const amsterdam = [daysBetween('2026-10-24', '2026-10-26'), daysBetween('2026-03-28', '2026-03-30'), daysBetween('2026-01-01', '2026-12-31')];
      expect(amsterdam).toEqual([2, 2, 364]);
      env.TZ = 'America/New_York';
      expect([daysBetween('2026-10-24', '2026-10-26'), daysBetween('2026-03-28', '2026-03-30'), daysBetween('2026-01-01', '2026-12-31')]).toEqual(amsterdam);
      expect(daysBetween('2026-10-31', '2026-11-02')).toBe(reference('2026-10-31', '2026-11-02'));
      env.TZ = 'Pacific/Auckland';
      expect(daysBetween('2026-04-04', '2026-04-06')).toBe(2);
      expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2);
      // Remembered in one extreme zone and compared in the other: a remembered local midnight would shift 25 hours
      // here and count a day too many.
      env.TZ = 'Pacific/Kiritimati';
      expect(daysBetween('2026-05-01', '2026-05-01')).toBe(0);
      env.TZ = 'Pacific/Pago_Pago';
      expect(daysBetween('2026-05-01', '2026-05-03')).toBe(2);
      expect(daysBetween('2026-05-03', '2026-05-01')).toBe(-2);
    } finally {
      if (before === undefined) delete env.TZ;
      else env.TZ = before;
    }
  });
});
