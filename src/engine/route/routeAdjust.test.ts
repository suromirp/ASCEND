import { describe, expect, it } from 'vitest';
import type { NearbyTerrain } from '../../models/nearbyTerrain';
import type { AvoidArea, RouteAnswer, RouteFn, RouteOptions, RoutePoint, RouteProposal } from '../../models/route';
import { climbAndDescent, modelThresholdM } from './elevation';
import { lineLength, metersBetween, offsetPoint } from './routeGeometry';
import { proposeAdventure } from './planner/roundLoop';
import { proposeRoutes } from './planner/proposeRoutes';
import { proposeSimple } from './planner/outAndBack';
import {
  AVOID_MAX_M, MAX_AVOID, MIN_LOOP_KM, adjustFailLine, adjustSummary, avoidPiece, canReverse, crossesArea, isAdjusted, loopPieces, maxLoopKm, pieceLengthM, pieceLine,
  reverseProposal, settleAdjust, stepDistance, tooTiny, NO_ADJUST,
  searchTarget, pieceAround } from './routeAdjust';

// Everything is made up: a start that is nowhere.
const START: RoutePoint = { lat: 52.1, lon: 5.9 };

// A straight line north, a point per 50 m, height from `ele(metres)`.
function northLine(meters: number, ele: (m: number) => number | undefined = () => 20): RoutePoint[] {
  const out: RoutePoint[] = [];
  for (let m = 0; m <= meters; m += 50) {
    const p = offsetPoint(START, 0, m);
    const e = ele(m);
    out.push(e === undefined ? p : { ...p, ele: e });
  }
  return out;
}

const proposal = (points: RoutePoint[], over: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points, distanceM: lineLength(points), ascentM: 0, repeatedShare: 0, ...over });

describe('Langer and Korter', () => {
  it('a loop that drops below 1 km with Korter: do not search, one line why', () => {
    expect(stepDistance(1.4, 0, 'shorter')).toEqual({ ok: false, line: `Korter kan niet: een route is minstens ${MIN_LOOP_KM} km.` });
    // 1.5 km minus a half is exactly 1 km, which is allowed; once more is not.
    const once = stepDistance(1.5, 0, 'shorter');
    expect(once).toEqual({ ok: true, deltaKm: -0.5 });
    expect(stepDistance(1.5, -0.5, 'shorter').ok).toBe(false);
  });

  it('a whole kilometre per step from 5 km, to 0,1 km, and Langer up to half extra', () => {
    expect(stepDistance(10, 0, 'longer')).toEqual({ ok: true, deltaKm: 1 });
    expect(stepDistance(10, 0, 'shorter')).toEqual({ ok: true, deltaKm: -1 });
    expect(maxLoopKm(10)).toBe(15);
    expect(stepDistance(10, 5, 'longer')).toEqual({ ok: false, line: 'Langer kan niet: bij deze training is 15 km het meeste.' });
    // A short training may grow by 2 km.
    expect(maxLoopKm(2)).toBe(4);
  });

  it('a loop of less than a kilometre is no loop', () => {
    expect(tooTiny({ distanceM: 999 })).toBe(true);
    expect(tooTiny({ distanceM: 1000 })).toBe(false);
    expect(tooTiny({ distanceM: Number.NaN })).toBe(true);
  });
});

describe('Andere kant op', () => {
  it('the same points backwards, the same distance, the elevation gain counted again', () => {
    // Up and down differ, so without recounting the reversed loop would keep the old number.
    const loop = northLine(3000, (m) => (m <= 2000 ? 20 + m / 50 : 60 - (m - 2000) / 100));
    const p = proposal(loop, { ascentM: 40 });
    const back = reverseProposal(p);
    expect(back.points[0]).toEqual(loop[loop.length - 1]);
    expect(back.distanceM).toBe(p.distanceM);
    expect(Math.round(back.ascentM)).toBe(10);
    expect(back.ascentM).toBe(climbAndDescent(back.points.map((x) => x.ele), modelThresholdM(back.points.map((x) => x.ele))).ascentM);
  });

  it('only Avontuurlijk: Simpel goes out and back over the same path', () => {
    expect(canReverse({ style: 'adventure' })).toBe(true);
    expect(canReverse({ style: 'simple' })).toBe(false);
  });
});

describe('per stretch', () => {
  it('stretches of one kilometre; a last bit under 300 m goes with the previous one', () => {
    expect(pieceLengthM(9_000)).toBe(1000);
    expect(pieceLengthM(15_000)).toBe(2000);
    expect(pieceLengthM(42_000)).toBe(5000);
    const pieces = loopPieces(northLine(4200));
    expect(pieces).toHaveLength(4);
    expect(pieces[3].distanceM).toBeCloseTo(1200, 0);
    const total = pieces.reduce((n, p) => n + p.distanceM, 0);
    expect(total).toBeCloseTo(lineLength(northLine(4200)), 6);
  });

  it('the stretches together climb as much as the whole loop (the hysteresis of routeGeometry.ts#ascentOf)', () => {
    // Two 30 m bumps with 2 m noise that may not count.
    const ele = (m: number) => 20 + 30 * Math.max(0, Math.sin((m / 3000) * 2 * Math.PI)) + (Math.round(m / 50) % 2 ? 2 : 0);
    const line = northLine(6000, ele);
    const pieces = loopPieces(line);
    const sum = pieces.reduce((n, p) => n + (p.ascentM ?? 0), 0);
    const whole = climbAndDescent(line.map((p) => p.ele), modelThresholdM(line.map((p) => p.ele))).ascentM;
    expect(sum).toBeCloseTo(whole, 6);
    expect(Math.round(sum)).toBeGreaterThan(50);
  });

  it('a stretch without elevation says so, and a point without elevation does not count as low', () => {
    const line = northLine(2000, (m) => (m < 1200 ? undefined : 20 + (m - 1200) / 50));
    const pieces = loopPieces(line);
    expect(pieces[0].ascentM).toBeUndefined();
    expect(Math.round(pieces[1].ascentM ?? 0)).toBe(16);
    expect(pieceLine(pieces[0])).toBe('Km 0 tot 1 · 1 km · hoogte onbekend');
    expect(pieceLine(pieces[1])).toBe('Km 1 tot 2 · 1 km · 16 m omhoog');
  });
});

describe('avoiding a stretch', () => {
  it('a straight stretch right through the circle counts, even without a point in it', () => {
    const area: AvoidArea = { ...offsetPoint(START, 0, 500), radiusM: 50 };
    expect(crossesArea([START, offsetPoint(START, 0, 1000)], area)).toBe(true);
    expect(crossesArea([offsetPoint(START, 90, 300), offsetPoint(offsetPoint(START, 90, 300), 0, 1000)], area)).toBe(false);
  });

  it('a circle around the middle of the stretch; not at the start and at most three', () => {
    const pieces = loopPieces(northLine(4000));
    const ok = avoidPiece(pieces[2], START, []);
    expect(ok.ok && metersBetween(ok.area, offsetPoint(START, 0, 2500)) < 5 && ok.area.radiusM === AVOID_MAX_M).toBe(true);
    const near = loopPieces(northLine(300))[0];
    expect(avoidPiece(near, START, [])).toEqual({ ok: false, line: 'Dit stuk ligt bij je start en kan niet weg.' });
    const full = Array.from({ length: MAX_AVOID }, () => ({ lat: 0, lon: 0, radiusM: 60 }));
    expect(avoidPiece(pieces[2], START, full).ok).toBe(false);
  });

  // A planner that always returns the same path, even with a stretch to avoid.
  const onlyPath: RouteFn = async (waypoints: RoutePoint[]): Promise<RouteAnswer> => {
    const out = northLine(1500).map((p) => ({ ...p }));
    return { ok: true, line: { source: 'brouter', points: [...out, ...[...out].reverse().slice(1), waypoints[0]] } };
  };
  const terrain: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: START.lat, lon: START.lon }, radiusM: 3000, features: [] };

  it('avoiding the only path: no loop, so the old loop stays', async () => {
    const avoid = [{ ...offsetPoint(START, 0, 1000), radiusM: 60 }];
    const target = { distanceKm: 3, ascentM: 0 };
    const adventure = await proposeAdventure({ start: START, target, terrain, avoid }, onlyPath);
    expect(adventure.ok).toBe(false);
    const simple = await proposeSimple({ start: START, target, terrain, avoid }, onlyPath);
    expect(simple.ok).toBe(false);
    // Without the avoided stretch there is a loop.
    expect((await proposeAdventure({ start: START, target, terrain }, onlyPath)).ok).toBe(true);
    expect(adjustFailLine('avoid', 'failed')).toBe('Om dit stuk ligt geen andere weg. De route blijft zoals hij was.');
  });

  it('the route planner gets the circles, and a loop around them does count', async () => {
    const seen: (RouteOptions | undefined)[] = [];
    const around: RouteFn = async (waypoints, options) => {
      seen.push(options);
      // A square to the east, clear of the circle on the north path.
      const a = offsetPoint(START, 90, 750);
      const b = offsetPoint(a, 0, 750);
      const c = offsetPoint(START, 0, 750);
      const pts = [START, a, b, c, waypoints[0]];
      const dense: RoutePoint[] = [];
      for (let i = 1; i < pts.length; i++) for (let k = 0; k < 15; k++) dense.push({ lat: pts[i - 1].lat + ((pts[i].lat - pts[i - 1].lat) * k) / 15, lon: pts[i - 1].lon + ((pts[i].lon - pts[i - 1].lon) * k) / 15, ele: 20 });
      dense.push({ ...START, ele: 20 });
      return { ok: true, line: { source: 'brouter', points: dense } };
    };
    const avoid = [{ ...offsetPoint(offsetPoint(START, 270, 400), 0, 400), radiusM: 60 }];
    const plans = await proposeRoutes({ start: START, target: { distanceKm: 3, ascentM: 0 }, terrain, avoid }, around);
    expect(plans.adventure.ok).toBe(true);
    expect(seen.every((o) => o?.avoid?.length === 1)).toBe(true);
  });
});

describe('what was adjusted', () => {
  it('one line, empty without adjusting; offline says the reason', () => {
    expect(isAdjusted(NO_ADJUST)).toBe(false);
    expect(adjustSummary(NO_ADJUST, { distanceKm: 10, ascentM: 0 }, 'adventure')).toBe('');
    expect(adjustSummary({ deltaKm: 1, avoid: [{ lat: 0, lon: 0, radiusM: 60 }], reversed: ['adventure'] }, { distanceKm: 10, ascentM: 0 }, 'adventure')).toBe('Bijgestuurd: langer, gezocht op 11 km, andere kant op. Deze route gaat om het stuk heen dat je koos.');
    // A run on time says the time, because longer than the loop you saw can be shorter than the training.
    expect(adjustSummary({ deltaKm: -0.5, avoid: [], reversed: [] }, { distanceKm: 6, ascentM: 0, run: { paceSecKm: 360, flatKm: 6, minutes: 36 } }, 'simple')).toBe('Bijgestuurd: gezocht op 33 minuten.');
    expect(adjustFailLine('longer', 'offline')).toBe('Zonder netwerk kan de route niet bijgestuurd worden. De route blijft zoals hij was.');
  });
});

describe('to 0,1 km', () => {
  it('a stretch of 1,2 km at the end', () => {
    const pieces = loopPieces(northLine(4200));
    expect(pieceLine(pieces[3])).toBe('Km 3 tot 4,2 · 1,2 km · 0 m omhoog');
  });
});

describe('after searching an adjustment', () => {
  const plans = (simple: boolean, adventure: boolean) => ({ kind: 'plans' as const, plans: { simple: { ok: simple }, adventure: { ok: adventure } } });
  it('the adjusted loop arrived: it stays', () => {
    expect(settleAdjust('avoid', 'adventure', plans(false, true))).toEqual({ keep: true });
  });
  it('the adjusted loop did not arrive (the only path), or there was no network: back, with the reason', () => {
    expect(settleAdjust('avoid', 'adventure', plans(true, false))).toEqual({ keep: false, line: 'Om dit stuk ligt geen andere weg. De route blijft zoals hij was.' });
    expect(settleAdjust('shorter', 'simple', { kind: 'offline' })).toEqual({ keep: false, line: 'Zonder netwerk kan de route niet bijgestuurd worden. De route blijft zoals hij was.' });
    expect(settleAdjust('longer', 'simple', { kind: 'timeout' }).keep).toBe(false);
  });
});

describe('searchTarget: the target of the search', () => {
  const hike = { distanceKm: 8, ascentM: 375, minutes: 180, packKg: 6, askedAscentM: 500 };
  it('without adjusting the target of the training itself', () => {
    expect(searchTarget(hike, 0)).toBe(hike);
    expect(searchTarget(hike, Number.NaN)).toBe(hike);
  });
  it('Langer and Korter change only the distance; every other field goes along', () => {
    expect(searchTarget(hike, 1)).toStrictEqual({ ...hike, distanceKm: 9 });
    expect(searchTarget(hike, -1.5)).toStrictEqual({ ...hike, distanceKm: 6.5 });
    expect(searchTarget({ distanceKm: 6, ascentM: 0 }, 0.5)).toStrictEqual({ distanceKm: 6.5, ascentM: 0 });
  });
});

describe('the stretch around a tap on the loop', () => {
  // A straight made-up line of 3 km to the north, a point every 100 m.
  const line = Array.from({ length: 31 }, (_, i) => ({ lat: 52.5 + i * 0.0009, lon: 5.5 }));
  it('is about 600 m around the tapped spot, so the avoided circle lies there', () => {
    const piece = pieceAround(line, { lat: line[15].lat, lon: 5.5005 })!;
    expect(Math.round(piece.distanceM / 10) * 10).toBe(600);
    const area = avoidPiece(piece, line[0], []);
    expect(area.ok).toBe(true);
    if (area.ok) expect(metersBetween(area.area, line[15])).toBeLessThan(20);
  });
  it('is nothing for a tap away from the loop', () => {
    expect(pieceAround(line, { lat: line[15].lat, lon: 5.51 })).toBeUndefined();
  });
  it('at the start it cannot be avoided', () => {
    expect(avoidPiece(pieceAround(line, line[0])!, line[0], []).ok).toBe(false);
  });
});
