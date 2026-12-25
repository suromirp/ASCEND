import { describe, expect, it } from 'vitest';
import type { SweatEntry } from '../../models/sweat';
import { basisLabel, defaultSweatRate, entryRate, entryResultLine, mergeSweatEntries, isSweatLog, sweatActivityOfLog, sweatLossMl, sweatRateAt, usableSweatEntries, weighedCount, weighedDate } from './sweat';

const entry = (over: Partial<SweatEntry> & { id: string }): SweatEntry => ({
  logId: `log-${over.id}`,
  date: '2026-06-01',
  activity: 'walk',
  durationMinutes: 120,
  updatedAt: '2026-06-01T10:00:00.000Z',
  ...over,
});

describe('sweatLossMl', () => {
  it('is the weight difference in ml', () => {
    expect(sweatLossMl({ weightBeforeKg: 80, weightAfterKg: 79.2 })).toBe(800);
  });
  it('adds what you drank and subtracts what you peed', () => {
    expect(sweatLossMl({ weightBeforeKg: 80, weightAfterKg: 79.5, drankMl: 600, peeMl: 200 })).toBe(900);
  });
  it('is unknown without both weighings', () => {
    expect(sweatLossMl({ weightBeforeKg: 80 })).toBeUndefined();
    expect(sweatLossMl({ weightAfterKg: 80 })).toBeUndefined();
  });
});

describe('entryRate', () => {
  it('converts the loss to ml per hour', () => {
    expect(entryRate(entry({ id: 'a', durationMinutes: 56, weightBeforeKg: 80, weightAfterKg: 79.1 }))).toEqual({ mlPerHour: 964, source: 'weighed' });
  });
  it('skips a measurement that is too short', () => {
    expect(entryRate(entry({ id: 'a', durationMinutes: 20, weightBeforeKg: 80, weightAfterKg: 79.5 }))).toBeUndefined();
  });
  it('skips a weight gain and an impossible rate', () => {
    expect(entryRate(entry({ id: 'a', weightBeforeKg: 80, weightAfterKg: 80.4 }))).toBeUndefined();
    expect(entryRate(entry({ id: 'b', durationMinutes: 60, weightBeforeKg: 80, weightAfterKg: 74 }))).toBeUndefined();
  });
  it('falls back to the estimate of the watch, but a weighing goes first', () => {
    expect(entryRate(entry({ id: 'a', durationMinutes: 56, watchMl: 924 }))).toEqual({ mlPerHour: 990, source: 'watch' });
    expect(entryRate(entry({ id: 'b', durationMinutes: 60, watchMl: 2000, weightBeforeKg: 80, weightAfterKg: 79 }))?.source).toBe('weighed');
  });
  it('says the result in a sentence', () => {
    expect(entryResultLine(entry({ id: 'a', durationMinutes: 60, weightBeforeKg: 80, weightAfterKg: 79.2 }))).toBe('Gewogen: ongeveer 800 ml verloren, 800 ml per uur.');
    expect(entryResultLine(entry({ id: 'b', durationMinutes: 60 }))).toBeUndefined();
  });
});

describe('sweatRateAt: the fallback without measurements', () => {
  it('gives the default from general figures, marked as not measured yet', () => {
    expect(sweatRateAt(undefined, 20)).toEqual({ mlPerHour: 900, basis: 'default', count: 0, tempC: 20 });
    expect(sweatRateAt([], 20).basis).toBe('default');
  });
  it('the default line runs from 500 to 1.250 and stays in between', () => {
    expect(defaultSweatRate(0)).toBe(500);
    expect(defaultSweatRate(10)).toBe(500);
    expect(defaultSweatRate(30)).toBe(1250);
    expect(defaultSweatRate(40)).toBe(1250);
    expect(defaultSweatRate(15)).toBe(700);
  });
  it('the default stays within the general figures: 1,0 to 1,5 litres per hour in the heat', () => {
    expect(defaultSweatRate(28)).toBeGreaterThanOrEqual(1000);
    expect(defaultSweatRate(30)).toBeLessThanOrEqual(1500);
    // Walking with a pack: 60% of the line.
    expect(defaultSweatRate(20, 'walk')).toBe(550);
    expect(defaultSweatRate(30, 'walk')).toBe(750);
    expect(sweatRateAt(undefined, 20, 'walk').mlPerHour).toBe(550);
  });
  it('calls the default not measured yet, from general figures, without the word careful', () => {
    const label = basisLabel(sweatRateAt([], 20));
    expect(label).toBe('nog niet gemeten, naar algemene cijfers');
    expect(label).not.toMatch(/voorzichtig/i);
  });
  it('a measurement without usable numbers does not count as a measurement', () => {
    expect(sweatRateAt([entry({ id: 'a', durationMinutes: 10, weightBeforeKg: 80, weightAfterKg: 79 })], 20).basis).toBe('default');
  });
});

describe('sweatRateAt: from your own measurements', () => {
  const at = (id: string, tempC: number, lossKg: number, extra: Partial<SweatEntry> = {}) =>
    entry({ id, tempC, weightBeforeKg: 80, weightAfterKg: 80 - lossKg, durationMinutes: 120, ...extra });

  it('takes the average of the measurements near the temperature', () => {
    const r = sweatRateAt([at('a', 21, 1.2), at('b', 23, 1.6), at('c', 10, 0.6)].slice(0, 2), 22);
    expect(r).toMatchObject({ mlPerHour: 700, basis: 'measured', count: 2 });
  });
  it('draws a line when the measurements are far enough apart', () => {
    // 10 degrees 400, 20 degrees 800, 30 degrees 1,200 ml per hour.
    const list = [at('a', 10, 0.8), at('b', 20, 1.6), at('c', 30, 2.4)];
    expect(sweatRateAt(list, 25).mlPerHour).toBe(1000);
    expect(sweatRateAt(list, 15).mlPerHour).toBe(600);
  });
  it('shifts a measurement at another temperature along with your ratio to the default', () => {
    // 13 degrees and well above the default: the ratio moves along to a warm day.
    const r = sweatRateAt([at('a', 13, 1.93)], 28);
    expect(r.basis).toBe('measured');
    expect(r.mlPerHour).toBeGreaterThan(defaultSweatRate(28));
  });
  it('without a temperature takes the average of the measurements', () => {
    const r = sweatRateAt([entry({ id: 'a', weightBeforeKg: 80, weightAfterKg: 79 }), entry({ id: 'b', weightBeforeKg: 80, weightAfterKg: 78.6 })], 22);
    expect(r).toMatchObject({ mlPerHour: 600, basis: 'measured', count: 2 });
  });
  it('lets a walk go first for a walk and otherwise falls back to all measurements', () => {
    const run = at('r', 20, 3, { activity: 'run' });
    const walk = at('w', 20, 1.2, { activity: 'walk' });
    expect(sweatRateAt([run, walk], 20, 'walk').mlPerHour).toBe(600);
    expect(sweatRateAt([run], 20, 'walk').basis).toBe('measured');
  });
  it('an own weighing always goes before the estimate of the watch', () => {
    const watch = entry({ id: 'h', tempC: 20, watchMl: 2400 });
    const own = at('o', 20, 1.2);
    expect(sweatRateAt([watch, own], 20)).toMatchObject({ mlPerHour: 600, basis: 'measured' });
    expect(sweatRateAt([watch], 20)).toMatchObject({ mlPerHour: 1200, basis: 'watch' });
  });
});

describe('weighedCount and weighedDate', () => {
  const list = [
    entry({ id: 'a', date: '2026-06-10', weightBeforeKg: 80, weightAfterKg: 79 }),
    entry({ id: 'b', date: '2026-06-01', watchMl: 900 }),
    entry({ id: 'c', date: '2026-06-03', weightBeforeKg: 80, weightAfterKg: 79.3 }),
  ];
  it('counts only own weighings', () => {
    expect(weighedCount(list)).toBe(2);
    expect(weighedCount(undefined)).toBe(0);
  });
  it('gives the date of the n-th weighing, from old to new', () => {
    expect(weighedDate(list, 2)).toBe('2026-06-10');
    expect(weighedDate(list, 3)).toBeUndefined();
  });
});

describe('mergeSweatEntries', () => {
  const a = entry({ id: 'a', logId: 'l1', watchMl: 900 });
  const b = entry({ id: 'b', logId: 'l2', watchMl: 800, date: '2026-06-05' });
  it('merges per training and the device wins', () => {
    const device = { ...a, watchMl: 1000 };
    const merged = mergeSweatEntries([device], [a, b]);
    expect(merged?.map((e) => e.id)).toEqual(['a', 'b']);
    expect(merged?.find((e) => e.id === 'a')?.watchMl).toBe(1000);
  });
  it('the device wins per training, also when the measurement from the back-up is newer', () => {
    const newer = entry({ id: 'x', logId: 'l1', watchMl: 700, updatedAt: '2026-07-01T00:00:00.000Z' });
    const merged = mergeSweatEntries([a], [newer]);
    expect(merged).toHaveLength(1);
    expect(merged?.[0].id).toBe('a');
  });
  it('of two measurements from the back-up for one training keeps the newest', () => {
    const newer = entry({ id: 'x', logId: 'l9', watchMl: 700, updatedAt: '2026-07-01T00:00:00.000Z' });
    const older = entry({ id: 'y', logId: 'l9', watchMl: 600, updatedAt: '2026-06-01T00:00:00.000Z' });
    expect(mergeSweatEntries(undefined, [older, newer])?.map((e) => e.id)).toEqual(['x']);
  });
  it('brings back a measurement you cleared here and leaves nothing when both are empty', () => {
    expect(mergeSweatEntries([], [a])).toHaveLength(1);
    expect(mergeSweatEntries(undefined, undefined)).toBeUndefined();
  });
});

describe('usableSweatEntries', () => {
  const e = entry({ id: 'a', logId: 'l1', durationMinutes: 120, weightBeforeKg: 80, weightAfterKg: 78 });
  it('calculates with the duration from the log itself, and with the stored duration as fallback', () => {
    expect(usableSweatEntries([e], [{ id: 'l1', durationMinutes: 60 }])[0].durationMinutes).toBe(60);
    expect(entryRate(usableSweatEntries([e], [{ id: 'l1', durationMinutes: 60 }])[0])?.mlPerHour).toBe(2000);
    expect(usableSweatEntries([e], [{ id: 'l1', durationMinutes: 0 }])[0].durationMinutes).toBe(120);
  });
  it('skips measurements of a training that no longer exists, without clearing them', () => {
    const list = [e];
    expect(usableSweatEntries(list, [{ id: 'l2', durationMinutes: 60 }])).toEqual([]);
    expect(usableSweatEntries(list, undefined)).toEqual([]);
    expect(list).toHaveLength(1);
  });
  it('the task and the rate count only measurements of existing trainings', () => {
    const two = [e, entry({ id: 'b', logId: 'l2', date: '2026-06-02', weightBeforeKg: 80, weightAfterKg: 78.5 })];
    expect(weighedCount(usableSweatEntries(two, [{ id: 'l1', durationMinutes: 120 }, { id: 'l2', durationMinutes: 120 }]))).toBe(2);
    expect(weighedCount(usableSweatEntries(two, [{ id: 'l1', durationMinutes: 120 }]))).toBe(1);
  });
});

describe('which trainings get a sweat measurement', () => {
  const base = { type: 'adventure' as const };
  it('a run, walk and trek do', () => {
    expect(sweatActivityOfLog({ type: 'cardio' })).toBe('run');
    expect(sweatActivityOfLog({ type: 'hiking' })).toBe('walk');
    expect(isSweatLog(base)).toBe(true);
    expect(sweatActivityOfLog(base)).toBe('walk');
  });
  it('a mountain trek without a modality does get the row Zweetverlies', () => {
    expect(isSweatLog({ type: 'adventure', outdoorData: { durationMinutes: 300, source: 'manual' } })).toBe(true);
  });
  it('a bike tour as an adventure and strength do not', () => {
    expect(isSweatLog({ type: 'adventure', sport: 'cycling' })).toBe(false);
    expect(isSweatLog({ type: 'adventure', outdoorData: { durationMinutes: 120, modality: 'bike_outdoor', source: 'manual' } })).toBe(false);
    expect(isSweatLog({ type: 'strength' })).toBe(false);
  });
});
