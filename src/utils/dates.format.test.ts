import { describe, it, expect, afterEach, vi } from 'vitest';
import { formatDateNL, formatDayMonthNL, formatHoursMinutesNL, formatShortDateNL, formatShortDayNL, formatWeekdayDateNL, formatWeekdayDayMonthNL } from './dates';

describe('date with or without year', () => {
  afterEach(() => vi.useRealTimers());

  it('names the year only outside the current year, long and short', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-23T08:00:00'));
    expect(formatDateNL('2026-12-14')).toBe('14 december');
    expect(formatDateNL('2027-02-08')).toBe('8 februari 2027');
    expect(formatShortDayNL('2026-12-14')).toBe('ma 14 dec');
    expect(formatShortDayNL('2027-02-08')).toBe('ma 8 feb 2027');
  });
});

describe('formatHoursMinutesNL', () => {
  it('shows minutes, whole hours and hours with minutes', () => {
    expect(formatHoursMinutesNL(45)).toBe('45 min');
    expect(formatHoursMinutesNL(60)).toBe('1 uur');
    expect(formatHoursMinutesNL(68)).toBe('1 uur 8 min');
    expect(formatHoursMinutesNL(385)).toBe('6 uur 25 min');
  });
  it('rounds to whole minutes and lets nothing go below zero', () => {
    expect(formatHoursMinutesNL(119.6)).toBe('2 uur');
    expect(formatHoursMinutesNL(0)).toBe('0 min');
    expect(formatHoursMinutesNL(-5)).toBe('0 min');
  });
});

describe('short date', () => {
  afterEach(() => vi.useRealTimers());

  it('day and month, the year only if it is another year than that of today', () => {
    expect(formatShortDateNL('2026-10-05', '2026-10-24')).toBe('5 okt');
    expect(formatShortDateNL('2025-12-31', '2026-10-24')).toBe('31 dec 2025');
  });
  it('without year, also when it is another year', () => {
    expect(formatDayMonthNL('2027-03-01')).toBe('1 mrt');
    expect(formatWeekdayDayMonthNL('2026-10-24')).toBe('za 24 okt');
    expect(formatWeekdayDayMonthNL('2027-03-01')).toBe('ma 1 mrt');
  });
  it('with weekday and the month in full', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-24T12:00:00'));
    expect(formatWeekdayDateNL('2026-11-03')).toBe('di 3 november');
    expect(formatWeekdayDateNL('2027-02-08')).toBe('ma 8 februari 2027');
  });
});
