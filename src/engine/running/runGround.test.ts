import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import { migrateLogGround } from '../../storage/core/migrations';
import { asksGround, groundBar, groundKindOf, groundShares, groundTilesFor, GROUND_ZOOM, readRunGround, type GroundWay } from './runGround';
import { tileCoord, tileKeyText } from '../route/tileHeights';

// Made-up points in the middle of the sea at 0.5, 0.5: no place anyone lives. Tiles are about 2.4 km wide there.
const N = 2 ** GROUND_ZOOM;
const at = (x: number, y: number) => ({ lon: (x / N) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / N))) * 180) / Math.PI });
const X = Math.floor(tileCoord(0.5, 0.5, GROUND_ZOOM).x);
const Y = Math.floor(tileCoord(0.5, 0.5, GROUND_ZOOM).y);
const key = (dx: number) => `${GROUND_ZOOM}/${X + dx}/${Y}`;
// Straight from the first tile to the fourth.
const track = Array.from({ length: 61 }, (_, i) => at(X + 0.5 + (3 * i) / 60, Y + 0.5));
const way = (dx: number, paved: boolean, dy = 0.5): GroundWay => ({ paved, line: [{ x: X + dx, y: Y + dy }, { x: X + dx + 1, y: Y + dy }] });

const log = (over: Partial<SessionLog> = {}): SessionLog => ({ id: 'l', templateId: 't', type: 'cardio', sport: 'running', completedDate: '2026-11-05', completedAt: '2026-11-05T08:00:00Z', variant: 'custom', durationMinutes: 48, source: 'garmin', cardioData: { durationMinutes: 48, distanceKm: 8, environment: 'outdoor', source: 'garmin' }, ...over });
const ground = (paved: number, unpaved: number, km = 8) => ({ version: 1 as const, wholeKm: km, wholeMinutes: 48, builtAt: '2026-11-05T09:00:00Z', paved, unpaved });

describe('laying the track along the map', () => {
  it('never asks for the tiles with the start or the finish, also not when the run comes back through them', () => {
    expect(groundTilesFor(track).map(tileKeyText)).toEqual([key(1), key(2)]);
    const loop = [...track, ...[...track].reverse()];
    expect(groundTilesFor(loop).map(tileKeyText)).toEqual([key(1), key(2), key(3)]);
    expect(groundTilesFor(track.slice(0, 5))).toEqual([]);
  });

  it('takes the nearest way per point; the stretch without a tile stays unknown', () => {
    const ways = new Map([[key(1), [way(1, true)]], [key(2), [way(2, false), way(2, true, 0.505)]]]);
    const s = groundShares(track, (k) => ways.get(k));
    // Two of the three tile widths are known, half paved and half not.
    expect(s.paved).toBeCloseTo(1 / 3, 1);
    expect(s.unpaved).toBeCloseTo(1 / 3, 1);
    expect(1 - s.paved - s.unpaved).toBeCloseTo(1 / 3, 1);
  });

  it('a way more than 25 m off says nothing', () => {
    expect(groundShares(track, () => [way(1, true, 0.505), way(2, true, 0.52)])).toMatchObject({ unpaved: 0 });
    expect(groundShares(track, () => [way(1, true, 0.52), way(2, true, 0.52)])).toEqual({ paved: 0, unpaved: 0 });
  });
});

describe('where a run was', () => {
  it('from 10 m of climb per km it is a hill run, whatever else is known', () => {
    expect(groundKindOf(log({ groundAnswer: 'road' }), 10)).toBe('hills');
    expect(groundKindOf(log({ groundAnswer: 'road' }), 9.9)).toBe('road');
  });

  it('your answer goes before the kind of the source, and that before the map', () => {
    expect(groundKindOf(log({ groundAnswer: 'road', trailRun: true, ground: ground(0, 1) }), 0)).toBe('road');
    expect(groundKindOf(log({ groundAnswer: 'mixed', ground: ground(1, 0) }), 0)).toBe('hills');
    expect(groundKindOf(log({ trailRun: true, ground: ground(1, 0) }), 0)).toBe('hills');
  });

  it('from a quarter unpaved of what is known it is no road run', () => {
    expect(groundKindOf(log({ ground: ground(0.6, 0.19) }), 0)).toBe('road');
    expect(groundKindOf(log({ ground: ground(0.6, 0.2) }), 0)).toBe('hills');
  });

  it('too little known, other totals or nothing at all is unknown', () => {
    expect(groundKindOf(log({ ground: ground(0.39, 0) }), 0)).toBe('unknown');
    expect(groundKindOf(log({ ground: ground(1, 0, 7) }), 0)).toBe('unknown');
    expect(groundKindOf(log(), 0)).toBe('unknown');
  });

  it('a treadmill is flat and hard, and never gets the question', () => {
    const mill = log({ cardioData: { durationMinutes: 48, distanceKm: 8, environment: 'treadmill', source: 'garmin' } });
    expect(groundKindOf(mill, 0)).toBe('road');
    // Its climb is an estimate.
    expect(groundKindOf(mill, 12)).toBe('road');
    expect(asksGround(mill)).toBe(false);
    expect(asksGround(log())).toBe(true);
    // Still there after an answer, so that you can change it.
    expect(asksGround(log({ groundAnswer: 'road' }))).toBe(true);
    expect(asksGround(log({ groundAnswer: 'road', ground: ground(0.2, 0.8) }))).toBe(true);
    expect(asksGround(log({ ground: ground(0.5, 0.2) }))).toBe(false);
    // The climb already says it, so an answer would change nothing.
    expect(asksGround(log({ cardioData: { durationMinutes: 48, distanceKm: 8, elevationGainM: 80, environment: 'outdoor', source: 'garmin' } }))).toBe(false);
  });

  it('the bar is of the known part and always adds up to 100', () => {
    expect(groundBar(log({ ground: ground(0.25, 0.48) }))).toEqual({ pavedPct: 34, unpavedPct: 66 });
    expect(groundBar(log())).toBeUndefined();
  });
});

describe('reading it back', () => {
  it('keeps a good one and drops a damaged part without touching the rest', () => {
    const good = log({ ground: ground(0.3, 0.6), groundTried: '8|48', groundAnswer: 'mixed', trailRun: true });
    expect(migrateLogGround(good)).toEqual(good);
    const bad = { ...log(), ground: { ...ground(0.3, 0.6), paved: 3 }, groundTried: 7, groundAnswer: 'forest', trailRun: 'yes' } as unknown as SessionLog;
    expect(migrateLogGround(bad)).toEqual(log());
    expect(migrateLogGround(log())).toEqual(log());
  });

  it('never lets a place through', () => {
    expect(readRunGround({ ...ground(0.3, 0.6), track: [[1, 2]], start: { lat: 1, lon: 2 } })).toEqual(ground(0.3, 0.6));
    expect(readRunGround({ ...ground(0.7, 0.6) })).toBeUndefined();
    expect(readRunGround(null)).toBeUndefined();
  });
});
