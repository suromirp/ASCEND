import { describe, expect, it } from 'vitest';
import type { GoalDetails, GoalKindId, TrainingGoal } from '../../models/goals';
import { goalRunway } from './goalRunway';
import { dayPackKg, trekDemand } from './trekDay';

const TREK: GoalDetails = { days: 5, distanceKm: 75, gainM: 3000, lossM: 3000, packKg: 12 };

describe('what a day of a trek asks', () => {
  it('follows each answer', () => {
    expect(trekDemand('trek_hut', TREK)).toEqual({ dayMinutes: 320, dayUp: 600, dayDown: 600, days: 5, hike: { minutes: 320, metres: 600, days: 5 }, covers: { minutes: true, metres: true } });
    expect(trekDemand('trek_hut', { ...TREK, days: 10 })!.hike).toEqual({ minutes: 160, metres: 300, days: 10 });
    expect(trekDemand('trek_hut', { ...TREK, distanceKm: 50 })!.hike.minutes).toBeLessThan(320);
    // Descending asks as much of a training hike as climbing, because it ends where it began.
    expect(trekDemand('trek_hut', { ...TREK, lossM: 4500 })!.hike.metres).toBe(900);
  });

  it('stays within a training hike, and says when that is less than the day', () => {
    const hard = trekDemand('trek_tent', { ...TREK, days: 4, distanceKm: 100, gainM: 8000, lossM: 8000 })!;
    expect(hard.hike).toEqual({ minutes: 360, metres: 1200, days: 4 });
    expect(hard.covers).toEqual({ minutes: false, metres: false });
    expect(trekDemand('trek_hut', { days: 3, distanceKm: 9, gainM: 0, lossM: 0 })!.hike).toEqual({ minutes: 90, metres: 50, days: 3 });
  });

  it('asks a part of one long day, and the whole of a short one', () => {
    expect(trekDemand('day_hike', { distanceKm: 10, gainM: 150, lossM: 150 })!.covers).toEqual({ minutes: true, metres: true });
    const long = trekDemand('day_hike', { distanceKm: 24, gainM: 1500, lossM: 1500 })!;
    expect(long.days).toBe(1);
    expect(long.hike.minutes).toBeLessThan(0.7 * long.dayMinutes);
    expect(long.hike.metres).toBeLessThan(0.7 * 1500);
    // Your own expected time goes before the norm.
    expect(trekDemand('mountaineering', { gainM: 1200, lossM: 1200, expectedMinutes: 720 })).toMatchObject({ dayMinutes: 720, days: 2, hike: { minutes: 360, metres: 600 } });
  });

  it('is unknown while the route is not filled in, and for another kind', () => {
    expect(trekDemand('trek_hut', { days: 5 })).toBeUndefined();
    expect(trekDemand('trek_hut', { distanceKm: 75, gainM: 3000, lossM: 3000 })).toBeUndefined();
    expect(trekDemand('run_race', { distanceKm: 10 })).toBeUndefined();
    expect(trekDemand('trek_hut', { days: Number.NaN, distanceKm: -3 })).toBeUndefined();
    // An empty field is not zero: without the climb or the descent there is no day to reckon with, unless you said how long it is.
    for (const half of [{}, { gainM: 5000 }, { lossM: 5000 }]) expect(trekDemand('trek_hut', { days: 5, distanceKm: 60, ...half })).toBeUndefined();
    expect(trekDemand('trek_hut', { days: 5, distanceKm: 60, gainM: 0, lossM: 0 })).toMatchObject({ dayUp: 0, hike: { minutes: 180, metres: 50 } });
    const own = trekDemand('day_hike', { distanceKm: 12, gainM: 900, expectedMinutes: 240 })!;
    expect([own.dayMinutes, own.dayUp, own.hike.metres]).toEqual([240, 0, trekDemand('day_hike', { distanceKm: 12, gainM: 900, lossM: 900, expectedMinutes: 240 })!.hike.metres]);
    expect(trekDemand('day_hike', { distanceKm: 12, expectedMinutes: 240 })!.hike.metres).toBeUndefined();
  });

  it('gives a day hike a day pack', () => {
    const goal = (kind: GoalKindId, details: GoalDetails) => ({ kind, details, requirements: [] }) as unknown as TrainingGoal;
    expect(dayPackKg(goal('day_hike', {}))).toBe(5);
    expect(dayPackKg(goal('day_hike', { packKg: 3 }))).toBe(3);
    expect(dayPackKg(goal('trek_hut', {}))).toBeUndefined();
  });
});

it('the time you need follows the route too', () => {
  const ask = (details: GoalDetails) => goalRunway({ kind: 'trek_hut', details, date: '2027-02-15', today: '2027-01-04', longest: { minutes: 120 } });
  expect(ask({ ...TREK, days: 10, distanceKm: 110 })).toBeUndefined();
  expect(ask({ ...TREK, distanceKm: 100, gainM: 5000, lossM: 5000 })?.needed).toBeGreaterThan(6);
});
