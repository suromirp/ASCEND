// The circle as backbone, three directions, never dropping a point, and the choice clean,
// length, repeat, direction. Made-up planner over a made-up grid.

import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint } from '../../models/route';
import { bearing, deadEnds, isCleanLoop, lineLength, loopRepeatedShare, metersBetween, offsetPoint } from './routeGeometry';
import { LOOP_BAND } from './planner/loopBand';
import { LOOP_DIRECTIONS, loopDirections, loopRing } from './planner/loopCircle';
import { MAX_ROUTE_CALLS } from './planner/planInput';
import { proposeAdventure } from './planner/roundLoop';

const START: RoutePoint = { lat: 50, lon: 7 };
const at = (deg: number, m: number, from: RoutePoint = START): RoutePoint => offsetPoint(from, deg, m);

// A straight line with a point every 25 m.
function straight(a: RoutePoint, b: RoutePoint): RoutePoint[] {
  const steps = Math.max(1, Math.round(metersBetween(a, b) / 25));
  return Array.from({ length: steps }, (_, i) => ({ lat: a.lat + ((b.lat - a.lat) * (i + 1)) / steps, lon: a.lon + ((b.lon - a.lon) * (i + 1)) / steps }));
}
// Over the grid from a to b: north or south first, then east or west.
function grid(a: RoutePoint, b: RoutePoint): RoutePoint[] {
  const corner = { lat: b.lat, lon: a.lon };
  return [...straight(a, corner), ...straight(corner, b)];
}

interface FakeOptions {
  // The grid puts points closer to the start than asked (share of the distance).
  pull?: number;
  // A dead end of this many metres at the via point with this index (1 is the first).
  spur?: { at: number; m: number };
  // The first direction has a barrier: the line walks a stretch twice.
  barrierNorth?: boolean;
  // One road: every answer is there and back over the same dyke.
  dyke?: boolean;
  // Every answer is the same fixed loop.
  fixed?: RoutePoint[];
}

function fakeRouter(o: FakeOptions = {}): RouteFn & { calls: RoutePoint[][] } {
  const calls: RoutePoint[][] = [];
  const fn = (async (wps: RoutePoint[]): Promise<RouteAnswer> => {
    calls.push(wps);
    if (o.fixed) return { ok: true, line: { source: 'brouter', points: o.fixed } };
    if (o.dyke) {
      const out = [wps[0], ...straight(wps[0], at(0, 2600, wps[0]))];
      return { ok: true, line: { source: 'brouter', points: [...out, ...[...out].reverse().slice(1)] } };
    }
    const pts = wps.map((p, i) => (i === 0 || i === wps.length - 1 || !o.pull ? p : at(bearing(START, p), metersBetween(START, p) * o.pull)));
    const line: RoutePoint[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      line.push(...grid(pts[i - 1], pts[i]));
      if (o.spur && i === o.spur.at) {
        const tip = at(bearing(START, pts[i]), o.spur.m, pts[i]);
        line.push(...straight(pts[i], tip), ...straight(tip, pts[i]));
      }
    }
    // A barrier in the north: the loop walks a 1.5 km side twice (about 10.7 km).
    const north = Math.abs(((bearing(START, wps[2]) + 540) % 360) - 180) < 45;
    if (o.barrierNorth && north) {
      const xy = (x: number, y: number) => at(0, y, at(90, x));
      const a = xy(600, 0);
      const b = xy(600, 1500);
      const corners = [START, a, b, xy(-100, 1500), a, b, xy(1300, 1500), xy(1300, -600), xy(0, -600), START];
      const pts2: RoutePoint[] = [START];
      for (let i = 1; i < corners.length; i++) pts2.push(...straight(corners[i - 1], corners[i]));
      return { ok: true, line: { source: 'brouter', points: pts2 } };
    }
    return { ok: true, line: { source: 'brouter', points: line } };
  }) as RouteFn & { calls: RoutePoint[][] };
  fn.calls = calls;
  return fn;
}

const BARRIER_KM = 10.66;
const target = (km: number) => ({ distanceKm: km, ascentM: 0 });
const off = (m: number, km: number) => Math.abs(m - km * 1000) / (km * 1000);

describe('the circle as backbone', () => {
  it('three points on a circle through the start point, circumference the distance divided by the detour', () => {
    for (const heading of LOOP_DIRECTIONS) {
      const ring = loopRing(START, 5500, heading);
      expect(ring).toHaveLength(3);
      const centre = at(heading, 5500 / (2 * Math.PI * 1.3));
      const radius = metersBetween(centre, START);
      for (const p of ring) expect(Math.abs(metersBetween(centre, p) - radius)).toBeLessThan(1);
      // The middle point lies straight in the direction, farthest from the start.
      expect(Math.abs(((bearing(START, ring[1]) - heading + 540) % 360) - 180)).toBeLessThan(0.1);
      expect(metersBetween(START, ring[1])).toBeCloseTo(2 * radius, 0);
    }
  });

  it('without a map the fixed order; with a map the direction with the most paths first', () => {
    expect(loopDirections({ start: START, target: target(6) })).toEqual([0, 120, 240]);
    const path = (deg: number, m: number): TerrainFeature => ({ kind: 'dirt_path', ...at(deg, m), distanceM: m });
    const terrain: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: START.lat, lon: START.lon }, radiusM: 3000, features: [path(240, 700), path(250, 900), path(130, 800)] };
    expect(loopDirections({ start: START, target: target(6), terrain })).toEqual([240, 120, 0]);
  });
});

describe('Rondje over the grid', () => {
  it('grid without dead-end roads, 5,5 km: the first call is clean and within 10 percent', async () => {
    const route = fakeRouter();
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen route');
    expect(route.calls).toHaveLength(1);
    expect(isCleanLoop(out.proposal.points)).toBe(true);
    expect(off(out.proposal.distanceM, 5.5)).toBeLessThanOrEqual(LOOP_BAND);
  });

  it('a dead-end path of 200 m at a circle point: cut, no point removed, three via points', async () => {
    const route = fakeRouter({ spur: { at: 2, m: 200 } });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen route');
    expect(deadEnds(out.proposal.points)).toHaveLength(0);
    expect(out.proposal.deadEnds).toBeUndefined();
    for (const call of route.calls) expect(call).toHaveLength(5);
    expect(off(out.proposal.distanceM, 5.5)).toBeLessThanOrEqual(LOOP_BAND);
  });

  it('barrier in the north: a loop that doubles more than 10 percent never wins, not even when it is closest to the distance', async () => {
    const route = fakeRouter({ barrierNorth: true });
    const out = await proposeAdventure({ start: START, target: target(BARRIER_KM) }, route);
    if (!out.ok) throw new Error('geen route');
    expect(route.calls.length).toBeGreaterThanOrEqual(2);
    expect(route.calls.length).toBeLessThanOrEqual(3);
    // The first try (north) is not clean but closer to the distance than the clean second.
    const again = fakeRouter({ barrierNorth: true });
    const first = await again(route.calls[0]);
    const second = await again(route.calls[1]);
    if (!first.ok || !second.ok) throw new Error('geen antwoord');
    expect(loopRepeatedShare(first.line.points)).toBeGreaterThan(0.1);
    expect(isCleanLoop(first.line.points)).toBe(false);
    expect(isCleanLoop(second.line.points)).toBe(true);
    expect(off(lineLength(first.line.points), BARRIER_KM)).toBeLessThan(off(lineLength(second.line.points), BARRIER_KM));
    // The choice is clean and not the northern line.
    expect(isCleanLoop(out.proposal.points)).toBe(true);
    expect(loopRepeatedShare(out.proposal.points)).toBeLessThanOrEqual(0.1);
  });

  it('too short after pruning (minus 14 percent): a second call with a larger radius, then within 10 percent', async () => {
    const plain = fakeRouter();
    const once = await proposeAdventure({ start: START, target: target(5.5) }, plain);
    if (!once.ok) throw new Error('geen route');
    // The grid puts points so close that the first loop is 14 percent short.
    const pull = 0.86 * (5500 / once.proposal.distanceM);
    const route = fakeRouter({ pull, spur: { at: 1, m: 150 } });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen route');
    expect(route.calls).toHaveLength(2);
    const r0 = metersBetween(START, route.calls[0][2]);
    const r1 = metersBetween(START, route.calls[1][2]);
    expect(r1).toBeGreaterThan(r0 * 1.1);
    // Same direction, larger radius.
    expect(Math.abs(bearing(START, route.calls[1][2]) - bearing(START, route.calls[0][2]))).toBeLessThan(1);
    expect(off(out.proposal.distanceM, 5.5)).toBeLessThanOrEqual(LOOP_BAND);
  });

  it('clean but 18 percent too long and nothing better: that loop stays, with its own length', async () => {
    // A fixed 6.49 km loop; 5.5 km asked, so 18 percent too long.
    const side = 6490 / 4;
    const a = at(90, side);
    const b = at(0, side, a);
    const c = at(0, side);
    const fixed = [START, ...straight(START, a), ...straight(a, b), ...straight(b, c), ...straight(c, START)];
    const route = fakeRouter({ fixed });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen route');
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    expect(isCleanLoop(out.proposal.points)).toBe(true);
    expect(out.proposal.distanceM / 5500).toBeGreaterThan(1.17);
    expect(out.proposal.distanceM / 5500).toBeLessThan(1.19);
  });

  // The band drives the choice: a clean loop 24 percent long loses to a real loop with some
  // repeat inside the band. Without a real loop inside it (a dyke) the clean one stays.
  function scripted(answers: RoutePoint[][]): RouteFn & { calls: RoutePoint[][] } {
    const calls: RoutePoint[][] = [];
    const fn = (async (wps: RoutePoint[]): Promise<RouteAnswer> => {
      calls.push(wps);
      return { ok: true, line: { source: 'brouter', points: answers[Math.min(calls.length - 1, answers.length - 1)] } };
    }) as RouteFn & { calls: RoutePoint[][] };
    fn.calls = calls;
    return fn;
  }
  const squareOf = (side: number): RoutePoint[] => {
    const a = at(90, side);
    const b = at(0, side, a);
    const c = at(0, side);
    return [START, ...straight(START, a), ...straight(a, b), ...straight(b, c), ...straight(c, START)];
  };
  // A 5.6 km loop with one side walked twice in the same direction: no branch, but repeated.
  const doubledLoop = (): RoutePoint[] => {
    const a = at(90, 1250);
    const b = at(0, 1250, a);
    const c = at(0, 1250);
    const back = at(180, 300, b);
    return [START, ...straight(START, a), ...straight(a, b), ...straight(b, back), ...straight(back, b), ...straight(b, c), ...straight(c, START)];
  };

  it('a clean loop of +24 percent against a loop within the band with over 10 percent double: the loop within the band wins', async () => {
    const clean = squareOf(6800 / 4);
    const inBand = doubledLoop();
    expect(isCleanLoop(clean)).toBe(true);
    expect(off(lineLength(clean), 5.5)).toBeGreaterThan(0.2);
    expect(isCleanLoop(inBand)).toBe(false);
    expect(deadEnds(inBand)).toHaveLength(0);
    expect(loopRepeatedShare(inBand)).toBeLessThanOrEqual(0.25);
    expect(off(lineLength(inBand), 5.5)).toBeLessThanOrEqual(LOOP_BAND);
    const route = scripted([clean, inBand, inBand]);
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen route');
    expect(off(out.proposal.distanceM, 5.5)).toBeLessThanOrEqual(LOOP_BAND);
  });

  it('no real loop within the band (a dike): the clean loop outside it stays', async () => {
    const clean = squareOf(6800 / 4);
    const a = at(0, 2750);
    const dyke = [START, ...straight(START, a), ...straight(a, START)];
    const route = scripted([clean, dyke, dyke]);
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen route');
    expect(isCleanLoop(out.proposal.points)).toBe(true);
    expect(out.proposal.distanceM / 5500).toBeGreaterThan(1.2);
  });

  it('one road (a dike): no clean loop after three directions; the loop stays out and back and is not cut away', async () => {
    const route = fakeRouter({ dyke: true });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    expect(route.calls).toHaveLength(MAX_ROUTE_CALLS);
    if (!out.ok) throw new Error('geen route');
    expect(isCleanLoop(out.proposal.points)).toBe(false);
    expect(out.proposal.distanceM).toBeGreaterThan(5000);
  });

  it('via a point on a dead-end path: the branch to that point stays and does not count as a fault', async () => {
    const via = at(60, 1400);
    const route = fakeRouter({ spur: { at: 1, m: 200 } });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route, { via });
    if (!out.ok) throw new Error('geen route');
    const tip = at(bearing(START, via), 200, via);
    expect(out.proposal.points.some((p) => metersBetween(p, tip) < 15)).toBe(true);
    expect(route.calls.every((c) => c.some((p) => p.lat === via.lat && p.lon === via.lon))).toBe(true);
  });

  it('fixed: the same input twice gives the same points and the same choice', async () => {
    for (const o of [{}, { barrierNorth: true }, { spur: { at: 2, m: 200 } }, { dyke: true }] as FakeOptions[]) {
      const r1 = fakeRouter(o);
      const r2 = fakeRouter(o);
      const a = await proposeAdventure({ start: START, target: target(6.6) }, r1);
      const b = await proposeAdventure({ start: START, target: target(6.6) }, r2);
      expect(r2.calls).toEqual(r1.calls);
      expect(b).toEqual(a);
    }
  });

  it('never more than three calls, in every case above and at every distance', async () => {
    const cases: FakeOptions[] = [{}, { spur: { at: 2, m: 200 } }, { barrierNorth: true }, { pull: 0.7 }, { pull: 1.4 }, { dyke: true }];
    for (const o of cases) {
      for (const km of [3, 5.5, 10, 21]) {
        const route = fakeRouter(o);
        await proposeAdventure({ start: START, target: target(km) }, route);
        expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
        expect(route.calls.length).toBeGreaterThan(0);
      }
    }
  });
});
