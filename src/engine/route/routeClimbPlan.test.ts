// Reaching the ascent in route proposals. Everything is made up.
import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint, RouteTarget } from '../../models/route';
import type { TrainingSpot } from '../../data/trainingSpots';
import { CLOSE_ENOUGH, MAX_REPEATS, type PlanOutcome } from './planner/planInput';
import { ascentCappedLine, ascentRepeatsLine, MAX_LOOP_DISTANCE_FACTOR, composeSimple, footReachable } from './planner/hillRepeats';
import { footStartLine, proposalNotes } from './planner/proposalText';
import { plansWithPriority, proposeRoutes } from './planner/proposeRoutes';
import { proposeSimple } from './planner/outAndBack';
import { metersBetween, offsetPoint } from './routeGeometry';
import { ASCENT_LENGTH_ADVICE, ascentLengthFor, choiceSum, loopChoiceRows, outdoorPlus, resolveAscentLength, resolveDriveLimit, resolveLoopPriority, driveLimitMinutes, TREADMILL_LINE } from './routeClimbPlan';
import { MAP_FAILED_LINE, MAP_FETCHING_LINE, MAP_MISSING_LINE, mapMissing, mapMissingCalm, mapRetryLine, pickTransition, routeSheetParts } from './routeSheet';

const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const TARGET: RouteTarget = { distanceKm: 10, ascentM: 300 };

function feature(deg: number, meters: number, heightM?: number): TerrainFeature {
  const p = offsetPoint(START, deg, meters);
  return { kind: 'hill', lat: Math.round(p.lat * 1e4) / 1e4, lon: Math.round(p.lon * 1e4) / 1e4, distanceM: Math.round(meters), heightM };
}
const terrain = (...features: TerrainFeature[]): NearbyTerrain => ({ source: 'osm', fetchedAt: '2026-11-20T08:00:00.000Z', place: { name: '', lat: 52.1, lon: 5.9 }, radiusM: 3000, features });
const NOW = new Date('2026-11-25T08:00:00.000Z');

// A straight line per call, a point per 25 m: flat, then the last `climbLen` metres rise
// `height`. `per` gives each target its own hill.
function fakeRoute(per: { at: RoutePoint; height: number; climbLen: number }[]): RouteFn & { calls: number } {
  const fn = (async (waypoints: RoutePoint[]): Promise<RouteAnswer> => {
    fn.calls++;
    const points: RoutePoint[] = [];
    const a = waypoints[0];
    const b = waypoints[waypoints.length - 1];
    const hill = waypoints.length === 2 ? [...per].sort((x, y) => metersBetween(x.at, b) - metersBetween(y.at, b))[0] : undefined;
    const len = metersBetween(a, b);
    const steps = Math.max(1, Math.round(len / 25));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const left = len * (1 - t);
      const climb = hill ? Math.max(0, 1 - left / hill.climbLen) * hill.height : 0;
      points.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, ele: 20 + climb });
    }
    return { ok: true, line: { source: 'brouter', points } };
  }) as RouteFn & { calls: number };
  fn.calls = 0;
  return fn;
}

// A made-up hill of 54 m over 1690 m, its foot over 2.8 km away.
const FAR_HILL = feature(40, 4500, 54);
const farRoute = () => fakeRoute([{ at: FAR_HILL, height: 54, climbLen: 1690 }]);
const ok = (o: PlanOutcome) => (o.ok ? o.proposal : undefined);

describe('the long approach eats the elevation gain', () => {
  it('before: without a choice the distance wins silently (2 times, far under 300 hm)', async () => {
    const p = ok(await proposeSimple({ start: START, target: TARGET, terrain: terrain(FAR_HILL) }, farRoute()));
    expect(p?.repeats).toBe(2);
    expect(p!.ascentM).toBeLessThan(150);
  });

  it('after: Hoogtemeters halen stays within 1,3 times the distance and says there is less elevation gain in it', async () => {
    // Without a distance limit this gave six repeats and 19.8 km for a 10 km training.
    const plans = await proposeRoutes({ start: START, target: TARGET, terrain: terrain(FAR_HILL), loop: { priority: 'ascent', driveLimitMin: 30 }, now: NOW }, farRoute());
    const p = ok(plans.simple)!;
    expect(p.distanceM).toBeLessThanOrEqual(1.3 * TARGET.distanceKm * 1000);
    expect(p.repeats).toBe(3);
    expect(p.ascentCapped).toBe(true);
    expect(p.footStartM).toBeGreaterThan(2000);
    // The loop starts at the foot, not at your place.
    expect(metersBetween(p.points[0], START)).toBeGreaterThan(2000);
    const notes = proposalNotes(p, TARGET);
    expect(notes[0]).toMatch(/^Begint bij de voet van de helling, .* minuten rijden/);
    expect(notes).toContain(ascentCappedLine(TARGET));
  });

  it('Longer for elevation gain: a wider limit gives more repeats, the sentence names the chosen limit', async () => {
    const at = async (maxLengthFactor?: number) => ok((await proposeRoutes({ start: START, target: TARGET, terrain: terrain(FAR_HILL), loop: { priority: 'ascent', driveLimitMin: 30, ...(maxLengthFactor !== undefined ? { maxLengthFactor } : {}) }, now: NOW }, farRoute())).simple)!;
    const advice = await at(undefined);
    const same = await at(1.3);
    expect(same.repeats).toBe(advice.repeats);
    const wide = await at(2);
    expect(wide.repeats).toBeGreaterThan(advice.repeats!);
    expect(wide.distanceM).toBeLessThanOrEqual(2 * TARGET.distanceKm * 1000);
    expect(wide.distanceM).toBeGreaterThan(1.3 * TARGET.distanceKm * 1000);
    const tight = await at(1.2);
    expect(tight.distanceM).toBeLessThanOrEqual(1.2 * TARGET.distanceKm * 1000);
    expect(tight.ascentCapped).toBe(true);
    expect(proposalNotes(tight, TARGET)).toContain(ascentCappedLine(TARGET, 1.2));
    expect(ascentCappedLine(TARGET, 1.2)).toMatch(/meer dan 1,2 keer zo lang/);
    expect(ascentCappedLine(TARGET)).toMatch(/meer dan 1,3 keer zo lang/);
  });

  it('after: if the distance limit fits amply, Hoogtemeters halen gets more out of it than Afstand houden', async () => {
    const target: RouteTarget = { distanceKm: 14, ascentM: 300 };
    const plans = await proposeRoutes({ start: START, target, terrain: terrain(FAR_HILL), loop: { priority: 'ascent', driveLimitMin: 30 }, now: NOW }, farRoute());
    const a = ok(plans.simple)!;
    const d = ok(plansWithPriority(plans, 'distance', target).simple)!;
    expect(d.repeats).toBe(4);
    expect(a.repeats).toBe(5);
    expect(a.distanceM).toBeLessThanOrEqual(1.3 * 14_000);
    expect(a.ascentCapped).toBe(true);
    expect(d.ascentCapped).toBeUndefined();
    const rows = loopChoiceRows(plans, target, 'ascent', 'ascent');
    expect(rows.map((r) => r.label)).toEqual(['Hoogtemeters halen', 'Afstand houden']);
  });

  it('cut off at the highest number of repeats also gives a sentence, with the real reason', async () => {
    const small = feature(200, 900, 12);
    const route = fakeRoute([{ at: small, height: 12, climbLen: 150 }]);
    const plans = await proposeRoutes({ start: START, target: TARGET, terrain: terrain(small), loop: { priority: 'ascent', driveLimitMin: 30, maxLengthFactor: 2 }, now: NOW }, route);
    const p = ok(plans.simple)!;
    expect(p.repeats).toBe(MAX_REPEATS);
    expect(p.ascentM).toBeLessThan(300);
    expect(p.ascentCapped).toBe(true);
    const notes = proposalNotes(p, TARGET);
    expect(notes).toContain(ascentRepeatsLine(TARGET));
    expect(notes).not.toContain(ascentCappedLine(TARGET, 2));
  });

  it('a slope that does reach the elevation gain within the limit does not get the sentence', async () => {
    const steep = feature(200, 2500, 120);
    const route = fakeRoute([{ at: steep, height: 120, climbLen: 1500 }]);
    const plans = await proposeRoutes({ start: START, target: TARGET, terrain: terrain(steep), loop: { priority: 'ascent', driveLimitMin: 30 }, now: NOW }, route);
    const p = ok(plans.simple)!;
    expect(p.ascentM).toBeGreaterThanOrEqual(300);
    expect(p.ascentCapped).toBeUndefined();
  });

  it('after: Afstand houden stays at 10 km and says the sum; no silent choice', async () => {
    const plans = await proposeRoutes({ start: START, target: TARGET, terrain: terrain(FAR_HILL), loop: { priority: 'ascent', driveLimitMin: 30 }, now: NOW }, farRoute());
    const d = ok(plansWithPriority(plans, 'distance', TARGET).simple)!;
    expect(d.repeats).toBe(3);
    expect(Math.abs(d.distanceM - 10_000)).toBeLessThan(1000);
    expect(d.ascentM).toBeLessThan(300);
  });

  it('the steepest slope goes first, not the nearest', async () => {
    const gentle = feature(90, 1500, 60);
    const steep = feature(200, 2500, 40);
    const route = fakeRoute([{ at: gentle, height: 60, climbLen: 1500 }, { at: steep, height: 40, climbLen: 300 }]);
    const plans = await proposeRoutes({ start: START, target: TARGET, terrain: terrain(gentle, steep), loop: { priority: 'ascent' }, now: NOW }, route);
    const p = ok(plans.simple)!;
    expect(p.climbLengthM).toBeLessThan(400);
    // Round loop at most three, out and back at most three.
    expect(route.calls).toBeLessThanOrEqual(1 + 3 + 3);
  });

  it('drive time 0 (no driving): a foot you do not walk to stays approach', () => {
    expect(footReachable(5000, 0)).toBe(false);
    expect(footReachable(1500, 0)).toBe(true);
    expect(footReachable(5000, undefined)).toBe(true);
    const line = Array.from({ length: 241 }, (_, i) => ({ ...offsetPoint(START, 0, i * 25), ele: 20 + Math.max(0, (i - 200) * 1.5) }));
    const noDrive = composeSimple({ source: 'brouter', points: line }, TARGET, { priority: 'ascent', driveLimitMin: 0 });
    expect(noDrive?.footStartM).toBeUndefined();
    expect(metersBetween(noDrive!.points[0], START)).toBeLessThan(1);
  });

  it('the line about the foot: nearby walk or drive, far away drive', () => {
    expect(footStartLine({ footStartM: 1800 })).toBe('Begint bij de voet van de helling, 1,8 km van je plek: 24 minuten lopen of 2 minuten rijden.');
    expect(footStartLine({ footStartM: 12_000 })).toBe('Begint bij de voet van de helling, 15 minuten rijden van je plek.');
    expect(footStartLine({})).toBeUndefined();
  });

  it('the sum names the count as a number', () => {
    expect(choiceSum({ distanceM: 14_400, ascentM: 304, repeats: 4 })).toBe('14,4 km, 300 hoogtemeters: 4 keer op en neer');
    expect(choiceSum({ distanceM: 9100, ascentM: 112 })).toBe('9,1 km, 110 hoogtemeters');
  });
});

describe('without a map', () => {
  it('no map: the line at the top, with Opnieuw proberen, and "steilste" nowhere', async () => {
    const plans = await proposeRoutes({ start: START, target: TARGET, loop: { priority: 'ascent' }, now: NOW }, farRoute());
    expect(plans.map).toBe('none');
    expect(mapMissing(plans)).toBe(true);
    const parts = routeSheetParts('plans', { anyOk: true, anyFailed: false, mapMissing: true });
    expect(parts[0]).toBe('mapMissing');
    for (const o of [plans.simple, plans.adventure]) if (o.ok) expect(proposalNotes(o.proposal, TARGET).join(' ')).not.toMatch(/steilste/);
    expect(mapRetryLine('idle')).toBe(MAP_MISSING_LINE);
    // Retrying with the same error gives a new sentence: the second try names itself.
    // Without internet nothing pushes you to try again, unless the training needs the hills.
    const offline = { at: '2026-10-31T08:00:00.000Z', tries: [{ server: 'main' as const, kind: 'offline' as const, ms: 1 }] };
    expect(mapRetryLine('idle', 1, offline)).not.toContain('opnieuw');
    expect(mapMissingCalm('idle', offline, { ascentM: 0 })).toBe(true);
    expect(mapMissingCalm('idle', offline, { ascentM: 200 })).toBe(false);
    expect(mapMissingCalm('failed', offline, { ascentM: 0 })).toBe(false);
    expect(mapMissingCalm('idle', undefined, { ascentM: 0 })).toBe(false);
    expect(mapRetryLine('failed', 1)).toBe(MAP_FAILED_LINE);
    expect(mapRetryLine('failed', 2)).not.toBe(mapRetryLine('failed', 1));
    expect(mapRetryLine('failed', 3)).not.toBe(mapRetryLine('failed', 2));
    expect(mapRetryLine('failed', 2)).toContain('weer niet');
    expect(mapRetryLine('busy')).toBe(MAP_FETCHING_LINE);
    expect(mapRetryLine('failed')).toBe(MAP_FAILED_LINE);
  });

  it('an old map is no missing map', () => {
    expect(mapMissing({ map: 'old' })).toBe(false);
    expect(mapMissing(undefined)).toBe(false);
  });

  it('without the new parts the order stays as it was', () => {
    expect(routeSheetParts('plans', { anyOk: true, anyFailed: false })).toEqual(['map', 'loops', 'chosen', 'adjust', 'found', 'sources']);
    expect(routeSheetParts('plans', { anyOk: true, anyFailed: false, priority: true, plus: true })).toEqual(['map', 'loops', 'priority', 'plus', 'chosen', 'adjust', 'found', 'sources']);
  });
});

// Made-up places.
function spot(id: string, kind: string, deg: number, km: number, climbM: number, uses: TrainingSpot['uses']): TrainingSpot {
  const p = offsetPoint(START, deg, km * 1000);
  return { id, name: id === 'trap-a' ? 'Trap A' : id === 'heuvel-b' ? 'Heuvel B' : 'Heuvel C', place: '', province: '', lat: p.lat, lon: p.lon, coordType: 'start', kind, climbM, example: '', uses, terrain: '', access: '', tip: '', sources: [] };
}
const TRAP = spot('trap-a', 'Trap in een oude groeve', 0, 8, 26, ['trap', 'bergop']);
const HILL = spot('heuvel-b', 'Stuwwal', 90, 14, 40, ['bergop', 'bergaf']);
const FAR = spot('heuvel-c', 'Stuwwal', 180, 60, 60, ['bergop']);

describe('outdoors plus a slope, stairs or the treadmill', () => {
  const flat = { distanceM: 10_000, ascentM: 110 };

  it('flat area: a real slope within the drive time goes before stairs that are closer', () => {
    const row = outdoorPlus({ outdoor: flat, target: TARGET, from: START, spots: [TRAP, HILL, FAR], driveLimitMin: 30 });
    expect(row?.kind).toBe('spot');
    if (row?.kind !== 'spot') return;
    expect(row.title).toBe('Buiten plus een helling');
    expect(row.spotId).toBe('heuvel-b');
    expect(row.facts).toBe('Buiten 10 km, 110 hoogtemeters. Daarna Heuvel B, 5 keer op en neer, 200 hoogtemeters.');
    expect(row.sum).toBe('Samen 10 km en 310 hoogtemeters.');
    expect(row.spotLine).toMatch(/^Heuvel B, 40 m per keer, \d+ minuten rijden\.$/);
  });

  it('says the plan in two sentences about the offered hill, with the times up of its tile for all the climb', () => {
    const run: RouteTarget = { distanceKm: 6, ascentM: 110, run: { paceSecKm: 360, flatKm: 6, minutes: 36 } };
    const near = { ...spot('heuvel-b', 'Stuwwal', 90, 1, 30, ['bergop']), name: 'Heuvel B', climbs: [{ lengthM: 1400 }] as never };
    const row = outdoorPlus({ outdoor: { distanceM: 5_000, ascentM: 0 }, target: run, from: START, spots: [TRAP, near], driveLimitMin: 30, preferId: 'heuvel-b' });
    expect(row?.kind === 'spot' && row.spotId).toBe('heuvel-b');
    expect(row?.brief).toMatch(/^Eerst [\d,]+ km buiten, dan 1\u00a0keer omhoog bij Heuvel B\. In je 36 minuten haal je zo 30 van de 110\u00a0m, en voor alle 110\u00a0m ga je er 4\u00a0keer op\.$/);
  });
  it('with room enough the second sentence only says what you get', () => {
    const row = outdoorPlus({ outdoor: flat, target: TARGET, from: START, spots: [HILL], driveLimitMin: 30 });
    expect(row?.brief).toBe('Eerst 10 km buiten, dan 5\u00a0keer omhoog bij Heuvel B. Je haalt dan 310 van de 300\u00a0m.');
  });
  it('without a slope: the stairs', () => {
    const row = outdoorPlus({ outdoor: flat, target: TARGET, from: START, spots: [TRAP], driveLimitMin: 30 });
    expect(row?.kind === 'spot' && row.title).toBe('Buiten plus een trap');
    expect(row?.kind === 'spot' && row.facts).toBe('Buiten 10 km, 110 hoogtemeters. Daarna Trap A, 8 keer op en neer, 210 hoogtemeters.');
  });

  it('nothing within the drive time: the treadmill, with the sentence about the watch', () => {
    const row = outdoorPlus({ outdoor: flat, target: TARGET, from: START, spots: [FAR], driveLimitMin: 30 });
    expect(row?.kind).toBe('treadmill');
    if (row?.kind !== 'treadmill') return;
    expect(row.title).toBe('Buiten plus de loopband');
    expect(row.facts).toBe('Buiten 10 km, 110 hoogtemeters. Daarna 25 minuten op de loopband op 10 procent, 190 hoogtemeters.');
    expect(row.noSpotLine).toBe('Binnen 30 minuten rijden staat geen trap of helling in de gids.');
    expect(row.info).toBe(TREADMILL_LINE);
  });

  it('not every place was read: a hill that is there counts, but "there is none" is not said', () => {
    const ask = { outdoor: flat, target: TARGET, from: START, driveLimitMin: 30, spotsIncomplete: true };
    expect(outdoorPlus({ ...ask, spots: [HILL] })?.kind).toBe('spot');
    expect(outdoorPlus({ ...ask, spots: [] })).toBeUndefined();
  });

  it('drive time 0: only what can be reached on foot', () => {
    const row = outdoorPlus({ outdoor: flat, target: TARGET, from: START, spots: [TRAP, HILL], driveLimitMin: 0 });
    expect(row?.kind).toBe('treadmill');
    expect(row?.kind === 'treadmill' && row.noSpotLine).toBe('Lopend te bereiken staat geen trap of helling in de gids.');
  });

  it('no limit: far away too', () => {
    const row = outdoorPlus({ outdoor: flat, target: TARGET, from: START, spots: [FAR], driveLimitMin: undefined });
    expect(row?.kind === 'spot' && row.spotId).toBe('heuvel-c');
  });

  it('not with enough elevation outdoors, not without elevation gain and not for an own walk', () => {
    expect(outdoorPlus({ outdoor: { distanceM: 10_000, ascentM: 230 }, target: TARGET, from: START, spots: [TRAP], driveLimitMin: 30 })).toBeUndefined();
    expect(outdoorPlus({ outdoor: flat, target: { distanceKm: 10, ascentM: 0 }, from: START, spots: [TRAP], driveLimitMin: 30 })).toBeUndefined();
    expect(outdoorPlus({ outdoor: flat, target: { ...TARGET, plannedWalk: true }, from: START, spots: [TRAP], driveLimitMin: 30 })).toBeUndefined();
  });

  it('no loop outdoors: the row says so', () => {
    const row = outdoorPlus({ outdoor: undefined, target: TARGET, from: START, spots: [HILL], driveLimitMin: 30 });
    expect(row?.facts).toMatch(/^Buiten vind je geen route\. Daarna Heuvel B, 8 keer op en neer/);
  });
});

describe('outdoors plus a slope stays around the distance of the training', () => {
  // A loop of 9.2 km with little height and a 32 m hill 3 km by road.
  const near = (km: number, lengthM: number): TrainingSpot => ({ ...spot('heuvel-b', 'Stuwwal', 90, km, 32, ['bergop', 'bergaf']), climbs: [{ lengthM } as NonNullable<TrainingSpot['climbs']>[number]] });

  it('the way there and the going up and down count; if it does not fit, fewer times and an honest line', () => {
    const row = outdoorPlus({ outdoor: { distanceM: 9_200, ascentM: 20 }, target: TARGET, from: START, spots: [near(2.3, 660)], driveLimitMin: 30 });
    expect(row?.kind).toBe('spot');
    if (row?.kind !== 'spot') return;
    expect(row.spotLine).toMatch(/36 minuten lopen\.$/);
    expect(row.facts).toBe('Geen route buiten: je loopt alleen de helling. Heuvel B, 3 keer op en neer, 100 hoogtemeters. Erheen en terug: 6 km. Meer past niet in 10 km: je mist ongeveer 200 hoogtemeters.');
    expect(row.sum).toBe('Samen 10 km en 100 hoogtemeters.');
  });

  it('if it does fit, the outdoor loop gets shorter and together the distance stays', () => {
    const row = outdoorPlus({ outdoor: { distanceM: 9_200, ascentM: 20 }, target: TARGET, from: START, spots: [near(0.8, 150)], driveLimitMin: 30 });
    if (row?.kind !== 'spot') throw new Error('geen helling');
    // 9 times 300 m plus 2 km there and back: outside stays 5.3 km.
    expect(row.facts).toBe('Buiten 5,3 km, 10 hoogtemeters. Daarna Heuvel B, 9 keer op en neer, 290 hoogtemeters. Erheen en terug: 2 km.');
    expect(row.sum).toBe('Samen 10 km en 300 hoogtemeters.');
  });
});

describe('the other branches', () => {
  const withLength = (s: TrainingSpot, lengthM: number): TrainingSpot => ({ ...s, climbs: [{ lengthM } as NonNullable<TrainingSpot['climbs']>[number]] });

  it('when driving the road does not count; the outdoor loop gets shorter by the going up and down', () => {
    const row = outdoorPlus({ outdoor: { distanceM: 10_000, ascentM: 110 }, target: TARGET, from: START, spots: [withLength(HILL, 250)], driveLimitMin: 30 });
    if (row?.kind !== 'spot') throw new Error('geen helling');
    expect(row.facts).toBe('Buiten 7,5 km, 80 hoogtemeters. Daarna Heuvel B, 5 keer op en neer, 200 hoogtemeters.');
    expect(row.sum).toBe('Samen 10 km en 280 hoogtemeters.');
  });

  it('driving and the climb fills everything: no loop outdoors, and text and sum say the same', () => {
    const row = outdoorPlus({ outdoor: { distanceM: 10_000, ascentM: 110 }, target: TARGET, from: START, spots: [withLength(HILL, 1_000)], driveLimitMin: 30 });
    if (row?.kind !== 'spot') throw new Error('geen helling');
    expect(row.facts).toBe('Geen route buiten: je loopt alleen de helling. Heuvel B, 5 keer op en neer, 200 hoogtemeters.');
    expect(row.sum).toBe('Samen 10 km en 200 hoogtemeters.');
  });

  it('without the length of the climb and without distance: no limit and no shortfall line', () => {
    const row = outdoorPlus({ outdoor: undefined, target: { distanceKm: 0, ascentM: 300 }, from: START, spots: [HILL], driveLimitMin: 30 });
    if (row?.kind !== 'spot') throw new Error('geen helling');
    expect(row.facts).toBe('Buiten vind je geen route. Daarna Heuvel B, 8 keer op en neer, 320 hoogtemeters.');
    const long = outdoorPlus({ outdoor: undefined, target: { distanceKm: 0, ascentM: 300 }, from: START, spots: [withLength(HILL, 500)], driveLimitMin: 30 });
    expect(long?.kind === 'spot' && long.facts).not.toMatch(/Meer past niet/);
  });
});

describe('settings and movement', () => {
  it('Wat gaat voor in een route: advice follows the training', () => {
    expect(resolveLoopPriority(undefined, TARGET)).toBe('ascent');
    expect(resolveLoopPriority(undefined, { distanceKm: 10, ascentM: 0 })).toBe('distance');
    expect(resolveLoopPriority('distance', TARGET)).toBe('distance');
    expect(resolveLoopPriority('iets', TARGET)).toBe('ascent');
  });

  it('Longer for elevation gain: advice 1,3; an old back-up without the field or a strange value gives the advice', () => {
    expect(resolveAscentLength(undefined)).toBe(1.3);
    expect(ASCENT_LENGTH_ADVICE).toBe(MAX_LOOP_DISTANCE_FACTOR);
    expect(resolveAscentLength(1.7)).toBe(1.3);
    expect(resolveAscentLength('2')).toBe(1.3);
    expect(resolveAscentLength(1.2)).toBe(1.2);
    expect(resolveAscentLength(1.5)).toBe(1.5);
    expect(resolveAscentLength(2)).toBe(2);
  });

  it('for running the advice is 1, for walking 1,3; a chosen value applies to both', () => {
    expect(ascentLengthFor(undefined, true)).toBe(1);
    expect(ascentLengthFor(undefined, false)).toBe(1.3);
    expect(ascentLengthFor('2', true)).toBe(1);
    expect(ascentLengthFor(1.5, true)).toBe(1.5);
    expect(ascentLengthFor(1.5, false)).toBe(1.5);
    expect(ascentLengthFor(1, false)).toBe(1);
  });

  it('a run training with 300 hm in flat country stays within the distance, with the sentence; set longer gives the old length', async () => {
    const at = async (maxLengthFactor: number) => ok((await proposeRoutes({ start: START, target: TARGET, terrain: terrain(FAR_HILL), loop: { priority: 'ascent', driveLimitMin: 30, maxLengthFactor }, now: NOW }, farRoute())).simple)!;
    const run = await at(ascentLengthFor(undefined, true));
    expect(run.distanceM).toBeLessThanOrEqual(TARGET.distanceKm * 1000 * (1 + CLOSE_ENOUGH));
    expect(run.ascentCapped).toBe(true);
    expect(proposalNotes(run, TARGET)).toContain(ascentCappedLine(TARGET, 1));
    expect(ascentCappedLine(TARGET, 1)).toMatch(/^Minder hoogtemeters dan de 300 die je vroeg/);
    const longer = await at(ascentLengthFor(2, true));
    expect(longer.repeats).toBeGreaterThan(run.repeats!);
    expect(longer.distanceM).toBeGreaterThan(run.distanceM);
    // Walking keeps the 1.3 advice.
    const walk = await at(ascentLengthFor(undefined, false));
    expect(walk.repeats).toBe(3);
    expect(walk.distanceM).toBe((await at(1.3)).distanceM);
  });

  it('Rijtijd naar heuvels: advice 30 minutes, Geen grens is no number', () => {
    expect(resolveDriveLimit(undefined)).toBe(30);
    expect(resolveDriveLimit(17)).toBe(30);
    expect(driveLimitMinutes(resolveDriveLimit('free'))).toBeUndefined();
    expect(driveLimitMinutes(resolveDriveLimit(0))).toBe(0);
  });

  it('Rustig and Uit: the choice rows are at the end state at once', () => {
    expect(pickTransition('calm')).toBe('none');
    expect(pickTransition('off')).toBe('none');
    expect(pickTransition('full')).toMatch(/150ms ease-out/);
  });
});
