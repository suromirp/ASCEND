import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { evenStreams, raceRun, testRun } from '../../test/fixtures/thresholdRuns';
import { raceEfforts, racesRun } from './raceEffort';

// Everything is made up. The race lies five weeks after a test of 5 km in 25 minutes.
const DAY = '2026-11-08';
const TEST = testRun('t', '2026-10-04', 175);
const opts = { ask: false };
type Hr = Parameters<typeof evenStreams>[2];
const effort = (race: SessionLog, hr: Hr = () => 170, streamOver: Parameters<typeof evenStreams>[3] = {}, logs: SessionLog[] = [TEST]) => {
  const c = race.cardioData!;
  const streams = new Map([[race.id, evenStreams(Math.round(c.durationMinutes! * 60), c.distanceKm!, hr, streamOver)]]);
  return raceEfforts([...logs, race], opts, { streams })[0];
};

describe('a race for the threshold: how long', () => {
  // The pace of the test at every length, so that only the time decides.
  const lasting = (sec: number) => effort(raceRun('r', DAY, { sec, km: Math.round((sec / 312) * 100) / 100 }));

  it('counts from 24:00 up to 70:00', () => {
    expect(lasting(23 * 60 + 59)).toBeUndefined();
    expect(lasting(24 * 60)).toBeDefined();
    expect(lasting(70 * 60)).toBeDefined();
    expect(lasting(70 * 60 + 1)).toBeUndefined();
  });

  it('takes the last 20 minutes up to 40:00, and minute 20 to 40 when it lasts longer', () => {
    // 180 in the last 20 minutes, 160 before.
    const end = (sec: number): Hr => (t) => (t >= sec - 1200 ? 180 : 160);
    expect(effort(raceRun('r', DAY, { sec: 2400, km: 7.7 }), end(2400)).estimate).toMatchObject({ lthr: 176, low: 171, high: 181 });
    // 170 from minute 20 to 40, a rushed start and a sprint around it.
    const middle: Hr = (t) => (t >= 1200 && t < 2400 ? 170 : 185);
    expect(effort(raceRun('r', DAY), middle).estimate).toMatchObject({ lthr: 167, low: 161, high: 173 });
    expect(effort(raceRun('r', DAY, { sec: 2401, km: 7.7 }), (t) => (t >= 1200 && t < 2400 ? 170 : 150)).estimate.lthr).toBe(167);
  });
});

describe('a race for the threshold: flat out or not', () => {
  it('is proven with a high effort of your own, on a flat course, and as fast as your test predicts', () => {
    expect(effort(raceRun('r', DAY))).toMatchObject({ hard: true, proven: true });
  });

  it('without that effort, or with one the app filled in, it can only raise', () => {
    expect(effort(raceRun('r', DAY, { rpe: 7 }))).toMatchObject({ hard: false, proven: false });
    expect(effort(raceRun('r', DAY, { rpe: undefined }))).toMatchObject({ hard: false, proven: false });
    expect(effort(raceRun('r', DAY, { extra: { rpeAssumed: true } }))).toMatchObject({ hard: false, proven: false });
  });

  it('clearly slower than the test predicts, or without a test of the last year, it can only raise', () => {
    // The test predicts 52:07 for 10 km; 3.5 percent more is 53:57.
    expect(effort(raceRun('r', DAY, { sec: 3230 })).proven).toBe(true);
    expect(effort(raceRun('r', DAY, { sec: 3245 }))).toMatchObject({ hard: true, proven: false });
    expect(effort(raceRun('r', DAY), undefined, {}, [])).toMatchObject({ hard: true, proven: false });
    expect(effort(raceRun('r', DAY), undefined, {}, [testRun('old', '2025-11-07', 175)])).toMatchObject({ hard: true, proven: false });
  });

  it('a hilly race can only raise, and a hot one says nothing', () => {
    expect(effort(raceRun('r', DAY, { climbM: 199 })).hard).toBe(true);
    expect(effort(raceRun('r', DAY, { climbM: 200 }))).toMatchObject({ hard: false, proven: false });
    expect(effort(raceRun('r', DAY, { tempC: 24 }))).toBeDefined();
    expect(effort(raceRun('r', DAY, { tempC: 25 }))).toBeUndefined();
  });

  it('with an unknown climb or temperature it can only raise', () => {
    expect(effort(raceRun('r', DAY, { climbM: null }))).toMatchObject({ hard: true, proven: false });
    expect(effort(raceRun('r', DAY, { tempC: null }))).toMatchObject({ hard: true, proven: false });
  });
});

describe('a race for the threshold: the strap', () => {
  const long = raceRun('r', DAY, { strap: false });
  // A heartbeat every 353 ms is 170 a minute.
  const beats = (sec: number) => Array.from({ length: Math.round((sec * 1000) / 353) }, () => 353);

  it('does not count at the wrist, does with the balance of the feet or with the time between heartbeats', () => {
    expect(effort(long, undefined, { strap: false })).toBeUndefined();
    expect(effort(long)!.estimate.strap).toBe('seen');
    expect(effort(long, undefined, { strap: false, rrMs: beats(3120) })!.estimate.strap).toBe('seen');
    expect(effort(long, undefined, { strap: false, rrMs: beats(2700) })).toBeUndefined();
  });

  it('counts when you said you wore it, and not without a series', () => {
    const streams = new Map([['r', evenStreams(3120, 10, () => 170, { strap: false })]]);
    expect(raceEfforts([TEST, long], opts, { streams, strapWorn: ['r'] })[0].estimate.strap).toBe('said');
    expect(raceEfforts([TEST, raceRun('r', DAY)], opts)).toEqual([]);
  });
});

describe('what a race is', () => {
  it('a run on the plan as a race, never an ordinary run or a test', () => {
    const plain = raceRun('p', DAY, { templateId: 'tpl_easy_run' });
    expect(racesRun([TEST, plain, raceRun('r', DAY)], opts).map((r) => r.log.id)).toEqual(['r']);
  });
});
