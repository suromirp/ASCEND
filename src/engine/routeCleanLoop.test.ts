// Echte lus bij Rondje, stap 1 (besluit 2026-12-01-echte-lus.md): de maat van een schone lus en altijd snoeien.
// Alles hier is nagemaakt: een verzonnen startpunt en rechte stukken, geen echte plek.

import { describe, expect, it } from 'vitest';
import type { RouteAnswer, RouteFn, RoutePoint } from '../models/route';
import { CLEAN_REPEAT_MAX, LOOP_SPUR_MIN_M, ascentOf, deadEnds, isCleanLoop, lineLength, loopRepeatedShare, metersBetween, offsetPoint, withoutDeadEnds } from './routeGeometry';
import { proposeAdventure, prunedLine } from './routePlanner';
import { valhallaRoute } from '../integrations/valhalla';

const START: RoutePoint = { lat: 52, lon: 5 };
const at = (deg: number, m: number, from: RoutePoint = START): RoutePoint => offsetPoint(from, deg, m);

// Een lijn langs de hoeken met een punt om de 25 m, zoals een routeplanner hem geeft; de hoogte loopt mee.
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

// Een vierkant rooster van ongeveer 5,5 km rond, zonder doodlopende wegen.
const SIDE = 1375;
const corners = [at(0, SIDE), at(45, SIDE * Math.SQRT2), at(90, SIDE)];
const square = () => walk(START, ...corners, START);

describe('een schone lus', () => {
  it('een lus zonder tak en zonder dubbel is schoon', () => {
    expect(isCleanLoop(square())).toBe(true);
    expect(loopRepeatedShare(square())).toBe(0);
  });

  it('een tak van 200 m bij een hoek: niet schoon; na het knippen wel, en de lijn is 400 m korter', () => {
    const tip = at(315, 200, corners[1]);
    const line = walk(START, corners[0], corners[1], tip, corners[1], corners[2], START);
    expect(deadEnds(line)).toHaveLength(1);
    expect(isCleanLoop(line)).toBe(false);
    const clean = withoutDeadEnds(line);
    expect(deadEnds(clean)).toHaveLength(0);
    expect(isCleanLoop(clean)).toBe(true);
    expect(Math.abs(lineLength(line) - lineLength(clean) - 400)).toBeLessThan(40);
  });

  it('bij een lus wordt een stompje van 40 m geknipt, een van 20 m blijft', () => {
    const mid = at(0, 700);
    const with40 = walk(START, mid, at(90, 40, mid), mid, corners[0], corners[1], corners[2], START);
    const with20 = walk(START, mid, at(90, 20, mid), mid, corners[0], corners[1], corners[2], START);
    expect(deadEnds(with40, LOOP_SPUR_MIN_M)).toHaveLength(1);
    expect(deadEnds(withoutDeadEnds(with40, undefined, LOOP_SPUR_MIN_M), LOOP_SPUR_MIN_M)).toHaveLength(0);
    expect(deadEnds(with20, LOOP_SPUR_MIN_M)).toHaveLength(0);
    expect(withoutDeadEnds(with20, undefined, LOOP_SPUR_MIN_M)).toBe(with20);
    // Heen en weer en de aanloop naar een helling houden 80 m: daar blijft het stompje van 40 m staan.
    expect(deadEnds(with40)).toHaveLength(0);
    expect(isCleanLoop(with40)).toBe(false);
  });

  it('de aanloop telt niet als dubbel; een lus die de helft heen en terug is wel', () => {
    // Een steeg van 300 m naar de eerste kruising, heen en aan het eind terug.
    const door = at(180, 300);
    const viaDoor = walk(door, START, ...corners, START, door);
    expect(isCleanLoop(viaDoor)).toBe(true);
    // Een lus die een kant van 1,5 km twee keer in dezelfde richting loopt: geen tak, wel ruim een vijfde dubbel.
    const a = at(90, 1000);
    const b = at(0, 1500, a);
    const twice = walk(START, a, b, at(270, 800, b), a, b, at(0, 1500), START);
    expect(loopRepeatedShare(twice)).toBeGreaterThan(CLEAN_REPEAT_MAX);
    expect(isCleanLoop(twice)).toBe(false);
    expect(deadEnds(twice)).toHaveLength(0);
    expect(isCleanLoop(twice, { maxRepeat: 0.3 })).toBe(true);
  });

  it('een tak naar een zelf gekozen punt telt niet als fout en blijft staan', () => {
    const tip = at(315, 200, corners[1]);
    const line = walk(START, corners[0], corners[1], tip, corners[1], corners[2], START);
    const near = (p: RoutePoint) => metersBetween(p, tip) <= 250;
    expect(isCleanLoop(line, { allowTip: near })).toBe(true);
    const kept = prunedLine({ source: 'brouter', points: line }, tip);
    expect(kept.points).toBe(line);
  });

  it('een lijn die als geheel heen en terug is wordt niet weggeknipt (een dijk met één weg)', () => {
    const out = walk(START, at(0, 2500));
    const dyke = [...out, ...[...out].reverse().slice(1)];
    const line = { source: 'brouter' as const, points: dyke };
    expect(prunedLine(line).points).toBe(dyke);
    expect(isCleanLoop(dyke)).toBe(false);
  });
});

describe('Rondje knipt altijd', () => {
  const hilly = (): RoutePoint[] => {
    const tip = { ...at(315, 200, corners[1]), ele: 60 };
    const c = corners.map((p) => ({ ...p, ele: 10 }));
    return walk({ ...START, ele: 10 }, c[0], c[1], tip, c[1], c[2], { ...START, ele: 10 });
  };

  it('afstand en stijgen komen van de geknipte lijn; er valt geen punt weg', async () => {
    const calls: RoutePoint[][] = [];
    const route: RouteFn = async (wps): Promise<RouteAnswer> => {
      calls.push(wps);
      return { ok: true, line: { source: 'brouter', points: hilly() } };
    };
    const out = await proposeAdventure({ start: START, target: { distanceKm: 5.5, ascentM: 0 } }, route);
    if (!out.ok) throw new Error('geen lus');
    expect(out.proposal.deadEnds).toBeUndefined();
    expect(deadEnds(out.proposal.points)).toHaveLength(0);
    expect(out.proposal.distanceM).toBeCloseTo(lineLength(out.proposal.points), 6);
    expect(out.proposal.distanceM).toBeLessThan(lineLength(hilly()) - 300);
    // De tak ging 50 m omhoog naar het keerpunt: dat stijgen hoort niet meer bij de lus.
    expect(ascentOf(hilly())).toBeGreaterThan(40);
    expect(out.proposal.ascentM).toBeLessThan(10);
    // Elke aanroep heeft drie tussenpunten: niets geschrapt.
    for (const c of calls) expect(c).toHaveLength(5);
  });

  it('met Valhalla als routeplanner: net zo geknipt', async () => {
    const body = JSON.stringify({ trip: { legs: [{ shape: encode(hilly()) }] } });
    const fetchImpl = (async () => new Response(body, { status: 200 })) as unknown as typeof fetch;
    const out = await proposeAdventure({ start: START, target: { distanceKm: 5.5, ascentM: 0 } }, valhallaRoute({ fetchImpl }));
    if (!out.ok) throw new Error('geen lus');
    expect(out.proposal.source).toBe('valhalla');
    expect(out.proposal.deadEnds).toBeUndefined();
    expect(deadEnds(out.proposal.points)).toHaveLength(0);
  });
});

// Polyline met zes decimalen, zoals Valhalla hem geeft.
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
