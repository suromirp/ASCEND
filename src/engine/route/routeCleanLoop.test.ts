// The measure of a clean loop and always pruning. All made up: straight stretches, no real
// place.

import { describe, expect, it } from 'vitest';
import type { RouteAnswer, RouteFn, RoutePoint } from '../../models/route';
import { CLEAN_REPEAT_MAX, LOOP_SPUR_MIN_M, ascentOf, deadEnds, isCleanLoop, lineLength, loopRepeatedShare, metersBetween, offsetPoint, withoutDeadEnds } from './routeGeometry';
import { proposeAdventure } from './planner/roundLoop';
import { prunedLine } from './planner/loopVias';
import { valhallaRoute } from '../../integrations/valhalla';

const START: RoutePoint = { lat: 52, lon: 5 };
const at = (deg: number, m: number, from: RoutePoint = START): RoutePoint => offsetPoint(from, deg, m);

// A line along the corners with a point every 25 m, as a planner returns it, height included.
function walk(...corners: RoutePoint[]): RoutePoint[] {
  const out: RoutePoint[] = [corners[0]];
  for (let c = 1; c < corners.length; c++) {
    const a = corners[c - 1];
    const b = corners[c];
    const steps = Math.max(1, Math.round(metersBetween(a, b) / 25));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const p: RoutePoint = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
      if (a.ele !== undefined && b.ele !== undefined) p.ele = a.ele + (b.ele - a.ele) * t;
      out.push(p);
    }
  }
  return out;
}

// A square grid about 5.5 km round, without dead ends.
const SIDE = 1375;
const corners = [at(0, SIDE), at(45, SIDE * Math.SQRT2), at(90, SIDE)];
const square = () => walk(START, ...corners, START);

describe('a clean loop', () => {
  it('a loop without a branch and without doubling is clean', () => {
    expect(isCleanLoop(square())).toBe(true);
    expect(loopRepeatedShare(square())).toBe(0);
  });

  it('a branch of 200 m at a corner: not clean; after cutting it is, and the line is 400 m shorter', () => {
    const tip = at(315, 200, corners[1]);
    const line = walk(START, corners[0], corners[1], tip, corners[1], corners[2], START);
    expect(deadEnds(line)).toHaveLength(1);
    expect(isCleanLoop(line)).toBe(false);
    const clean = withoutDeadEnds(line);
    expect(deadEnds(clean)).toHaveLength(0);
    expect(isCleanLoop(clean)).toBe(true);
    expect(Math.abs(lineLength(line) - lineLength(clean) - 400)).toBeLessThan(40);
  });

  it('on a loop a stub of 40 m is cut, one of 20 m stays', () => {
    const mid = at(0, 700);
    const with40 = walk(START, mid, at(90, 40, mid), mid, corners[0], corners[1], corners[2], START);
    const with20 = walk(START, mid, at(90, 20, mid), mid, corners[0], corners[1], corners[2], START);
    expect(deadEnds(with40, LOOP_SPUR_MIN_M)).toHaveLength(1);
    expect(deadEnds(withoutDeadEnds(with40, undefined, LOOP_SPUR_MIN_M), LOOP_SPUR_MIN_M)).toHaveLength(0);
    expect(deadEnds(with20, LOOP_SPUR_MIN_M)).toHaveLength(0);
    expect(withoutDeadEnds(with20, undefined, LOOP_SPUR_MIN_M)).toBe(with20);
    // Out and back and the approach to a hill keep 80 m, so the 40 m stub stays.
    expect(deadEnds(with40)).toHaveLength(0);
    expect(isCleanLoop(with40)).toBe(false);
  });

  it('the approach does not count as double; a loop that is half out and back does', () => {
    // A 300 m alley to the first junction, out and back at the end.
    const through = at(180, 300);
    const viaThrough = walk(through, START, ...corners, START, through);
    expect(isCleanLoop(viaThrough)).toBe(true);
    // A loop walking one 1.5 km side twice in the same direction: no branch, but over a fifth
    // repeated.
    const a = at(90, 1000);
    const b = at(0, 1500, a);
    const twice = walk(START, a, b, at(270, 800, b), a, b, at(0, 1500), START);
    expect(loopRepeatedShare(twice)).toBeGreaterThan(CLEAN_REPEAT_MAX);
    expect(isCleanLoop(twice)).toBe(false);
    expect(deadEnds(twice)).toHaveLength(0);
    expect(isCleanLoop(twice, { maxRepeat: 0.3 })).toBe(true);
  });

  it('a branch to a self-chosen point does not count as a fault and stays', () => {
    const tip = at(315, 200, corners[1]);
    const line = walk(START, corners[0], corners[1], tip, corners[1], corners[2], START);
    const near = (p: RoutePoint) => metersBetween(p, tip) <= 250;
    expect(isCleanLoop(line, { allowTip: near })).toBe(true);
    const kept = prunedLine({ source: 'brouter', points: line }, tip);
    expect(kept.points).toBe(line);
  });

  it('a line that is out and back as a whole is not cut away (a dike with one road)', () => {
    const out = walk(START, at(0, 2500));
    const dyke = [...out, ...[...out].reverse().slice(1)];
    const line = { source: 'brouter' as const, points: dyke };
    expect(prunedLine(line).points).toBe(dyke);
    expect(isCleanLoop(dyke)).toBe(false);
  });
});

describe('Rondje always cuts', () => {
  const hilly = (): RoutePoint[] => {
    const tip = { ...at(315, 200, corners[1]), ele: 60 };
    const c = corners.map((p) => ({ ...p, ele: 10 }));
    return walk({ ...START, ele: 10 }, c[0], c[1], tip, c[1], c[2], { ...START, ele: 10 });
  };

  it('distance and climbing come from the cut line; no point drops out', async () => {
    const calls: RoutePoint[][] = [];
    const route: RouteFn = async (wps): Promise<RouteAnswer> => {
      calls.push(wps);
      return { ok: true, line: { source: 'brouter', points: hilly() } };
    };
    const out = await proposeAdventure({ start: START, target: { distanceKm: 5.5, ascentM: 0 } }, route);
    if (!out.ok) throw new Error('geen route');
    expect(out.proposal.deadEnds).toBeUndefined();
    expect(deadEnds(out.proposal.points)).toHaveLength(0);
    expect(out.proposal.distanceM).toBeCloseTo(lineLength(out.proposal.points), 6);
    expect(out.proposal.distanceM).toBeLessThan(lineLength(hilly()) - 300);
    // The branch climbed 50 m to its turning point: that climb no longer belongs to the loop.
    expect(ascentOf(hilly())).toBeGreaterThan(40);
    expect(out.proposal.ascentM).toBeLessThan(10);
    // Each call has three via points: nothing dropped.
    for (const c of calls) expect(c).toHaveLength(5);
  });

  it('with Valhalla as route planner: cut just the same', async () => {
    const body = JSON.stringify({ trip: { legs: [{ shape: encode(hilly()) }] } });
    const fetchImpl = (async () => new Response(body, { status: 200 })) as unknown as typeof fetch;
    const out = await proposeAdventure({ start: START, target: { distanceKm: 5.5, ascentM: 0 } }, valhallaRoute({ fetchImpl }));
    if (!out.ok) throw new Error('geen route');
    expect(out.proposal.source).toBe('valhalla');
    expect(out.proposal.deadEnds).toBeUndefined();
    expect(deadEnds(out.proposal.points)).toHaveLength(0);
  });
});

// Polyline with six decimals, as Valhalla returns it.
function encode(points: RoutePoint[]): string {
  let out = '';
  let lastLat = 0;
  let lastLon = 0;
  const put = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    while (n >= 0x20) {
      out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    out += String.fromCharCode(n + 63);
  };
  for (const p of points) {
    const lat = Math.round(p.lat * 1e6);
    const lon = Math.round(p.lon * 1e6);
    put(lat - lastLat);
    put(lon - lastLon);
    lastLat = lat;
    lastLon = lon;
  }
  return out;
}
