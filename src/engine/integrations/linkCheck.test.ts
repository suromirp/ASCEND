import { describe, expect, it } from 'vitest';
import { linkCheck, onlyKilometreLaps, secondsBetween, type LastRunSeen, type LinkCheckInput, type LinkRowId } from './linkCheck';
import { DEFAULT_WATCH_USE } from './watchUse';

const run: LastRunSeen = {
  day: '2026-12-20',
  timeSec: [0, 5, 10, 15],
  heartRate: [120, null, 130, 134],
  speedMs: [2, 2.4, 2.5, 2.5],
  laps: { status: 'ok', value: [{ distanceM: 500 }, { distanceM: 700 }, { distanceM: 300 }] },
};
const input = (over: Partial<LinkCheckInput> = {}): LinkCheckInput => ({
  brand: 'garmin',
  use: DEFAULT_WATCH_USE,
  sent: 3,
  activities: { status: 'ok', value: { count: 2, emptyStubs: 0 } },
  lastRun: { status: 'ok', value: run },
  wellness: { status: 'ok', value: { sleep: 5, restingHeartRate: 4, hrv: 4, hrvSdnn: 0, weight: 0 } },
  ...over,
});
const row = (id: LinkRowId, over: Partial<LinkCheckInput> = {}) => linkCheck(input(over)).find((r) => r.id === id);

describe('what came through, per link', () => {
  it('everything there: in the order of the way, and no word on weight', () => {
    const rows = linkCheck(input());
    expect(rows.map((r) => r.id)).toEqual(['send', 'activities', 'heartRate', 'pace', 'laps', 'sleep', 'restingHeartRate', 'hrv']);
    expect(rows.filter((r) => r.state !== 'ok').map((r) => r.id)).toEqual(['send']);
  });

  it('never claims that a workout is on the watch', () => {
    // The number comes from ASCEND's own record, so it proves nothing about the watch.
    expect(row('send')?.state).toBe('sent');
    expect(row('send')?.line).toContain('zie je alleen daar');
    expect(row('send', { sent: undefined })?.line).toContain('hierboven');
    expect(row('send', { sent: undefined })?.state).toBe('off');
    expect(row('send', { sendFailed: true })?.state).toBe('failed');
    expect(row('send', { sent: 0 })?.state).toBe('info');
  });

  it('HRV by the other formula is named and not counted as HRV', () => {
    const wellness = { status: 'ok' as const, value: { sleep: 1, restingHeartRate: 0, hrv: 0, hrvSdnn: 6, weight: 2 } };
    expect(row('hrv', { wellness })).toMatchObject({ state: 'info', line: '6 dagen met HRV volgens een andere formule. ASCEND leest die nog niet.' });
    expect(row('restingHeartRate', { wellness })?.state).toBe('missing');
    expect(row('weight', { wellness })?.state).toBe('info');
  });

  it('an Android watch: what comes through Health Connect is not called missing here, what came in with a gap is', () => {
    const none = { brand: 'android' as const, activities: { status: 'ok' as const, value: { count: 0, emptyStubs: 0 } }, lastRun: undefined, wellness: { status: 'ok' as const, value: { sleep: 0, restingHeartRate: 0, hrv: 0, hrvSdnn: 0, weight: 0 } } };
    expect(linkCheck(input(none)).map((r) => r.id)).toEqual(['send']);
    expect(row('heartRate', { brand: 'android', lastRun: { status: 'ok', value: { ...run, heartRate: undefined } } })?.state).toBe('missing');
    expect(row('activities', { brand: 'android' })?.state).toBe('ok');
  });

  it('empty activities point at Strava, no activity at intervals.icu itself', () => {
    expect(row('activities', { activities: { status: 'ok', value: { count: 0, emptyStubs: 4 } }, lastRun: undefined })?.line).toContain('Strava');
    expect(row('activities', { activities: { status: 'ok', value: { count: 0, emptyStubs: 0 } }, lastRun: undefined })?.line).not.toContain('Strava');
  });

  it('a request that failed is not the same as nothing there', () => {
    expect(row('sleep', { wellness: { status: 'failed' } })?.state).toBe('failed');
    expect(row('heartRate', { lastRun: { status: 'failed' } })?.state).toBe('failed');
    expect(row('laps', { lastRun: { status: 'ok', value: { ...run, laps: { status: 'failed' } } } })?.state).toBe('failed');
    expect(row('pace', { lastRun: { status: 'ok', value: { ...run, laps: { status: 'failed' } } } })?.state).toBe('ok');
  });

  it('what is switched off says so and asks nothing', () => {
    const rows = linkCheck(input({ use: { activities: false, details: false, sleep: false, restingHeartRate: false, hrv: false } }));
    expect(rows.map((r) => [r.id, r.state])).toEqual([['send', 'sent'], ['activities', 'off'], ['sleep', 'off'], ['restingHeartRate', 'off'], ['hrv', 'off']]);
  });

  it('a run without a heart rate series, and one without any series', () => {
    expect(row('heartRate', { lastRun: { status: 'ok', value: { ...run, heartRate: undefined } } })?.state).toBe('missing');
    expect(row('pace', { lastRun: { status: 'ok', value: { day: run.day, laps: run.laps } } })?.state).toBe('missing');
  });
});

describe('laps and points', () => {
  it('laps of a kilometre with a rest at the end are no blocks', () => {
    expect(onlyKilometreLaps([{ distanceM: 1000 }, { distanceM: 1004 }, { distanceM: 320 }])).toBe(true);
    expect(onlyKilometreLaps([{ distanceM: 1000 }, { distanceM: 400 }, { distanceM: 320 }])).toBe(false);
    // A run of 1 to 2 km has one whole kilometre.
    expect(onlyKilometreLaps([{ distanceM: 1000 }, { distanceM: 600 }])).toBe(true);
    expect(onlyKilometreLaps([{ distanceM: 1000 }, { distanceM: 4000 }])).toBe(false);
    expect(onlyKilometreLaps([{ distanceM: 1000 }])).toBe(false);
    expect(onlyKilometreLaps([{}, {}, {}])).toBe(false);
  });
  it('an ordinary run with laps of a kilometre is no fault, and only an Apple Watch hears of Sync laps', () => {
    const lastRun = { status: 'ok' as const, value: { ...run, laps: { status: 'ok' as const, value: [{ distanceM: 1000 }, { distanceM: 1000 }, { distanceM: 200 }] } } };
    expect(row('laps', { lastRun })?.state).toBe('info');
    expect(row('laps', { lastRun })?.line).not.toContain('Sync laps');
    expect(row('laps', { lastRun, brand: 'apple' })?.line).toContain('Sync laps');
  });
  it('a series without its own time is there, without a made-up pace of measuring', () => {
    const lastRun = { status: 'ok' as const, value: { ...run, timeSec: undefined } };
    expect(row('heartRate', { lastRun })).toMatchObject({ state: 'ok', line: 'De lijn is er. Hoe vaak er gemeten is, staat er niet bij.' });
  });
  it('counts the time between points that have a value', () => {
    expect(secondsBetween([0, 5, 10, 15], [120, null, 130, 134])).toBe(10);
    expect(secondsBetween([0, 1, 2], [1, 2, 3])).toBe(1);
    expect(secondsBetween([0, 1], [null, 3])).toBeUndefined();
    expect(secondsBetween([], [])).toBeUndefined();
  });
});
