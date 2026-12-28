// The map pulls circle points to a path or hill within 0.35 times the radius; it never decides
// the shape or makes the loop worse. Made-up planner over a made-up grid, no network.

import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint } from '../../models/route';
import { bearing, deadEnds, isCleanLoop, metersBetween, offsetPoint } from './routeGeometry';
import { LOOP_BAND } from './planner/loopBand';
import { LOOP_PULL, loopDirections, loopRing, pulledRing } from './planner/loopCircle';
import { MAX_ROUTE_CALLS } from './planner/planInput';
import { proposalTitle } from './planner/proposalText';
import { proposeAdventure } from './planner/roundLoop';

const START: RoutePoint = { lat: 50, lon: 7 };
const at = (deg: number, m: number, from: RoutePoint = START): RoutePoint => offsetPoint(from, deg, m);
const DETOUR = 1.3;
const radiusOf = (m: number) => m / (2 * Math.PI * DETOUR);

const path = (p: RoutePoint): TerrainFeature => ({ kind: 'dirt_path', lat: p.lat, lon: p.lon, distanceM: metersBetween(START, p) });
const hill = (p: RoutePoint, heightM: number): TerrainFeature => ({ kind: 'hill', lat: p.lat, lon: p.lon, distanceM: metersBetween(START, p), heightM });
const mapOf = (features: TerrainFeature[]): NearbyTerrain => ({ source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: START.lat, lon: START.lon }, radiusM: 5000, features });

function straight(a: RoutePoint, b: RoutePoint): RoutePoint[] {
  const steps = Math.max(1, Math.round(metersBetween(a, b) / 25));
  return Array.from({ length: steps }, (_, i) => ({ lat: a.lat + ((b.lat - a.lat) * (i + 1)) / steps, lon: a.lon + ((b.lon - a.lon) * (i + 1)) / steps }));
}

// A planner going straight between points; land rises to each hill within 400 m. `spurAt`: at
// that via point it walks a 200 m dead end.
function fakeRouter(hills: TerrainFeature[] = [], spurAt?: number): RouteFn & { calls: RoutePoint[][] } {
  const calls: RoutePoint[][] = [];
  const ele = (p: RoutePoint) => 10 + hills.reduce((sum, h) => sum + (h.heightM ?? 0) * Math.max(0, 1 - metersBetween(p, h) / 400), 0);
  const fn = (async (wps: RoutePoint[]): Promise<RouteAnswer> => {
    calls.push(wps);
    const line: RoutePoint[] = [wps[0]];
    for (let i = 1; i < wps.length; i++) {
      line.push(...straight(wps[i - 1], wps[i]));
      if (spurAt === i) {
        const tip = at(bearing(START, wps[i]) + 90, 200, wps[i]);
        line.push(...straight(wps[i], tip), ...straight(tip, wps[i]));
      }
    }
    return { ok: true, line: { source: 'brouter', points: line.map((p) => ({ ...p, ele: ele(p) })) } };
  }) as RouteFn & { calls: RoutePoint[][] };
  fn.calls = calls;
  return fn;
}

describe('the map pulls the circle points', () => {
  const d = 6000;
  const r = radiusOf(d);
  const ring = loopRing(START, d, 0);

  it('a point moves to the nearest path within 0,35 times the radius; without anything nearby it stays', () => {
    const near = at(90, r * 0.2, ring[0]);
    const nearer = at(90, r * 0.1, ring[0]);
    const tooFar = at(0, r * (LOOP_PULL + 0.05), ring[2]);
    const out = pulledRing(ring, { start: START, target: { distanceKm: 6, ascentM: 0 }, terrain: mapOf([path(near), path(nearer), path(tooFar)]) }, r);
    expect(out[0].lat).toBe(nearer.lat);
    expect(out[0].lon).toBe(nearer.lon);
    expect(out[1]).toEqual(ring[1]);
    expect(out[2]).toEqual(ring[2]);
  });

  it('two points never take the same path; with an elevation gain target a slope goes before a path; with Vlak never a slope', () => {
    const between = at(45, r * 0.05, ring[1]);
    const top = at(270, r * 0.3, ring[1]);
    const terrain = mapOf([path(between), hill(top, 40)]);
    const plain = pulledRing(ring, { start: START, target: { distanceKm: 6, ascentM: 0 }, terrain }, r);
    expect(plain[1].lat).toBe(between.lat);
    expect(plain.filter((v) => v.lat === between.lat && v.lon === between.lon)).toHaveLength(1);
    const climb = pulledRing(ring, { start: START, target: { distanceKm: 6, ascentM: 120 }, terrain }, r);
    expect(climb[1].lat).toBe(top.lat);
    expect(climb[1].hill).toBe(true);
    const flat = pulledRing(ring, { start: START, target: { distanceKm: 6, ascentM: 0, flat: true }, terrain }, r);
    expect(flat.some((v) => v.hill)).toBe(false);
  });

  it('with a map never more branches than without a map, on the same made-up route planner', async () => {
    for (const spurAt of [undefined, 1, 2, 3]) {
      const features = [path(at(30, r * 0.2, ring[0])), path(at(200, r * 0.25, ring[1])), path(at(300, r * 0.3, ring[2]))];
      const bare = await proposeAdventure({ start: START, target: { distanceKm: 6, ascentM: 0 } }, fakeRouter([], spurAt));
      const withMap = await proposeAdventure({ start: START, target: { distanceKm: 6, ascentM: 0 }, terrain: mapOf(features) }, fakeRouter([], spurAt));
      if (!bare.ok || !withMap.ok) throw new Error('geen route');
      expect(deadEnds(withMap.proposal.points).length).toBeLessThanOrEqual(deadEnds(bare.proposal.points).length);
      expect(deadEnds(withMap.proposal.points)).toHaveLength(0);
      expect(isCleanLoop(withMap.proposal.points)).toBe(true);
    }
  });
});

describe('elevation gain with Rondje', () => {
  const d = 8000;
  const r = radiusOf(d);

  it('an elevation gain target: the loop goes along the slopes, even when another direction has more paths', async () => {
    // Many paths north, two hills at 240 degrees. The planner walks straight, so after the first
    // call the circle grows by the detour factor and the hills lie on the larger circle.
    const north = loopRing(START, d, 0);
    const south = loopRing(START, d * DETOUR, 240);
    const hills = [hill(at(90, r * 0.15, south[0]), 60), hill(at(90, r * 0.15, south[1]), 50)];
    const paths = north.flatMap((p) => [path(at(90, r * 0.1, p)), path(at(270, r * 0.1, p))]);
    const terrain = mapOf([...paths, ...hills]);
    expect(loopDirections({ start: START, target: { distanceKm: 8, ascentM: 150 }, terrain })[0]).toBe(0);
    const route = fakeRouter(hills);
    const out = await proposeAdventure({ start: START, target: { distanceKm: 8, ascentM: 150 }, terrain }, route);
    if (!out.ok) throw new Error('geen route');
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    expect(out.proposal.hills).toBe(2);
    expect(out.proposal.ascentM).toBeGreaterThan(80);
    expect(proposalTitle(out.proposal)).toBe('Route langs 2 hellingen, zonder stukken heen en terug');
  });

  it('without an elevation gain target: stop at the first clean loop within the band, in the same direction', async () => {
    // The planner walks straight: the first loop is too short, the second is adjusted.
    const north = loopRing(START, d, 0);
    const paths = north.map((p) => path(at(90, r * 0.1, p)));
    const route = fakeRouter();
    const out = await proposeAdventure({ start: START, target: { distanceKm: 8, ascentM: 0 }, terrain: mapOf(paths) }, route);
    if (!out.ok) throw new Error('geen route');
    expect(route.calls).toHaveLength(2);
    expect(Math.abs(out.proposal.distanceM - d) / d).toBeLessThanOrEqual(LOOP_BAND);
    expect(isCleanLoop(out.proposal.points)).toBe(true);
  });

  it('fixed: the same request twice with a map gives the same points', async () => {
    const north = loopRing(START, d, 0);
    const terrain = mapOf([hill(at(90, r * 0.2, north[1]), 30), ...north.map((p) => path(at(180, r * 0.15, p)))]);
    const a = fakeRouter();
    const b = fakeRouter();
    await proposeAdventure({ start: START, target: { distanceKm: 8, ascentM: 100 }, terrain }, a);
    await proposeAdventure({ start: START, target: { distanceKm: 8, ascentM: 100 }, terrain }, b);
    expect(a.calls).toEqual(b.calls);
  });
});
