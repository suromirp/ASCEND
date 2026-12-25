import { describe, it, expect } from 'vitest';
import type { StreamSet } from '../../models/activityDetail';
import type { HeightCheck } from '../../models/heightCheck';
import type { SessionLog } from '../../models/training';
import { ascentMargin, heightCheckFrom, heightPairs, learnedShare, profileMapLine, readHeightCheck, trackForHeights, CALIBRATION_PAIRS, type HeightPair } from './heightCalibration';
import { migrateLogHeightCheck } from '../../storage/core/migrationsLogDetail';

// A made-up 3 km run north, one point per second at 3 m/s.
function set(withPosition = true): StreamSet {
  const n = 1000;
  const timeSec = Array.from({ length: n }, (_, i) => i);
  const distanceM = timeSec.map((t) => t * 3);
  const lat = distanceM.map((d) => 52 + d / 111_320);
  const lon = distanceM.map(() => 5);
  return { timeSec, distanceM, ...(withPosition ? { position: { lat, lon } } : {}) } as StreamSet;
}

const check = (over: Partial<HeightCheck> = {}): HeightCheck => ({ version: 1, source: 'mapterhorn', kind: 'lidar', wholeKm: 3, wholeMinutes: 17, builtAt: '2026-11-29T10:00:00Z', watchGainM: 110, modelGainM: 100, ...over });
const log = (date: string, c?: HeightCheck): Pick<SessionLog, 'heightCheck' | 'trim' | 'completedDate' | 'durationMinutes' | 'cardioData' | 'outdoorData'> =>
  ({ completedDate: date, durationMinutes: 17, cardioData: { distanceKm: 3, durationMinutes: 17 }, ...(c ? { heightCheck: c } : {}) }) as never;

describe('trackForHeights', () => {
  it('puts a point every 25 m along the track, with the distance', () => {
    const t = trackForHeights(set());
    expect(t).toBeDefined();
    expect(t!.distM[1]).toBe(25);
    expect(t!.points.length).toBe(t!.distM.length);
    expect(t!.points[40].lat).toBeCloseTo(52 + 1000 / 111_320, 6);
  });
  it('without positions or too short: nothing', () => {
    expect(trackForHeights(set(false))).toBeUndefined();
    const short = set();
    short.timeSec = short.timeSec.slice(0, 200);
    expect(trackForHeights(short)).toBeUndefined();
  });
});

describe('heightCheckFrom', () => {
  it('counts the map with the counter of a loop and reads the line at the distances of the run', () => {
    const distM = Array.from({ length: 121 }, (_, i) => i * 25);
    // A 30 m hill up and down.
    const points = distM.map((d) => ({ lat: 52, lon: 5, ele: 10 + 30 * Math.sin((Math.PI * d) / 3000) }));
    const c = heightCheckFrom({ points, distM, height: { source: 'mapterhorn', kind: 'lidar' }, watchGainM: 33, wholeKm: 3, wholeMinutes: 17, builtAt: 'x', lineDistM: [0, 1500, 3000] });
    expect(c?.modelGainM).toBeGreaterThan(25);
    expect(c?.modelGainM).toBeLessThanOrEqual(30);
    expect(c?.watchGainM).toBe(33);
    expect(c?.line).toEqual([10, 40, 10]);
  });
  it('a map with gaps gives no pair', () => {
    const distM = [0, 25, 50, 75];
    const points = distM.map((_, i) => ({ lat: 52, lon: 5, ...(i % 2 ? {} : { ele: 5 }) }));
    expect(heightCheckFrom({ points, distM, height: { source: 'mapterhorn', kind: 'lidar' }, watchGainM: 10, wholeKm: 1, wholeMinutes: 5, builtAt: 'x' })).toBeUndefined();
  });
});

describe('the margin', () => {
  it('without pairs the fixed margin: Lidar 10 percent, a 30 m model 20 percent, with a floor', () => {
    expect(ascentMargin(240, 'lidar', [])).toEqual({ marginM: 25, pairs: 0 });
    expect(ascentMargin(240, 'model30', [])).toEqual({ marginM: 50, pairs: 0 });
    expect(ascentMargin(60, 'lidar', [])?.marginM).toBe(10);
    // The route planner's height as a 30 m model, without own calibration.
    expect(ascentMargin(240, undefined, [{ kind: 'lidar', ratio: 1, date: 'x' }])).toEqual({ marginM: 50, pairs: 0 });
  });
  it('almost flat: no margin', () => {
    expect(ascentMargin(30, 'lidar', [])).toBeUndefined();
  });
  it('from five pairs your own deviation slides in slowly, never below 5 percent', () => {
    const exact = (n: number): HeightPair[] => Array.from({ length: n }, (_, i) => ({ kind: 'lidar', ratio: 1, date: `2026-11-${10 + i}` }));
    expect(ascentMargin(400, 'lidar', exact(4))?.marginM).toBe(40);
    const five = ascentMargin(400, 'lidar', exact(CALIBRATION_PAIRS))!.marginM;
    expect(five).toBeLessThan(40);
    expect(five).toBeGreaterThan(20);
    expect(ascentMargin(400, 'lidar', exact(10))?.marginM).toBe(20);
    // Weight: a sixth at five pairs, half at seven, full at ten.
    const at = (n: number) => ascentMargin(1000, 'lidar', exact(n))!.marginM;
    expect(at(5)).toBe(90);
    expect(at(7)).toBe(75);
    expect(at(10)).toBe(50);
    expect(learnedShare([1, 1, 1, 1, 1])).toBe(0.05);
    // A watch that reads 20 percent high: a wider margin.
    expect(learnedShare([1.2, 1.2, 1.25, 1.15, 1.2])).toBeCloseTo(0.2, 3);
  });
  it('the pairs: newest first, without shortened, outdated or flat runs', () => {
    const pairs = heightPairs([
      log('2026-11-01', check()),
      log('2026-11-03', check({ modelGainM: 20 })),
      { ...log('2026-11-04', check()), trim: {} } as never,
      log('2026-11-05', check({ wholeKm: 9 })),
      log('2026-11-06', check({ watchGainM: 90 })),
      log('2026-11-07'),
    ]);
    expect(pairs.map((p) => p.date)).toEqual(['2026-11-06', '2026-11-01']);
    expect(pairs[0].ratio).toBeCloseTo(0.9, 5);
  });
});

describe('the map line in the profile', () => {
  const stored = [0, 1500, 3000];
  const shown = { distM: [0, 750, 1500, 3000], altitudeM: [5, 12, 20, 5] };
  it('starts at the start point of the watch and reads at the distance', () => {
    const l = log('2026-11-06', check({ line: [10, 40, 10] }));
    expect(profileMapLine(l, stored, shown, 'on')).toEqual([5, 20, 35, 5]);
    expect(profileMapLine(l, stored, shown, 'noMargin')).toEqual([5, 20, 35, 5]);
  });
  it('with Uit, without a line or for other totals: nothing', () => {
    expect(profileMapLine(log('x', check({ line: [10, 40, 10] })), stored, shown, 'off')).toBeUndefined();
    expect(profileMapLine(log('x', check()), stored, shown, 'on')).toBeUndefined();
    expect(profileMapLine(log('x', check({ line: [10, 40, 10], wholeKm: 9 })), stored, shown, 'on')).toBeUndefined();
    expect(profileMapLine({ ...log('x', check({ line: [10, 40, 10] })), trim: {} } as never, stored, shown, 'on')).toBeUndefined();
  });
});

describe('saving and reading', () => {
  it('a good pair stays, a damaged one is dropped as a whole', () => {
    expect(readHeightCheck(check({ line: [1, null, 2], checked: 'pdok' }))).toEqual(check({ line: [1, null, 2], checked: 'pdok' }));
    expect(readHeightCheck({ ...check(), source: 'garmin' })).toBeUndefined();
    expect(readHeightCheck({ ...check(), modelGainM: -1 })).toBeUndefined();
    expect(readHeightCheck({ ...check(), line: ['a', 'b'] })).toBeUndefined();
    const damaged = { id: 'l1', heightCheck: { version: 2 } } as unknown as SessionLog;
    expect('heightCheck' in migrateLogHeightCheck(damaged)).toBe(false);
    const fine = { id: 'l1', heightCheck: { ...check(), extra: 1 } } as unknown as SessionLog;
    expect(migrateLogHeightCheck(fine).heightCheck).toEqual(check());
  });
});
