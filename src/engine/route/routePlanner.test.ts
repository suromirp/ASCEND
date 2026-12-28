import { loopMark, loopLines } from './routeSheet';
import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint, RouteProposal } from '../../models/route';
import { lineLength, metersBetween, offsetPoint } from './routeGeometry';
import { ADVISED_ASCENT_LEAN, CLOSE_ENOUGH, SHORT_LIMIT, MAX_ROUTE_CALLS, MAX_VIAS } from './planner/planInput';
import { ascentMiss, missScore } from './planner/loopScore';
import { chosenRepeats, repeatsForAscent, composeOutAndBack, composeSimple } from './planner/hillRepeats';
import { ascentNotice, SUBSTITUTE_LINE, searchLines, terrainFound, mapAgeLine } from './planner/outcomeNotes';
import { adventureVias } from './planner/loopVias';
import { climbOnLine, cutAt, tallestClimbLine } from './planner/lineClimbs';
import { proposalFacts, proposalNotes, proposalTitle, LONGER_WALK_LEAD, longerWalkLine, walkBasisLine, walkFitLine } from './planner/proposalText';
import { proposeAdventure } from './planner/roundLoop';
import { proposeRoutes } from './planner/proposeRoutes';
import { proposeSimple, simpleCandidates } from './planner/outAndBack';

// Everything here is made up.
const START: RoutePoint = { lat: 52.1, lon: 5.9 };

function feature(kind: TerrainFeature['kind'], deg: number, meters: number, heightM?: number): TerrainFeature {
  const p = offsetPoint(START, deg, meters);
  return { kind, lat: Math.round(p.lat * 1e4) / 1e4, lon: Math.round(p.lon * 1e4) / 1e4, distanceM: Math.round(meters), heightM };
}
const terrain = (...features: TerrainFeature[]): NearbyTerrain => ({ source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: 52.1, lon: 5.9 }, radiusM: 3000, features });

// A straight line between points, a point per 25 m: flat, the last `climbLen` metres rise
// `height`.
function fakeRoute(opts: { height?: number; climbLen?: number; answers?: (RouteAnswer | undefined)[] } = {}): RouteFn & { calls: RoutePoint[][] } {
  const calls: RoutePoint[][] = [];
  const fn = (async (waypoints: RoutePoint[]): Promise<RouteAnswer> => {
    calls.push(waypoints);
    const canned = opts.answers?.[calls.length - 1];
    if (canned) return canned;
    const points: RoutePoint[] = [];
    for (let w = 1; w < waypoints.length; w++) {
      const a = waypoints[w - 1];
      const b = waypoints[w];
      const len = metersBetween(a, b);
      const steps = Math.max(1, Math.round(len / 25));
      for (let i = w === 1 ? 0 : 1; i <= steps; i++) {
        const t = i / steps;
        const left = len * (1 - t);
        const climb = opts.height && waypoints.length === 2 ? Math.max(0, 1 - left / (opts.climbLen ?? 500)) * opts.height : 0;
        points.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, ele: 20 + climb });
      }
    }
    return { ok: true, line: { source: 'brouter', points } };
  }) as RouteFn & { calls: RoutePoint[][] };
  fn.calls = calls;
  return fn;
}

describe('Simpel: the same slope up and down', () => {
  const hills = terrain(feature('hill', 40, 1500, 50), feature('hill', 200, 2800, 30), feature('hill', 300, 600, 8));

  it('finds the slope on a line: from the last valley to the summit', () => {
    const points = [20, 20, 21, 20, 30, 45, 60, 70].map((ele, i) => ({ ...offsetPoint(START, 0, i * 100), ele }));
    const climb = climbOnLine(points);
    expect(climb).toMatchObject({ foot: 3, top: 7 });
    expect(climb?.heightM).toBe(50);
    expect(climb?.lengthM).toBeCloseTo(400, 0);
  });

  it('a line without elevation or with a bump of a few metres has no slope', () => {
    expect(climbOnLine([START, offsetPoint(START, 0, 500)])).toBeUndefined();
    expect(climbOnLine([20, 22, 26, 27].map((ele, i) => ({ ...offsetPoint(START, 0, i * 100), ele })))).toBeUndefined();
  });

  it('repeats the slope until the elevation gain is there', async () => {
    const route = fakeRoute({ height: 50, climbLen: 500 });
    const out = await proposeSimple({ start: START, target: { distanceKm: 9, ascentM: 300 }, terrain: hills }, route);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const p = out.proposal;
    expect(p.repeats).toBe(6);
    expect(p.ascentM).toBeGreaterThan(285);
    expect(p.ascentM).toBeLessThanOrEqual(300);
    expect(p.climbM).toBeGreaterThan(47);
    // 2 × 1 km approach and 6 × 2 × 500 m hill.
    expect(p.distanceM).toBeGreaterThan(7700);
    expect(p.distanceM).toBeLessThan(8000);
    // The loop starts and ends at the start point.
    expect(metersBetween(p.points[0], p.points[p.points.length - 1])).toBeLessThan(1);
    expect(proposalTitle(p)).toBe('6 × de helling op en af');
    expect(proposalFacts(p)).toBe('8 km · 300 hoogtemeters');
    expect(proposalNotes(p, { distanceKm: 9, ascentM: 300 })).toEqual(['Gemarkeerd op de kaart: hier 6 keer op, 50 m omhoog over 500 m.', 'Op dezelfde helling kan je horloge naar het verkeerde stuk springen.', '8 km, korter dan de 9 km van je training.']);
  });

  it('a point without elevation counts nowhere, not as low either', () => {
    const points = [0, 0, 0, undefined, 2, 10, 20, 30].map((ele, i) => ({ ...offsetPoint(START, 0, i * 100), ...(ele === undefined ? {} : { ele }) }));
    const climb = climbOnLine(points);
    expect(climb).toMatchObject({ foot: 2, top: 7, heightM: 30 });
    const p = composeSimple({ source: 'valhalla', points }, { distanceKm: 6, ascentM: 120 });
    expect(p?.repeats).toBe(4);
    expect(Number.isFinite(p?.ascentM)).toBe(true);
  });

  it('a line with elevation from Lidar tiles counts with 2 m and takes the source along', () => {
    // A 40 m hill with 3 m ripples: above the Lidar threshold, below a model's.
    const eles = [0, 0, 10, 7, 17, 14, 24, 21, 31, 28, 40];
    const points = eles.map((ele, i) => ({ ...offsetPoint(START, 0, i * 60), ele }));
    const height = { source: 'mapterhorn' as const, kind: 'lidar' as const, checked: 'pdok' as const };
    const fromTiles = composeSimple({ source: 'brouter', points, height }, { distanceKm: 4, ascentM: 100 });
    const fromPlanner = composeSimple({ source: 'brouter', points }, { distanceKm: 4, ascentM: 100 });
    expect(fromTiles?.height).toEqual(height);
    expect(fromPlanner?.height).toBeUndefined();
    // Per repeat the tile line counts the ripples (52 m), the planner's does not (40 m).
    const perRepeat = (p: typeof fromTiles) => (p ? p.ascentM / (p.repeats ?? 1) : 0);
    expect(perRepeat(fromTiles)).toBeGreaterThan(perRepeat(fromPlanner));
  });

  it('an empty line or one point gives no loop', () => {
    expect(composeSimple({ source: 'brouter', points: [] }, { distanceKm: 6, ascentM: 100 })).toBeUndefined();
    expect(composeSimple({ source: 'brouter', points: [{ ...START, ele: 5 }] }, { distanceKm: 6, ascentM: 100 })).toBeUndefined();
    expect(composeOutAndBack({ source: 'brouter', points: [START] }, { distanceKm: 6, ascentM: 0 })).toBeUndefined();
  });

  it('the highest slope on a line can be lower than an earlier summit', () => {
    const points = [100, 120, 60, 0, 30, 60].map((ele, i) => ({ ...offsetPoint(START, 0, i * 200), ele }));
    const line = tallestClimbLine(points);
    expect(line).toHaveLength(6);
    expect(composeSimple({ source: 'brouter', points: line! }, { distanceKm: 8, ascentM: 200 })?.climbM).toBe(60);
  });

  it('a hill that is too low (under 10 m) does not take part', () => {
    const picks = simpleCandidates({ start: START, target: { distanceKm: 9, ascentM: 300 }, terrain: hills });
    expect(picks).toHaveLength(2);
  });

  it('the distance limits the number of repeats', () => {
    const route = { source: 'brouter' as const, points: Array.from({ length: 61 }, (_, i) => ({ ...offsetPoint(START, 0, i * 25), ele: 20 + Math.max(0, i - 40) }) ) };
    // A 20 m hill of 500 m: 1000 m would be 50 times; 6 km allows 7.
    const p = composeSimple(route, { distanceKm: 6, ascentM: 1000 });
    expect(p?.repeats).toBe(7);
    expect(p!.distanceM).toBeLessThanOrEqual(9000);
  });

  it('without elevation gain: out and back over the same path, at the distance of the training', async () => {
    const route = fakeRoute();
    const out = await proposeSimple({ start: START, target: { distanceKm: 6, ascentM: 0 }, terrain: terrain(feature('dirt_path', 90, 3500)) }, route);
    expect(out.ok && out.proposal.repeats).toBeUndefined();
    if (!out.ok) return;
    expect(out.proposal.distanceM).toBeCloseTo(6000, -1);
    expect(proposalTitle(out.proposal)).toBe('Heen en terug over hetzelfde pad');
    expect(proposalFacts(out.proposal)).toBe('6 km · vrijwel vlak');
    expect(route.calls).toHaveLength(1);
  });

  it('without hills nearby: no loop, and no call', async () => {
    const route = fakeRoute();
    const out = await proposeSimple({ start: START, target: { distanceKm: 9, ascentM: 300 }, terrain: terrain() }, route);
    expect(out).toEqual({ ok: false, reason: 'nothing' });
    expect(route.calls).toHaveLength(0);
  });

  it('without network it stops after the first call', async () => {
    const route = fakeRoute({ answers: [{ ok: false, reason: 'offline' }] });
    const out = await proposeSimple({ start: START, target: { distanceKm: 9, ascentM: 300 }, terrain: hills }, route);
    expect(out).toEqual({ ok: false, reason: 'offline' });
    expect(route.calls).toHaveLength(1);
  });

  it('cuts a line at a distance', () => {
    const line = [START, offsetPoint(START, 0, 1000)].map((p, i) => ({ ...p, ele: i * 10 }));
    const cut = cutAt(line, 250);
    expect(lineLength(cut)).toBeCloseTo(250, 0);
    expect(cut[1].ele).toBeCloseTo(2.5, 1);
  });
});

describe('Avontuurlijk: one loop along different slopes', () => {
  const around = terrain(
    feature('hill', 20, 1400, 40), feature('hill', 110, 1600, 30), feature('hill', 200, 1500, 25), feature('hill', 290, 1300, 35),
    feature('dirt_path', 65, 1500), feature('dirt_path', 155, 1200), feature('hill', 20, 1450, 20), feature('hill', 250, 100, 60),
  );

  it('orders the points by direction, without duplicate places and nothing close to the start point', () => {
    const vias = adventureVias({ start: START, target: { distanceKm: 12, ascentM: 200 }, terrain: around });
    const angles = vias.map((v) => Math.round(v.angle));
    // In order around the start, beginning after the largest gap.
    const turned = angles.map((a) => (a - angles[0] + 360) % 360);
    expect([...turned].sort((a, b) => a - b)).toEqual(turned);
    expect(vias.filter((v) => Math.round(v.angle) === 20)).toHaveLength(1);
    expect(vias.every((v) => metersBetween(START, v) >= 250)).toBe(true);
    expect(vias.length).toBeLessThanOrEqual(MAX_VIAS);
  });

  it('thins out until the loop fits, and keeps slopes longer than paths', () => {
    const vias = adventureVias({ start: START, target: { distanceKm: 7, ascentM: 100 }, terrain: around });
    expect(vias.length).toBeLessThan(6);
    expect(vias.filter((v) => v.hill).length).toBeGreaterThanOrEqual(vias.filter((v) => !v.hill).length);
  });

  it('makes a loop that begins and ends at the start point, over three points on a circle (with a map too)', async () => {
    const route = fakeRoute();
    const out = await proposeAdventure({ start: START, target: { distanceKm: 10, ascentM: 0 }, terrain: around }, route);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const first = route.calls[0];
    expect(first[0]).toEqual(START);
    expect(first[first.length - 1]).toEqual(START);
    // The circle is the backbone; the map pulls on the points later.
    expect(first).toHaveLength(5);
    expect(out.proposal.repeatedShare).toBeLessThan(0.1);
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    expect(proposalTitle(out.proposal)).toMatch(/zonder stukken heen en terug$/);
  });

  it('a point without a path nearby: another direction with three points again, not one point fewer', async () => {
    const route = fakeRoute({ answers: [{ ok: false, reason: 'unmapped', waypoint: 1 }] });
    const out = await proposeAdventure({ start: START, target: { distanceKm: 10, ascentM: 0 }, terrain: around }, route);
    expect(out.ok).toBe(true);
    expect(route.calls[1]).toHaveLength(route.calls[0].length);
    expect(route.calls[1]).not.toContainEqual(route.calls[0][1]);
  });

  it('with nothing nearby: three points on a circle through the start point', async () => {
    const vias = adventureVias({ start: START, target: { distanceKm: 8, ascentM: 0 }, terrain: terrain() });
    expect(vias).toHaveLength(3);
    const route = fakeRoute();
    const out = await proposeAdventure({ start: START, target: { distanceKm: 8, ascentM: 0 } }, route);
    expect(out.ok && proposalTitle(out.proposal)).toBe('Route zonder stukken heen en terug');
  });

  it('never asks more often than the limit, even when no loop fits', async () => {
    const fail: RouteAnswer = { ok: false, reason: 'error' };
    const route = fakeRoute({ answers: [fail, fail, fail, fail, fail, fail] });
    const out = await proposeAdventure({ start: START, target: { distanceKm: 10, ascentM: 0 }, terrain: around }, route);
    expect(out).toEqual({ ok: false, reason: 'error' });
    expect(route.calls).toHaveLength(MAX_ROUTE_CALLS);
  });

  it('says so when the loop is shorter or climbs less than the training', async () => {
    const out = await proposeAdventure({ start: START, target: { distanceKm: 10, ascentM: 300 }, terrain: around }, fakeRoute());
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    // The notice sits on the loop and then among the lines.
    expect(proposalNotes({ ...out.proposal, notice: ascentNotice(out.proposal, { distanceKm: 10, ascentM: 300 }) }, { distanceKm: 10, ascentM: 300 })).toContain('Deze route stijgt 0 m; de training vraagt 300 m.');
    // Out and back gets a sentence, a round loop a number beside the distance.
    expect(proposalNotes({ ...out.proposal, style: 'simple', distanceM: 5000 }, { distanceKm: 10, ascentM: 0 })).toContain('5 km, korter dan de 10 km van je training.');
    expect(proposalNotes({ ...out.proposal, style: 'simple', distanceM: 14000 }, { distanceKm: 10.5, ascentM: 0 })).toContain('Langer dan de 10,5 km van je training.');
    expect(proposalNotes({ ...out.proposal, distanceM: 5000 }, { distanceKm: 10, ascentM: 0 }).some((n) => /korter dan|Langer dan/.test(n))).toBe(false);
    expect(loopMark({ ...out.proposal, points: [], distanceM: 14000 }, { distanceKm: 10.5, ascentM: 0 })?.text).toBe('+3,5 km');
  });
});

describe('proposeRoutes', () => {
  const hills = terrain(feature('hill', 40, 1500, 50), feature('hill', 160, 1400, 30), feature('hill', 280, 1600, 30));

  it('gives both loops, and the same input gives the same outcome', async () => {
    const input = { start: START, target: { distanceKm: 9, ascentM: 300 }, terrain: hills };
    const a = await proposeRoutes(input, fakeRoute({ height: 50 }));
    const b = await proposeRoutes(input, fakeRoute({ height: 50 }));
    expect(a.simple.ok && a.adventure.ok).toBe(true);
    expect(a).toEqual(b);
  });

  it('without a slope on the map the slope of Simpel comes from the adventurous loop, without an extra call', async () => {
    // The loop goes over a bump: 40 m up in the first third.
    const route = (async (waypoints: RoutePoint[]): Promise<RouteAnswer> => {
      const flatLine = await fakeRoute()(waypoints);
      if (!flatLine.ok) return flatLine;
      const n = flatLine.line.points.length;
      return { ok: true, line: { source: 'valhalla', points: flatLine.line.points.map((p, i) => ({ ...p, ele: 20 + 40 * Math.max(0, 1 - Math.abs(i / n - 0.33) / 0.15) })) } };
    }) as RouteFn;
    const plans = await proposeRoutes({ start: START, target: { distanceKm: 8, ascentM: 200 }, terrain: terrain() }, route);
    expect(plans.simple.ok && plans.simple.proposal.repeats).toBeGreaterThanOrEqual(3);
    expect(plans.simple.ok && plans.simple.proposal.source).toBe('valhalla');
  });

  it('never throws, not even when the route planner does', async () => {
    const route: RouteFn = () => Promise.reject(new Error('stuk'));
    const plans = await proposeRoutes({ start: START, target: { distanceKm: 9, ascentM: 300 }, terrain: hills }, route);
    expect(plans).toEqual({ simple: { ok: false, reason: 'error' }, adventure: { ok: false, reason: 'error' }, found: { hills: 3, unknown: 0, lower: 0, tallestM: 50, radiusM: 3000 } });
  });

  it('a walking training: the sentence and the number of the loop name what the training asks, not what fits in the duration', async () => {
    // The planner aims at less than the training asks (engine/goals/hikeTarget.ts).
    const hike = { distanceKm: 8, ascentM: 375, minutes: 180, packKg: 6, askedAscentM: 500 };
    expect(ascentNotice({ ascentM: 360 }, hike)).toBe('Deze route stijgt 360 m; de training vraagt 500 m.');
    expect(ascentNotice({ ascentM: 380 }, hike)).toBeUndefined();
    // Without askedAscentM (a run) as usual.
    expect(ascentNotice({ ascentM: 100 }, { distanceKm: 8, ascentM: 375 })).toBe('Deze route stijgt 100 m; de training vraagt 380 m.');
    const plans = await proposeRoutes({ start: START, target: hike, terrain: hills }, fakeRoute({ height: 50 }));
    const made = [plans.simple, plans.adventure].filter((o) => o.ok);
    expect(made.length).toBeGreaterThan(0);
    for (const o of made) if (o.ok) expect(o.proposal.targetAscentM).toBe(500);
  });

  it('no text with an em dash', async () => {
    const plans = await proposeRoutes({ start: START, target: { distanceKm: 9, ascentM: 300 }, terrain: hills }, fakeRoute({ height: 50 }));
    for (const o of [plans.simple, plans.adventure]) {
      if (!o.ok) continue;
      const all = [proposalTitle(o.proposal), proposalFacts(o.proposal), ...proposalNotes(o.proposal, { distanceKm: 20, ascentM: 900 })].join(' ');
      expect(all).not.toMatch(/[\u2013\u2014]/);
    }
  });
});

describe('Wat er gevonden is', () => {
  const hilly = { distanceKm: 10.5, ascentM: 300 };

  it('counts only the usable slopes, with the highest; without a map nothing, not a zero either', () => {
    expect(terrainFound(terrain(feature('hill', 40, 1500, 24), feature('hill', 200, 900, 12), feature('hill', 300, 600, 8), feature('steps', 10, 300)))).toEqual({ hills: 2, unknown: 0, lower: 1, tallestM: 24, radiusM: 3000 });
    // A hill of unknown height counts separately, not as a hill.
    expect(terrainFound(terrain(feature('hill', 40, 1500)))).toEqual({ hills: 0, unknown: 1, lower: 0, radiusM: 3000 });
    expect(terrainFound(terrain())).toEqual({ hills: 0, unknown: 0, lower: 0, radiusM: 3000 });
    expect(terrainFound(undefined)).toBeUndefined();
  });

  it('no slopes found: that is stated, with where else you get the height', async () => {
    const plans = await proposeRoutes({ start: START, target: hilly, terrain: terrain(feature('dirt_path', 90, 1200)) }, fakeRoute());
    expect(plans.found).toEqual({ hills: 0, unknown: 0, lower: 0, radiusM: 3000 });
    expect(plans.simple.ok).toBe(false);
    // The loop says what is nearby itself; on top only where else to get the height.
    expect(searchLines(plans, hilly)).toEqual([SUBSTITUTE_LINE]);
    expect(plans.adventure.ok && plans.adventure.proposal.notice).toBe('Geen heuvels op loopafstand, binnen 3 km. Deze route stijgt 0 m; de training vraagt 300 m.');
  });

  it('slopes found but no usable proposal: the count, the highest and the substitute', async () => {
    const plans = await proposeRoutes({ start: START, target: hilly, terrain: terrain(feature('hill', 40, 1500, 24), feature('hill', 160, 1400, 14), feature('hill', 300, 600, 8)) }, fakeRoute());
    expect(plans.simple).toEqual({ ok: false, reason: 'nothing' });
    expect(searchLines(plans, hilly)).toEqual([SUBSTITUTE_LINE]);
    expect(plans.adventure.ok && plans.adventure.proposal.notice).toBe('De hoogste helling dichtbij ligt 24 m boven je plek. Deze route stijgt 0 m; de training vraagt 300 m.');
  });

  it('a loop that reaches the height: no substitute and no notice on that loop', async () => {
    const plans = await proposeRoutes({ start: START, target: { distanceKm: 9, ascentM: 300 }, terrain: terrain(feature('hill', 40, 1500, 50)) }, fakeRoute({ height: 50 }));
    expect(plans.simple.ok).toBe(true);
    expect(plans.simple.ok && plans.simple.proposal.notice).toBeUndefined();
    expect(searchLines(plans, { distanceKm: 9, ascentM: 300 })).not.toContain(SUBSTITUTE_LINE);
    // Without a notice on a loop the count is on top.
    const both = { ...plans, adventure: plans.simple };
    expect(searchLines(both, { distanceKm: 9, ascentM: 300 })).toEqual(['Eén helling in de buurt op de kaart, 50 m boven je plek.']);
  });

  it('a flat training gets no explanation about slopes', async () => {
    const plans = await proposeRoutes({ start: START, target: { distanceKm: 6, ascentM: 0 }, terrain: terrain() }, fakeRoute());
    expect(searchLines(plans, { distanceKm: 6, ascentM: 0 })).toEqual([]);
  });

  it('if the route planner did not answer, then no count and no substitute', async () => {
    for (const reason of ['offline', 'timeout', 'error'] as const) {
      const fail: RouteAnswer = { ok: false, reason };
      const plans = await proposeRoutes({ start: START, target: hilly, terrain: terrain() }, fakeRoute({ answers: [fail, fail, fail, fail, fail, fail] }));
      expect(searchLines(plans, hilly)).toEqual([]);
    }
  });

  it('without an answer from the map the substitute, but no count', async () => {
    const plans = await proposeRoutes({ start: START, target: hilly }, fakeRoute());
    expect(plans.found).toBeUndefined();
    expect(searchLines(plans, hilly)).toEqual([SUBSTITUTE_LINE]);
  });

  const loop = (distanceM: number) => ({ style: 'adventure' as const, source: 'brouter' as const, points: [], distanceM, ascentM: 0, repeatedShare: 0 });
  const loopOf = loop;
  const pct = String(Math.round(SHORT_LIMIT * 100));

  it('a loop within the margin shorter: how much shorter, and that this is good enough (the number from the planner; Heen en weer)', () => {
    const loop = (distanceM: number) => ({ ...loopOf(distanceM), style: 'simple' as const });
    // A round loop within the 10 percent band says nothing.
    expect(proposalNotes(loopOf(9600), { distanceKm: 10.5, ascentM: 0 })).toEqual([]);
    expect(loopMark(loopOf(9600), { distanceKm: 10.5, ascentM: 0 })).toBeUndefined();
    const notes = proposalNotes(loop(9600), { distanceKm: 10.5, ascentM: 0 });
    expect(CLOSE_ENOUGH).toBeGreaterThan(SHORT_LIMIT);
    expect(notes).toEqual([`0,9 km korter dan je training. Tot ${pct} procent korter is goed genoeg.`]);
    // Just inside and just outside the margin.
    expect(proposalNotes(loop(10500 * (1 - SHORT_LIMIT) + 1), { distanceKm: 10.5, ascentM: 0 })[0]).toContain(`Tot ${pct} procent`);
    expect(proposalNotes(loop(10500 * (1 - SHORT_LIMIT) - 1), { distanceKm: 10.5, ascentM: 0 })).toEqual(['9,4 km, korter dan de 10,5 km van je training.']);
  });

  it('a loop exactly as long (on the numbers you see too) gets no shorter sentence', () => {
    expect(proposalNotes(loop(10500), { distanceKm: 10.5, ascentM: 0 })).toEqual([]);
    expect(proposalNotes(loop(10460), { distanceKm: 10.5, ascentM: 0 })).toEqual([]);
    expect(proposalNotes(loop(10800), { distanceKm: 10.5, ascentM: 0 })).toEqual([]);
  });

  it('no em dash in the explanation', async () => {
    const plans = await proposeRoutes({ start: START, target: hilly, terrain: terrain(feature('hill', 40, 1500, 24)) }, fakeRoute());
    const all = [...searchLines(plans, hilly), ...proposalNotes(loop(9600), hilly)].join(' ');
    expect(all).not.toMatch(/[\u2013\u2014]/);
  });
});

// The words of a walk.
describe('the words of a walk', () => {
  const norm = { flatKmh: 4, upMph: 300, downMph: 500, basis: 'norm' as const };
  const hike = { distanceKm: 8, ascentM: 375, minutes: 180, packKg: 8, askedAscentM: 500, rates: norm };
  const loop = (km: number, up: number, extra: Partial<RouteProposal> = {}): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [], distanceM: km * 1000, ascentM: up, repeatedShare: 0, targetAscentM: 500, ...extra });

  it('every loop says its time at the walking norm; a run does not', () => {
    expect(proposalFacts(loop(8.4, 360), hike)).toBe('8,4 km · 360 hoogtemeters · ongeveer 3 uur 5');
    expect(proposalFacts(loop(8.4, 360))).toBe('8,4 km · 360 hoogtemeters');
    expect(proposalFacts(loop(8.4, 360), { distanceKm: 8, ascentM: 375 })).toBe('8,4 km · 360 hoogtemeters');
  });

  it('a loop of 24,8 km for a training of 180 minutes: longer than your training, in amber', () => {
    const p = loop(24.8, 0, { targetAscentM: undefined });
    const target = { ...hike, askedAscentM: undefined, ascentM: 0 };
    const notes = proposalNotes(p, target);
    expect(notes).toContain('Deze route duurt ongeveer 6 uur 10, langer dan de 3 uur van je training.');
    expect(notes.some((n) => n.startsWith('Langer dan de'))).toBe(false);
    expect(loopLines(p, target, notes).warn).toContain('Deze route duurt ongeveer 6 uur 10, langer dan de 3 uur van je training.');
    // When the chosen loop is too long too, only it says so: one warning per card.
    // The limit is 12 percent over the duration.
    const flat = { ...hike, askedAscentM: undefined, ascentM: 0 };
    expect(proposalNotes(loop(13, 0, { targetAscentM: undefined }), flat).some((n) => n.startsWith(LONGER_WALK_LEAD))).toBe(false);
    expect(proposalNotes(loop(13.6, 0, { targetAscentM: undefined }), flat)).toContain('Deze route duurt ongeveer 3 uur 25, langer dan de 3 uur van je training.');
    // Just at the limit, so a 10 percent limit would show.
    expect(proposalNotes(loop(13.4, 0, { targetAscentM: undefined }), flat).some((n) => n.startsWith(LONGER_WALK_LEAD))).toBe(false);
    expect(proposalNotes(loop(13.5, 0, { targetAscentM: undefined }), flat).some((n) => n.startsWith(LONGER_WALK_LEAD))).toBe(true);
    // Close to the duration: no line.
    expect(proposalNotes(loop(8.4, 360), hike).some((n) => n.startsWith(LONGER_WALK_LEAD))).toBe(false);
  });

  it('what the number rests on, literally, on the norm and on your own climbing pace', () => {
    expect(walkBasisLine(norm)).toBe('Gerekend op de wandelnorm: 4 km per uur, 300 m per uur omhoog en 500 omlaag. Zonder pauzes en zonder rugzak.');
    expect(walkBasisLine({ flatKmh: 4, upMph: 452, downMph: 700, basis: 'own', packKg: 8 })).toBe('Op je eigen klimtempo: 450 m per uur omhoog, met 8 kg rugzak. Zonder pauzes.');
    expect(walkBasisLine({ flatKmh: 4, upMph: 450, downMph: 700, basis: 'own' })).toBe('Op je eigen klimtempo: 450 m per uur omhoog. Zonder pauzes.');
    // Muted in the explanation of the chosen loop, never amber.
    const { warn, info } = loopLines(loop(8.4, 360), hike, proposalNotes(loop(8.4, 360), hike));
    expect(info).toContain(walkBasisLine(norm));
    expect(warn).not.toContain(walkBasisLine(norm));
  });

  it('if the asked ascent does not fit in the duration, one muted line', () => {
    expect(walkFitLine(hike)).toBe('500 m op en af kost op de wandelnorm 2 uur 40. In 3 uur past 375 m.');
    expect(walkFitLine({ ...hike, ascentM: 500 })).toBeUndefined();
    expect(walkFitLine({ distanceKm: 8, ascentM: 375, askedAscentM: 500 })).toBeUndefined();
    expect(walkFitLine({ ...hike, rates: { ...norm, basis: 'own', upMph: 450, downMph: 700 } })).toBe('500 m op en af kost op je eigen klimtempo 1 uur 50. In 3 uur past 375 m.');
  });

  it('no slope nearby on a walk: also where you do reach the metres, and at most two amber lines', () => {
    const none = { hills: 0, unknown: 0, lower: 0, radiusM: 3000 };
    const notice = ascentNotice({ ascentM: 0 }, hike, none);
    expect(notice).toBe(`Geen heuvels op loopafstand, binnen 3 km. Deze route stijgt 0 m; de training vraagt 500 m. ${SUBSTITUTE_LINE}`);
    // A run as usual: the substitute is in the line under the loops.
    expect(ascentNotice({ ascentM: 0 }, { distanceKm: 8, ascentM: 500 }, none)).toBe('Geen heuvels op loopafstand, binnen 3 km. Deze route stijgt 0 m; de training vraagt 500 m.');
    // Too long, the notice and a big road: still at most two amber lines.
    const p = loop(24.8, 0, { notice, bigRoadM: 900 });
    const { warn } = loopLines(p, hike, proposalNotes(p, hike));
    expect(warn.length).toBeLessThanOrEqual(2);
    // searchLines does not repeat the substitute.
    const plans = { simple: { ok: true as const, proposal: loop(8, 0, { notice }) }, adventure: { ok: true as const, proposal: loop(8, 0, { notice }) }, found: none };
    expect(searchLines(plans, hike)).toEqual([]);
  });

  it('no em dash and no ASCEND as subject', () => {
    const all = [
      proposalFacts(loop(8.4, 360), hike), walkBasisLine(norm), walkBasisLine({ ...norm, basis: 'own', packKg: 8 }), walkFitLine(hike) ?? '',
      longerWalkLine(372, 180), ...proposalNotes(loop(24.8, 0), hike),
    ].join(' ');
    expect(all).not.toMatch(/[\u2013\u2014]/);
    expect(all).not.toMatch(/ASCEND/);
  });
});

describe('Searches without a current map', () => {
  const target = { distanceKm: 4, ascentM: 0 };
  const now = new Date('2026-11-23T10:00:00.000Z');
  const hills = terrain(feature('hill', 40, 1500, 50));

  it('without a map: one line that the loop was searched without a map', async () => {
    const plans = await proposeRoutes({ start: START, target, now }, fakeRoute());
    expect(plans.map).toBe('none');
    expect(mapAgeLine(plans)).toBe('Er is geen actuele kaart van de omgeving, dus de route is zonder heuvels, paden, water en bos gezocht.');
  });
  it('a map of a place nearby or past its time (stale): also an old map', async () => {
    const plans = await proposeRoutes({ start: START, target, terrain: { ...hills, stale: true }, now }, fakeRoute());
    expect(plans.map).toBe('old');
    expect(mapAgeLine(plans)).toContain('oude kaart');
  });
  it('an old map (older than 90 days): the line says how old', async () => {
    const old = { ...hills, fetchedAt: new Date(now.getTime() - 91 * 86_400_000).toISOString() };
    const plans = await proposeRoutes({ start: START, target, terrain: old, now }, fakeRoute());
    expect(plans.map).toBe('old');
    expect(mapAgeLine(plans)).toContain('oude kaart');
  });
  it('a fresh map: no line', async () => {
    const plans = await proposeRoutes({ start: START, target, terrain: hills, now }, fakeRoute());
    expect(plans.map).toBeUndefined();
    expect(mapAgeLine(plans)).toBe('');
  });
  it('no loop found: no map line, the error says enough', async () => {
    const plans = await proposeRoutes({ start: START, target, now }, fakeRoute({ answers: Array(40).fill({ ok: false, reason: 'timeout' }) }));
    expect(mapAgeLine(plans)).toBe('');
  });
});

describe('Elevation gain when in doubt', () => {
  const target = { distanceKm: 8, ascentM: 300 };

  it('counts within 10 percent on the chosen side as a hit', () => {
    expect(ascentMiss(0.08, 'more')).toBe(0);
    expect(ascentMiss(-0.08, 'more')).toBeCloseTo(0.08);
    expect(ascentMiss(0.11, 'more')).toBeCloseTo(0.11);
    expect(ascentMiss(-0.08, 'less')).toBe(0);
    expect(ascentMiss(0.08, 'less')).toBeCloseTo(0.08);
    expect(ascentMiss(0.08, 'exact')).toBeCloseTo(0.08);
    expect(ascentMiss(-0.08, 'exact')).toBeCloseTo(0.08);
  });

  it('picks between two loops towards the side of the setting', () => {
    const over = { distanceM: 8000, ascentM: 320 };
    const under = { distanceM: 8000, ascentM: 290 };
    expect(missScore(over, target, 'more')).toBeLessThan(missScore(under, target, 'more'));
    expect(missScore(under, target, 'exact')).toBeLessThan(missScore(over, target, 'exact'));
    expect(missScore(under, target, 'less')).toBeLessThan(missScore(over, target, 'less'));
    // Without a choice both sides weigh the same.
    expect(missScore(over, target)).toBe(missScore(over, target, 'exact'));
  });

  it('rounds the repeats towards the side of the setting, at most 10 percent above it', () => {
    // 300 m at 70 m a time: 4 is 280, 5 is 350 (17 percent over).
    expect(repeatsForAscent('more', target, 0, 70)).toBe(4);
    // 300 m at 55 m a time: 6 is 330 (exactly 10 percent over), 5 is 275.
    expect(repeatsForAscent('more', target, 0, 55)).toBe(6);
    expect(repeatsForAscent('exact', target, 0, 55)).toBe(5);
    expect(repeatsForAscent('less', target, 0, 55)).toBe(5);
    // 300 m at 120 m a time: 2 is 240 (20 percent under), so the nearest: 3.
    expect(repeatsForAscent('less', target, 0, 120)).toBe(3);
    expect(repeatsForAscent('less', target, 0, 1000)).toBe(1);
    expect(ADVISED_ASCENT_LEAN).toBe('more');
  });

  it('a loop below the target through the setting itself gets no sentence about cutting off', () => {
    const eles = [0, 0, 10, 7, 17, 14, 24, 21, 31, 28, 40];
    const points = eles.map((ele, i) => ({ ...offsetPoint(START, 0, i * 60), ele }));
    const line = { source: 'brouter' as const, points, height: { source: 'mapterhorn' as const, kind: 'lidar' as const } };
    const p = composeSimple(line, { distanceKm: 4, ascentM: 140 }, { priority: 'ascent', ascentLean: 'less' });
    expect(p?.ascentM).toBeLessThan(140);
    expect(p?.ascentCapped).toBeUndefined();
  });

  it('without a choice in the loop the advice applies, and Liever iets minder is no cutting off', () => {
    expect(chosenRepeats('ascent', target, 0, 55, 500, 400, 3)).toBe(6);
    expect(chosenRepeats('ascent', target, 0, 55, 500, 400, 3, 'less')).toBe(5);
  });
});
