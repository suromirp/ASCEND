import { describe, expect, it } from 'vitest';
import type { RecoveryMetric } from '../../models/metrics';
import { addDays } from '../../utils/dates';
import { ignoredNightDates } from './shortNight';
import { resolveSleepNeed, sleepPattern, sleepPatternOn, sleepPatternSentence, sleepPatternWarn, shortSleepNow, sleepRowValue, SLEEP_INFO } from './sleepPattern';

// All numbers are made up.
const TODAY = '2026-12-14';
const night = (date: string, sleepMinutes: number | undefined, id = `intervals.icu:${date}`): RecoveryMetric => ({ id, date, sleepMinutes, source: 'garmin' } as RecoveryMetric);
// `minutes[0]` is today, then every day further back.
const nights = (minutes: (number | undefined)[]): RecoveryMetric[] => minutes.map((m, i) => night(addDays(TODAY, -i), m));
const same = (n: number, minutes: number) => Array.from({ length: n }, () => minutes);

describe('sleepPattern', () => {
  it('says too little data below 10 measured nights of the 14', () => {
    const p = sleepPattern({ metrics: nights(same(9, 300)), today: TODAY });
    expect(p.state).toBe('few');
    expect(p.nights).toBe(9);
    expect(p.averageMinutes).toBeUndefined();
    expect(sleepPatternSentence(p)).toBe('Nog te weinig nachten van je horloge om een patroon te zien.');
    expect(sleepRowValue(p)).toBe('nog te weinig nachten');
  });

  it('says that the watch passes nothing on without a single night', () => {
    const p = sleepPattern({ metrics: [], today: TODAY });
    expect(p.state).toBe('none');
    expect(sleepPatternSentence(p)).toBe('Je horloge geeft geen slaap door, dus hier staat niets.');
    expect(sleepRowValue(p)).toBeUndefined();
    // A morning without sleep (only a resting heart rate) is no night either.
    expect(sleepPattern({ metrics: [{ id: 'x', date: TODAY, restingHeartRate: 50, source: 'garmin' } as RecoveryMetric], today: TODAY }).state).toBe('none');
  });

  it('old nights outside the window count as too little, not as nothing', () => {
    expect(sleepPattern({ metrics: [night(addDays(TODAY, -40), 420)], today: TODAY }).state).toBe('few');
  });

  it('is enough with an average on or above your limit', () => {
    const p = sleepPattern({ metrics: nights(same(14, 440)), today: TODAY });
    expect(p.state).toBe('enough');
    expect(p.averageMinutes).toBe(440);
    expect(sleepPatternSentence(p)).toBe('De laatste twee weken sliep je gemiddeld 7 u 20.');
    expect(sleepPatternWarn(p)).toBe(false);
    expect(sleepRowValue(p)).toBe('gemiddeld 7 u 20 in twee weken');
  });

  it('stays short with a low own average: the limit is fixed, never your own 28 days', () => {
    // With weeks of 5 hours 45 the own average is that too, and then no single night is off.
    const p = sleepPattern({ metrics: nights(same(14, 345)), today: TODAY });
    expect(p.state).toBe('short');
    expect(sleepPatternWarn(p)).toBe(true);
    expect(sleepPatternSentence(p)).toBe('De laatste twee weken sliep je gemiddeld 5 u 45, en 14 nachten onder 6 uur.');
  });

  it('is short with 4 or more nights below 6 hours in the last 7, also with an average above the limit', () => {
    // 4 short nights of 5.5 hours in the last week and the rest 9 hours: the average is well above 7 hours.
    const list = [330, 330, 330, 330, 540, 540, 540, ...same(7, 540)];
    const p = sleepPattern({ metrics: nights(list), today: TODAY });
    expect(p.averageMinutes).toBeGreaterThanOrEqual(420);
    expect(p.shortInLastWeek).toBe(4);
    expect(p.state).toBe('short');
    // Three is not enough.
    expect(sleepPattern({ metrics: nights([330, 330, 330, 540, 540, 540, 540, ...same(7, 540)]), today: TODAY }).state).toBe('enough');
    // Four short nights of almost two weeks ago do not count for the last week.
    expect(sleepPattern({ metrics: nights([540, 540, 540, 540, 540, 540, 540, 330, 330, 330, 330, 540, 540, 540]), today: TODAY }).state).toBe('enough');
  });

  it('does not count a night you called Niet goed gemeten, not as a measured night either', () => {
    const metrics = nights(same(14, 440));
    metrics[2] = night(addDays(TODAY, -2), 120);
    const judgments = [{ date: addDays(TODAY, -2), verdict: 'niet_goed' as const, minutes: 120 }];
    const ignored = ignoredNightDates(judgments, metrics);
    const p = sleepPattern({ metrics, today: TODAY, ignored });
    expect(p.nights).toBe(13);
    expect(p.averageMinutes).toBe(440);
    expect(p.days.find((d) => d.date === addDays(TODAY, -2))?.minutes).toBeUndefined();
    // Without the verdict that night pulls the average down.
    expect(sleepPattern({ metrics, today: TODAY }).averageMinutes).toBeLessThan(440);
  });

  it('counts two sources on the same day once, the first source in the fixed order', () => {
    const metrics = [night(TODAY, 100, `health-connect:${TODAY}`), night(addDays(TODAY, -1), 100, `import:${addDays(TODAY, -1)}`), ...nights(same(14, 440))];
    const p = sleepPattern({ metrics, today: TODAY });
    expect(p.nights).toBe(14);
    expect(p.averageMinutes).toBe(440);
  });

  it('uses your limit from the setting and knows only 7 u and 6 u 30', () => {
    const list = nights(same(14, 400));
    expect(sleepPattern({ metrics: list, today: TODAY, needMinutes: 420 }).state).toBe('short');
    expect(sleepPattern({ metrics: list, today: TODAY, needMinutes: 390 }).state).toBe('enough');
    expect(resolveSleepNeed(390)).toBe(390);
    expect(resolveSleepNeed(420)).toBe(420);
    expect(resolveSleepNeed(360)).toBe(420);
    expect(resolveSleepNeed('zes')).toBe(420);
    expect(resolveSleepNeed(undefined)).toBe(420);
  });

  it('ignores nonsense in the minutes', () => {
    const p = sleepPattern({ metrics: nights([...same(10, 440), 0, -5, Number.NaN, 5000]), today: TODAY });
    expect(p.nights).toBe(10);
  });

  it('is on by default and only goes off with an explicit no', () => {
    expect(sleepPatternOn(undefined)).toBe(true);
    expect(sleepPatternOn({})).toBe(true);
    expect(sleepPatternOn({ sleepPattern: false })).toBe(false);
  });

  it('says nothing in any text about phases, a score, a cause or a dash', () => {
    const texts = [
      ...SLEEP_INFO,
      sleepPatternSentence(sleepPattern({ metrics: nights(same(14, 345)), today: TODAY })),
      sleepPatternSentence(sleepPattern({ metrics: nights(same(14, 440)), today: TODAY })),
      sleepPatternSentence(sleepPattern({ metrics: [], today: TODAY })),
    ].join(' ');
    expect(texts).not.toMatch(/[–—]/);
    expect(texts).not.toMatch(/alcohol|wiet|stress|score van|diepe slaap|rem/i);
  });

  it('shortSleepNow: short pattern or a short night in the last two, not with a Niet goed gemeten night', () => {
    expect(shortSleepNow(undefined)).toBe(false);
    expect(shortSleepNow(sleepPattern({ metrics: nights(same(14, 345)), today: TODAY }))).toBe(true);
    // Enough on average, but 5.5 hours yesterday.
    expect(shortSleepNow(sleepPattern({ metrics: nights([540, 330, ...same(12, 540)]), today: TODAY }))).toBe(true);
    // A short night further back than the last two no longer counts.
    expect(shortSleepNow(sleepPattern({ metrics: nights([540, 540, 330, ...same(11, 540)]), today: TODAY }))).toBe(false);
    // That short night was called badly measured, so it is left out.
    const m = nights([540, 330, ...same(12, 540)]);
    const ignored = ignoredNightDates([{ date: addDays(TODAY, -1), verdict: 'niet_goed' as const, minutes: 330 }], m);
    expect(shortSleepNow(sleepPattern({ metrics: m, today: TODAY, ignored }))).toBe(false);
    // Too little data, but 5 hours today: silent then too.
    expect(shortSleepNow(sleepPattern({ metrics: nights([300, 480]), today: TODAY }))).toBe(true);
  });
});
