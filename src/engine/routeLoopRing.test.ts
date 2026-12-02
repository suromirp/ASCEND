// Echte lus bij Rondje, stap 3 (besluit 2026-12-01-echte-lus.md): de cirkel als ruggengraat, drie richtingen, nooit
// een punt laten vallen, en de keuze schoon, lengte, dubbel, richting. Zonder netwerk: een nagemaakte routeplanner
// die over een verzonnen rooster loopt (eerst noord-zuid, dan oost-west). Geen echte plek, geen echte coördinaten.

import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint } from '../models/route';
import { bearing, deadEnds, isCleanLoop, lineLength, loopRepeatedShare, metersBetween, offsetPoint } from './routeGeometry';
import { LOOP_BAND, LOOP_DIRECTIONS, MAX_ROUTE_CALLS, loopDirections, loopRing, proposeAdventure } from './routePlanner';

const START: RoutePoint = { lat: 50, lon: 7 };
const at = (deg: number, m: number, from: RoutePoint = START): RoutePoint => offsetPoint(from, deg, m);

// Een rechte lijn met een punt om de 25 m.
function straight(a: RoutePoint, b: RoutePoint): RoutePoint[] {
  const steps = Math.max(1, Math.round(metersBetween(a, b) / 25));
  return Array.from({ length: steps }, (_, i) => ({ lat: a.lat + ((b.lat - a.lat) * (i + 1)) / steps, lon: a.lon + ((b.lon - a.lon) * (i + 1)) / steps }));
}
// Over het rooster van a naar b: eerst noord of zuid, dan oost of west.
function grid(a: RoutePoint, b: RoutePoint): RoutePoint[] {
  const corner = { lat: b.lat, lon: a.lon };
  return [...straight(a, corner), ...straight(corner, b)];
}

interface FakeOptions {
  // Het rooster legt de punten dichter bij het startpunt dan gevraagd (deel van de afstand tot het startpunt).
  pull?: number;
  // Een doodlopend pad van zoveel meter bij het tussenpunt met deze index (1 is het eerste tussenpunt).
  spur?: { at: number; m: number };
  // Een lus waarvan de eerste richting een barrière heeft: daar loopt de lijn een stuk twee keer.
  barrierNorth?: boolean;
  // Eén weg: elk antwoord is heen en terug over dezelfde dijk.
  dyke?: boolean;
  // Elk antwoord is dezelfde vaste lus, wat er ook gevraagd wordt.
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
    // Barrière in het noorden: de lus kan niet over het water en loopt een kant van 1,5 km twee keer (ongeveer 10,7 km).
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

describe('de cirkel als ruggengraat', () => {
  it('drie punten op een cirkel door het startpunt, omtrek de afstand gedeeld door de omweg', () => {
    for (const heading of LOOP_DIRECTIONS) {
      const ring = loopRing(START, 5500, heading);
      expect(ring).toHaveLength(3);
      const centre = at(heading, 5500 / (2 * Math.PI * 1.3));
      const radius = metersBetween(centre, START);
      for (const p of ring) expect(Math.abs(metersBetween(centre, p) - radius)).toBeLessThan(1);
      // Het middelste punt ligt recht in de richting, het verst van het startpunt.
      expect(Math.abs(((bearing(START, ring[1]) - heading + 540) % 360) - 180)).toBeLessThan(0.1);
      expect(metersBetween(START, ring[1])).toBeCloseTo(2 * radius, 0);
    }
  });

  it('zonder kaart de vaste volgorde; met kaart de richting met de meeste paden eerst', () => {
    expect(loopDirections({ start: START, target: target(6) })).toEqual([0, 120, 240]);
    const path = (deg: number, m: number): TerrainFeature => ({ kind: 'dirt_path', ...at(deg, m), distanceM: m });
    const terrain: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: START.lat, lon: START.lon }, radiusM: 3000, features: [path(240, 700), path(250, 900), path(130, 800)] };
    expect(loopDirections({ start: START, target: target(6), terrain })).toEqual([240, 120, 0]);
  });
});

describe('Rondje over het rooster', () => {
  it('rooster zonder doodlopende wegen, 5,5 km: de eerste aanroep is schoon en binnen 10 procent', async () => {
    const route = fakeRouter();
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen lus');
    expect(route.calls).toHaveLength(1);
    expect(isCleanLoop(out.proposal.points)).toBe(true);
    expect(off(out.proposal.distanceM, 5.5)).toBeLessThanOrEqual(LOOP_BAND);
  });

  it('een doodlopend pad van 200 m bij een cirkelpunt: geknipt, geen punt geschrapt, drie tussenpunten', async () => {
    const route = fakeRouter({ spur: { at: 2, m: 200 } });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen lus');
    expect(deadEnds(out.proposal.points)).toHaveLength(0);
    expect(out.proposal.deadEnds).toBeUndefined();
    for (const call of route.calls) expect(call).toHaveLength(5);
    expect(off(out.proposal.distanceM, 5.5)).toBeLessThanOrEqual(LOOP_BAND);
  });

  it('barrière in het noorden: een lus die meer dan 10 procent dubbel loopt wint nooit, ook niet als hij het dichtst bij de afstand ligt', async () => {
    const route = fakeRouter({ barrierNorth: true });
    const out = await proposeAdventure({ start: START, target: target(BARRIER_KM) }, route);
    if (!out.ok) throw new Error('geen lus');
    expect(route.calls.length).toBeGreaterThanOrEqual(2);
    expect(route.calls.length).toBeLessThanOrEqual(3);
    // De eerste poging (noorden): niet schoon, maar dichter bij de afstand dan de schone tweede.
    const again = fakeRouter({ barrierNorth: true });
    const first = await again(route.calls[0]);
    const second = await again(route.calls[1]);
    if (!first.ok || !second.ok) throw new Error('geen antwoord');
    expect(loopRepeatedShare(first.line.points)).toBeGreaterThan(0.1);
    expect(isCleanLoop(first.line.points)).toBe(false);
    expect(isCleanLoop(second.line.points)).toBe(true);
    expect(off(lineLength(first.line.points), BARRIER_KM)).toBeLessThan(off(lineLength(second.line.points), BARRIER_KM));
    // De keuze is schoon en is niet de lijn van het noorden.
    expect(isCleanLoop(out.proposal.points)).toBe(true);
    expect(loopRepeatedShare(out.proposal.points)).toBeLessThanOrEqual(0.1);
  });

  it('te kort na het snoeien (min 14 procent): een tweede aanroep met een grotere straal, dan binnen 10 procent', async () => {
    const plain = fakeRouter();
    const once = await proposeAdventure({ start: START, target: target(5.5) }, plain);
    if (!once.ok) throw new Error('geen lus');
    // Het rooster legt de punten zo dicht bij het startpunt dat de eerste lus 14 procent te kort is.
    const pull = 0.86 * (5500 / once.proposal.distanceM);
    const route = fakeRouter({ pull, spur: { at: 1, m: 150 } });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen lus');
    expect(route.calls).toHaveLength(2);
    const r0 = metersBetween(START, route.calls[0][2]);
    const r1 = metersBetween(START, route.calls[1][2]);
    expect(r1).toBeGreaterThan(r0 * 1.1);
    // Zelfde richting, grotere straal.
    expect(Math.abs(bearing(START, route.calls[1][2]) - bearing(START, route.calls[0][2]))).toBeLessThan(1);
    expect(off(out.proposal.distanceM, 5.5)).toBeLessThanOrEqual(LOOP_BAND);
  });

  it('schoon maar 18 procent te lang en niets beters: die lus blijft, met zijn eigen lengte', async () => {
    // Een vaste lus van 6,49 km rond het startpunt; bij 5,5 km gevraagd is dat 18 procent te lang.
    const side = 6490 / 4;
    const a = at(90, side);
    const b = at(0, side, a);
    const c = at(0, side);
    const fixed = [START, ...straight(START, a), ...straight(a, b), ...straight(b, c), ...straight(c, START)];
    const route = fakeRouter({ fixed });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen lus');
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    expect(isCleanLoop(out.proposal.points)).toBe(true);
    expect(out.proposal.distanceM / 5500).toBeGreaterThan(1.17);
    expect(out.proposal.distanceM / 5500).toBeLessThan(1.19);
  });

  // I-266: de band stuurt de keuze. Een schone lus van 6,8 km (+24 procent) tegen een echte lus van 5,6 km die ruim 10 procent
  // dubbel loopt: de lus binnen de band wint. Is er binnen de band geen echte lus (een dijk), dan blijft de schone lus erbuiten.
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
  // Een lus van 5,6 km waarvan een kant een tweede keer dezelfde kant op gaat (geen tak, wel dubbel).
  const doubledLoop = (): RoutePoint[] => {
    const a = at(90, 1250);
    const b = at(0, 1250, a);
    const c = at(0, 1250);
    const back = at(180, 300, b);
    return [START, ...straight(START, a), ...straight(a, b), ...straight(b, back), ...straight(back, b), ...straight(b, c), ...straight(c, START)];
  };

  it('een schone lus van +24 procent tegen een lus binnen de band met ruim 10 procent dubbel: de lus binnen de band wint', async () => {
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
    if (!out.ok) throw new Error('geen lus');
    expect(off(out.proposal.distanceM, 5.5)).toBeLessThanOrEqual(LOOP_BAND);
  });

  it('binnen de band geen echte lus (een dijk): de schone lus erbuiten blijft staan', async () => {
    const clean = squareOf(6800 / 4);
    const a = at(0, 2750);
    const dyke = [START, ...straight(START, a), ...straight(a, START)];
    const route = scripted([clean, dyke, dyke]);
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    if (!out.ok) throw new Error('geen lus');
    expect(isCleanLoop(out.proposal.points)).toBe(true);
    expect(out.proposal.distanceM / 5500).toBeGreaterThan(1.2);
  });

  it('één weg (een dijk): geen schone lus na drie richtingen; de lus blijft heen en terug en wordt niet weggeknipt', async () => {
    const route = fakeRouter({ dyke: true });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route);
    expect(route.calls).toHaveLength(MAX_ROUTE_CALLS);
    if (!out.ok) throw new Error('geen lus');
    expect(isCleanLoop(out.proposal.points)).toBe(false);
    expect(out.proposal.distanceM).toBeGreaterThan(5000);
  });

  it('via een punt aan een doodlopend pad: de tak naar dat punt blijft en telt niet als fout', async () => {
    const via = at(60, 1400);
    const route = fakeRouter({ spur: { at: 1, m: 200 } });
    const out = await proposeAdventure({ start: START, target: target(5.5) }, route, { via });
    if (!out.ok) throw new Error('geen lus');
    const tip = at(bearing(START, via), 200, via);
    expect(out.proposal.points.some((p) => metersBetween(p, tip) < 15)).toBe(true);
    expect(route.calls.every((c) => c.some((p) => p.lat === via.lat && p.lon === via.lon))).toBe(true);
  });

  it('vast: tweemaal dezelfde invoer geeft dezelfde punten en dezelfde keuze', async () => {
    for (const o of [{}, { barrierNorth: true }, { spur: { at: 2, m: 200 } }, { dyke: true }] as FakeOptions[]) {
      const r1 = fakeRouter(o);
      const r2 = fakeRouter(o);
      const a = await proposeAdventure({ start: START, target: target(6.6) }, r1);
      const b = await proposeAdventure({ start: START, target: target(6.6) }, r2);
      expect(r2.calls).toEqual(r1.calls);
      expect(b).toEqual(a);
    }
  });

  it('nooit meer dan drie aanroepen, in elk geval hierboven en bij elke afstand', async () => {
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
