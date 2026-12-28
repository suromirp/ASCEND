// Refinements of route proposals: too little ascent, too short counts as failed, precise start,
// unknown hills, a planner failing halfway. All made up.

import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint, RouteTarget } from '../../models/route';
import { createGate, routeWithFallback } from '../../integrations/routing';
import { SETTINGS_HELP } from '../../data/settingsHelp';
import { lineLength, metersBetween, offsetPoint } from './routeGeometry';
import { loopMark } from './routeSheet';
import { CLOSE_ENOUGH, MAX_ROUTE_CALLS, MAX_VIAS, SHORT_ASCENT, type PlanInput, type RoutePlans } from './planner/planInput';
import { NO_PATH_AT_START, failureLine, terrainFound, SUBSTITUTE_LINE, ascentNotice, searchLines } from './planner/outcomeNotes';
import { adventureVias } from './planner/loopVias';
import { anchorLine } from './planner/searchSteps';
import { fitsDistance, tooShort } from './planner/loopScore';
import { proposalFacts, proposalNotes } from './planner/proposalText';
import { proposeAdventure } from './planner/roundLoop';
import { proposeRoutes } from './planner/proposeRoutes';
import { proposeSimple, simpleCandidates } from './planner/outAndBack';

const START: RoutePoint = { lat: 51.2, lon: 6.1 };

function feature(kind: TerrainFeature['kind'], deg: number, meters: number, heightM?: number): TerrainFeature {
  const p = offsetPoint(START, deg, meters);
  return { kind, lat: Math.round(p.lat * 1e4) / 1e4, lon: Math.round(p.lon * 1e4) / 1e4, distanceM: Math.round(meters), heightM };
}
const terrain = (...features: TerrainFeature[]): NearbyTerrain => ({ source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', ...START }, radiusM: 3000, features });

interface Bump {
  at: RoutePoint;
  heightM: number;
  widthM: number;
}

// A made-up planner: a sideways kink makes the way `detour` times the straight line, a point per
// 25 m, height from bumps. `snapM`: ends land this far off. `fenceM`: no path beyond this.
function landRoute(opts: { detour?: number; bumps?: Bump[]; snapM?: number; fenceM?: number; source?: 'brouter' | 'valhalla'; answers?: (RouteAnswer | undefined)[] } = {}): RouteFn & { calls: RoutePoint[][] } {
  const calls: RoutePoint[][] = [];
  const detour = opts.detour ?? 1.2;
  const ele = (p: RoutePoint) => 10 + (opts.bumps ?? []).reduce((sum, b) => sum + b.heightM * Math.exp(-((metersBetween(p, b.at) / b.widthM) ** 2)), 0);
  const fn = (async (asked: RoutePoint[]): Promise<RouteAnswer> => {
    calls.push(asked);
    const canned = opts.answers?.[calls.length - 1];
    if (canned) return canned;
    const fence = (p: RoutePoint): RoutePoint => {
      const far = metersBetween(asked[0], p);
      if (!opts.fenceM || far <= opts.fenceM) return p;
      const t = opts.fenceM / far;
      return { lat: asked[0].lat + (p.lat - asked[0].lat) * t, lon: asked[0].lon + (p.lon - asked[0].lon) * t };
    };
    const snap = (p: RoutePoint, i: number) => (opts.snapM && (i === 0 || (i === asked.length - 1 && metersBetween(p, asked[0]) < 1)) ? offsetPoint(p, 90, opts.snapM) : p);
    const waypoints = asked.map((p, i) => snap(fence(p), i));
    const points: RoutePoint[] = [];
    for (let w = 1; w < waypoints.length; w++) {
      const a = waypoints[w - 1];
      const b = waypoints[w];
      const len = metersBetween(a, b);
      // The kink: halfway, sideways, so a-kink-b is `detour` times the straight line.
      const side = (len / 2) * Math.sqrt(Math.max(0, detour * detour - 1));
      const mid = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 };
      const north = (b.lat - a.lat) * 111_320;
      const east = (b.lon - a.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
      const knee = len > 0 ? offsetPoint(mid, (Math.atan2(-north, east) * 180) / Math.PI, side) : mid;
      for (const [from, to] of [[a, knee], [knee, b]] as const) {
        const steps = Math.max(1, Math.round(metersBetween(from, to) / 25));
        for (let i = points.length === 0 ? 0 : 1; i <= steps; i++) {
          const t = i / steps;
          const p = { lat: from.lat + (to.lat - from.lat) * t, lon: from.lon + (to.lon - from.lon) * t };
          points.push({ ...p, ele: ele(p) });
        }
      }
    }
    return { ok: true, line: { source: opts.source ?? 'brouter', points } };
  }) as RouteFn & { calls: RoutePoint[][] };
  fn.calls = calls;
  return fn;
}

// An outcome in one line, as the panel shows it.
const summary = (plans: RoutePlans, target: RouteTarget) =>
  (['adventure', 'simple'] as const).map((style) => {
    const o = plans[style];
    return o.ok ? `${style}: ${proposalFacts(o.proposal)} | ${proposalNotes(o.proposal, target).join(' ')}` : `${style}: ${o.reason}`;
  });

describe('No elevation gain possible', () => {
  // A polder: only unpaved paths, no bump.
  const polder = terrain(feature('dirt_path', 30, 900), feature('dirt_path', 140, 1400), feature('dirt_path', 260, 1100), feature('sports_ground', 80, 600));
  const target = { distanceKm: 10, ascentM: 120 };

  it('no hills within reach: the loop says the dry fact and what it does have', async () => {
    const plans = await proposeRoutes({ start: START, target, terrain: polder }, landRoute());
    expect(plans.adventure.ok).toBe(true);
    if (!plans.adventure.ok) return;
    expect(plans.adventure.proposal.notice).toBe('Geen heuvels op loopafstand, binnen 3 km. Deze route stijgt 0 m; de training vraagt 120 m.');
    expect(proposalNotes(plans.adventure.proposal, target)).toContain(plans.adventure.proposal.notice);
    // On top only where else to get the height, not the same fact twice.
    expect(searchLines(plans, target)).toEqual([SUBSTITUTE_LINE]);
    expect(fitsDistance(plans.adventure.proposal, target)).toBe(true);
  });

  it('a loop that reaches clearly less than asked gets the notice, one that almost reaches it does not', () => {
    const found = { hills: 2, unknown: 0, lower: 0, tallestM: 18, radiusM: 3000 };
    expect(ascentNotice({ ascentM: 40 }, { distanceKm: 10, ascentM: 300 }, found)).toBe('De hoogste helling dichtbij ligt 18 m boven je plek. Deze route stijgt 40 m; de training vraagt 300 m.');
    expect(ascentNotice({ ascentM: 300 * SHORT_ASCENT - 1 }, { distanceKm: 10, ascentM: 300 }, found)).toBeDefined();
    expect(ascentNotice({ ascentM: 300 * SHORT_ASCENT }, { distanceKm: 10, ascentM: 300 }, found)).toBeUndefined();
    // Without a map answer no statement about the area, only about the loop.
    expect(ascentNotice({ ascentM: 12 }, { distanceKm: 10, ascentM: 120 })).toBe('Deze route stijgt 10 m; de training vraagt 120 m.');
    // A smaller search area is stated as it is.
    expect(ascentNotice({ ascentM: 12 }, { distanceKm: 10, ascentM: 120 }, { hills: 0, unknown: 0, lower: 0, radiusM: 1500 })).toMatch(/^Geen heuvels op loopafstand, binnen 1,5 km\./);
  });

  it('a training without elevation gain never gets a notice', async () => {
    const flat = { distanceKm: 8, ascentM: 0 };
    const plans = await proposeRoutes({ start: START, target: flat, terrain: polder }, landRoute());
    for (const o of [plans.simple, plans.adventure]) {
      expect(o.ok).toBe(true);
      if (o.ok) expect(o.proposal.notice).toBeUndefined();
    }
    expect(plans.notice).toBeUndefined();
    expect(searchLines(plans, flat)).toEqual([]);
    expect(ascentNotice({ ascentM: 0 }, flat, { hills: 0, unknown: 0, lower: 0, radiusM: 3000 })).toBeUndefined();
  });
});

describe('Slopes without a known height', () => {
  // Three nearby hills of unknown height (flat in fact) and one farther with a known height.
  const real = feature('hill', 200, 1900, 35);
  const mixed = terrain(feature('hill', 20, 700), feature('hill', 100, 800), feature('hill', 300, 750), real);
  const target = { distanceKm: 8, ascentM: 200 };
  const land = () => landRoute({ bumps: [{ at: real, heightM: 35, widthM: 350 }] });

  it('the slope with a known height goes first: the first call of Simpel goes there', async () => {
    expect(simpleCandidates({ start: START, target, terrain: mixed })[0]).toEqual({ lat: real.lat, lon: real.lon });
    const route = land();
    const out = await proposeSimple({ start: START, target, terrain: mixed }, route);
    expect(route.calls[0][1]).toEqual({ lat: real.lat, lon: real.lon });
    expect(out.ok && out.proposal.repeats).toBeGreaterThanOrEqual(4);
    expect(out.ok && out.proposal.notice).toBeUndefined();
  });

  it('counts in the title and in the count only slopes with a known height', async () => {
    const plans = await proposeRoutes({ start: START, target, terrain: mixed }, land());
    expect(plans.found).toEqual({ hills: 1, unknown: 3, lower: 0, tallestM: 35, radiusM: 3000 });
    expect(plans.adventure.ok && plans.adventure.proposal.hills).toBeLessThanOrEqual(1);
    // In the loop a hill without height weighs less than one with.
    const vias = adventureVias({ start: START, target, terrain: mixed });
    expect(vias.filter((v) => v.hill).every((v) => v.value > 2)).toBe(true);
    expect(vias.filter((v) => !v.hill).every((v) => v.value <= 1.5)).toBe(true);
  });

  it('only slopes without a height, and flat: the notice says the height is unknown', async () => {
    const unknownOnly = terrain(feature('hill', 20, 700), feature('hill', 100, 800));
    const plans = await proposeRoutes({ start: START, target, terrain: unknownOnly }, landRoute());
    expect(plans.found).toEqual({ hills: 0, unknown: 2, lower: 0, radiusM: 3000 });
    expect(plans.adventure.ok && plans.adventure.proposal.notice).toBe('Geen helling met een bekende hoogte op loopafstand, binnen 3 km. Deze route stijgt 0 m; de training vraagt 200 m.');
    expect(plans.adventure.ok && plans.adventure.proposal.hills).toBe(0);
  });
});

describe('Too short counts as failed', () => {
  const target = { distanceKm: 10, ascentM: 0 };
  // Everything is close to the start: without filler points 10 km would never come out.
  const close = terrain(feature('dirt_path', 40, 500), feature('dirt_path', 170, 600), feature('dirt_path', 290, 450));

  it('points close to the start point are filled up until the estimated length fits', () => {
    const vias = adventureVias({ start: START, target, terrain: close });
    expect(vias.length).toBeGreaterThan(3);
    expect(1.3 * lineLength([START, ...vias, START])).toBeGreaterThan(9000);
  });

  it('keeps searching after a loop that is too short and comes out within ten percent', async () => {
    // Roads are straighter than estimated: the first loop falls short.
    const route = landRoute({ detour: 1.05 });
    const out = await proposeAdventure({ start: START, target, terrain: close }, route);
    expect(route.calls.length).toBeGreaterThan(1);
    expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    expect(out.ok).toBe(true);
    expect(out.ok && tooShort(out.proposal, target)).toBe(false);
    expect(out.ok && proposalNotes(out.proposal, target).some((n) => /korter dan de/.test(n))).toBe(false);
  });

  it('if the loop stays too short after three attempts, then the best loop with an honest line', async () => {
    // An island: no path beyond 900 m.
    const route = landRoute({ fenceM: 900 });
    const plans = await proposeRoutes({ start: START, target, terrain: close }, route);
    expect(route.calls.length).toBeLessThanOrEqual(2 * MAX_ROUTE_CALLS);
    for (const o of [plans.adventure, plans.simple]) {
      expect(o.ok).toBe(true);
      if (!o.ok) continue;
      expect(tooShort(o.proposal, target)).toBe(true);
      // Out and back says it in a sentence, a round loop with a number.
      if (o.proposal.style === 'simple') expect(proposalNotes(o.proposal, target).join(' ')).toMatch(/^\d+(,\d)? km, korter dan de 10 km van je training\./);
      else expect(loopMark(o.proposal, target)?.text).toMatch(/^(\u2212\d+(,\d)? km|\d+% dubbel)$/);
    }
  });

  it('a flat out and back reaches the distance: the last turning point is at half as the crow flies', async () => {
    const route = landRoute({ detour: 1.02 });
    const out = await proposeSimple({ start: START, target, terrain: terrain() }, route);
    expect(out.ok && Math.round(out.proposal.distanceM / 100)).toBe(100);
  });

  it('of a loop that is too short and one that fits, the fitting one wins, even when the short one scores better otherwise', async () => {
    // First hill nearby: right height, too short, so the search goes on.
    const near = feature('hill', 40, 400, 40);
    const far = feature('hill', 200, 2600, 40);
    const hilly = { distanceKm: 9, ascentM: 160 };
    const route = landRoute({ bumps: [{ at: near, heightM: 40, widthM: 250 }, { at: far, heightM: 40, widthM: 250 }] });
    const out = await proposeSimple({ start: START, target: hilly, terrain: terrain(near, far) }, route);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(route.calls.length).toBe(2);
    expect(tooShort(out.proposal, hilly)).toBe(false);
  });
});

describe('The start point exactly', () => {
  const target = { distanceKm: 6, ascentM: 0 };

  it('the line begins at the nearest path; with a straight bit the loop begins and ends at the start point', async () => {
    // The start is 40 m off a road: the planner starts on the road.
    const input: PlanInput = { start: START, target, terrain: terrain(), anchor: true };
    const plans = await proposeRoutes(input, landRoute({ snapM: 40 }));
    for (const o of [plans.adventure, plans.simple]) {
      expect(o.ok).toBe(true);
      if (!o.ok) continue;
      const pts = o.proposal.points;
      expect(metersBetween(pts[0], START)).toBeLessThan(0.01);
      expect(metersBetween(pts[pts.length - 1], START)).toBeLessThan(0.01);
      // The stretch counts in the distance and takes the path's height (no gap).
      expect(pts[0].ele).toBe(pts[1].ele);
      expect(o.proposal.startGapM).toBeUndefined();
    }
  });

  it('without Precies (a rounded place) no bit is added: that point is not your door', async () => {
    const plans = await proposeRoutes({ start: START, target, terrain: terrain() }, landRoute({ snapM: 40 }));
    expect(plans.adventure.ok && metersBetween(plans.adventure.proposal.points[0], START)).toBeGreaterThan(30);
  });

  it('a path within ten metres is the start point: no bit, and a distant path is stated with it', async () => {
    const line = [offsetPoint(START, 90, 6), offsetPoint(START, 90, 500), offsetPoint(START, 90, 6)];
    expect(anchorLine(line, START, true).points).toHaveLength(3);
    expect(anchorLine([], START, true)).toEqual({ points: [], gapM: 0 });
    const plans = await proposeRoutes({ start: START, target, terrain: terrain(), anchor: true }, landRoute({ snapM: 180 }));
    expect(plans.adventure.ok && plans.adventure.proposal.startGapM).toBeCloseTo(180, 0);
    expect(plans.adventure.ok && proposalNotes(plans.adventure.proposal, target)).toContain('Het dichtstbijzijnde pad ligt 180 m van je startpunt; dat stuk is een rechte lijn.');
  });

  it('if there is no path at the start point, then one call and one clear line', async () => {
    const route = landRoute({ answers: [{ ok: false, reason: 'unmapped', waypoint: 0 }] });
    const plans = await proposeRoutes({ start: START, target, terrain: terrain(feature('dirt_path', 40, 900)), anchor: true }, route);
    expect(route.calls).toHaveLength(1);
    expect(plans.adventure).toEqual({ ok: false, reason: 'unmapped', at: 'start' });
    expect(plans.simple).toEqual({ ok: false, reason: 'unmapped', at: 'start' });
    expect(plans.notice).toBe(NO_PATH_AT_START);
    expect(searchLines(plans, target)).toEqual([NO_PATH_AT_START]);
    // Also when the source names the end point (the same start).
    const last = landRoute({ answers: [{ ok: false, reason: 'unmapped', waypoint: 4 }] });
    const again = await proposeAdventure({ start: START, target, terrain: terrain() }, last);
    expect(last.calls[0]).toHaveLength(5);
    expect(again).toEqual({ ok: false, reason: 'unmapped', at: 'start' });
  });
});

describe('The route planner drops out halfway', () => {
  const target = { distanceKm: 8, ascentM: 0 };
  const noGap = () => createGate(0);

  it('the backup source takes over and the outcome is an ordinary loop', async () => {
    // The first source answers once and then no more.
    const first = landRoute({ detour: 1.05, answers: [undefined, { ok: false, reason: 'error' }, { ok: false, reason: 'error' }] });
    const second = landRoute({ detour: 1.3, source: 'valhalla' });
    const plans = await proposeRoutes({ start: START, target, terrain: terrain() }, routeWithFallback([first, second], noGap()));
    expect(first.calls).toHaveLength(2);
    expect(second.calls.length).toBeGreaterThanOrEqual(1);
    expect(plans.adventure.ok && plans.simple.ok).toBe(true);
    expect(plans.simple.ok && plans.simple.proposal.source).toBe('valhalla');
    expect(plans.notice).toBeUndefined();
  });

  it('if both drop out after the first loop, that loop stays and the other says the planner did not answer', async () => {
    const fail: RouteAnswer = { ok: false, reason: 'error' };
    const only = landRoute({ detour: 1.25, answers: [undefined, fail, fail, fail, fail, fail] });
    const plans = await proposeRoutes({ start: START, target, terrain: terrain() }, routeWithFallback([only], noGap()));
    expect(plans.adventure.ok).toBe(true);
    expect(plans.simple).toEqual({ ok: false, reason: 'error' });
  });
});

// One test per review point.
describe('After the review', () => {
  const ringOf = (n: number, meters: number, kind: TerrainFeature['kind'] = 'dirt_path', heightM?: number) => Array.from({ length: n }, (_, i) => feature(kind, (360 / n) * i + 7, meters, heightM));

  it('a full list of close points (eight, nine, twelve) makes room for fill points and reaches the distance', async () => {
    for (const [n, meters, km] of [[8, 400, 10], [9, 500, 12], [12, 450, 10]] as const) {
      const input: PlanInput = { start: START, target: { distanceKm: km, ascentM: 0 }, terrain: terrain(...ringOf(n, meters)) };
      const vias = adventureVias(input);
      expect(vias.length).toBeLessThanOrEqual(MAX_VIAS);
      expect(1.3 * lineLength([START, ...vias, START])).toBeGreaterThan(km * 1000 * 0.9);
      const route = landRoute({ detour: 1.3 });
      const out = await proposeAdventure(input, route);
      expect(out.ok, `${n} punten`).toBe(true);
      expect(out.ok && tooShort(out.proposal, input.target), `${n} punten`).toBe(false);
      expect(route.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
    }
  });

  it('with a full list the slopes stay and the paths drop: the lowest value makes room', () => {
    const hills = [feature('hill', 30, 420, 25), feature('hill', 150, 430, 30), feature('hill', 270, 410, 20)];
    const vias = adventureVias({ start: START, target: { distanceKm: 10, ascentM: 100 }, terrain: terrain(...hills, ...ringOf(8, 600)) });
    expect(vias.filter((v) => v.hill)).toHaveLength(3);
    expect(vias.length).toBeLessThanOrEqual(MAX_VIAS);
  });

  it('the start point on a summit: the slopes are lower, so not "geen heuvels"', async () => {
    const below = terrain(feature('hill', 40, 900, -35), feature('hill', 200, 1400, -60), feature('hill', 300, 700, 6));
    expect(terrainFound(below)).toEqual({ hills: 0, unknown: 0, lower: 3, radiusM: 3000 });
    const target = { distanceKm: 10, ascentM: 300 };
    // The loop goes down and climbs back: half of what the training asks.
    const notice = ascentNotice({ ascentM: 150 }, target, terrainFound(below));
    expect(notice).toBe('Geen helling dichtbij die 10 m of meer boven je plek ligt. Deze route stijgt 150 m; de training vraagt 300 m.');
    expect(notice).not.toMatch(/Geen heuvels/);
    const plans = await proposeRoutes({ start: START, target, terrain: below }, landRoute());
    expect(plans.adventure.ok && plans.adventure.proposal.notice).toMatch(/^Geen helling dichtbij die 10 m of meer boven je plek ligt\./);
    // The top line says it too when no loop carries a notice.
    const bare: RoutePlans = { simple: { ok: false, reason: 'nothing' }, adventure: { ok: false, reason: 'nothing' }, found: terrainFound(below) };
    expect(searchLines(bare, target)[0]).toBe('Geen helling dichtbij die 10 m of meer boven je plek ligt.');
  });

  it('"de hoogste helling" says nearby, not within 3 km: only the nearest hills have a height', () => {
    const notice = ascentNotice({ ascentM: 69 }, { distanceKm: 10, ascentM: 300 }, { hills: 12, unknown: 0, lower: 0, tallestM: 45, radiusM: 3000 });
    expect(notice).toBe('De hoogste helling dichtbij ligt 45 m boven je plek. Deze route stijgt 70 m; de training vraagt 300 m.');
    expect(notice).not.toMatch(/binnen/);
  });

  it('the notice rounds to ten, like the facts of the loop', () => {
    const p = { style: 'adventure' as const, source: 'brouter' as const, points: [], distanceM: 10000, ascentM: 69, repeatedShare: 0 };
    expect(proposalFacts(p)).toBe('10 km · 70 hoogtemeters');
    expect(ascentNotice(p, { distanceKm: 10, ascentM: 295 })).toBe('Deze route stijgt 70 m; de training vraagt 300 m.');
  });

  it('what goes out the door is in the explanation: with Precies also Open-Meteo for the elevation', () => {
    for (const key of ['routeVoorstel', 'routeStartpunt']) {
      const text = JSON.stringify(SETTINGS_HELP[key]);
      expect(text, key).toContain('Open-Meteo');
      expect(text, key).toContain('OpenStreetMap');
    }
  });

  it('without a path at the start point the blocks say nothing about slopes', () => {
    const atStart = { ok: false as const, reason: 'unmapped' as const, at: 'start' as const };
    expect(failureLine('simple', atStart, false)).toBe('Geen route zonder pad bij je startpunt.');
    expect(failureLine('adventure', atStart, true)).toBe('Geen route zonder pad bij je startpunt.');
    // The other sentences stay as they were.
    expect(failureLine('simple', { ok: false, reason: 'nothing' }, false)).toBe('Geen helling op loopafstand gevonden die bij je training past.');
    expect(failureLine('simple', { ok: false, reason: 'nothing' }, true)).toBe('Geen pad gevonden vanaf je plek.');
    expect(failureLine('adventure', { ok: false, reason: 'unmapped' }, false)).toBe('Geen route gevonden vanaf je plek.');
    expect(failureLine('adventure', { ok: false, reason: 'timeout' }, false)).toBe('De routeplanner antwoordde niet op tijd.');
    expect(failureLine('adventure', { ok: false, reason: 'error' }, false)).toBe('De routeplanner antwoordde niet.');
  });

  it('a loop that does not fit because it is too long says so too: the same limit as the planner', () => {
    const loop = (distanceM: number) => ({ style: 'adventure' as const, source: 'brouter' as const, points: [], distanceM, ascentM: 0, repeatedShare: 0 });
    const target = { distanceKm: 10, ascentM: 0 };
    const simple = (distanceM: number) => ({ ...loop(distanceM), style: 'simple' as const });
    expect(fitsDistance(loop(11300), target)).toBe(false);
    expect(proposalNotes(simple(11300), target)).toEqual(['Langer dan de 10 km van je training.']);
    expect(proposalNotes(simple(10000 * (1 + CLOSE_ENOUGH)), target)).toEqual([]);
    // A round loop says it as a number: 13 percent too long is outside the 10 percent band.
    expect(proposalNotes(loop(11300), target)).toEqual([]);
    expect(loopMark(loop(11300), target)?.text).toBe('+1,3 km');
  });
});

describe('Deterministisch', () => {
  it('the same input and the same answers give the same loops, point for point', async () => {
    const hill = feature('hill', 60, 1500, 30);
    const input: PlanInput = { start: START, target: { distanceKm: 9, ascentM: 150 }, terrain: terrain(hill, feature('hill', 250, 900), feature('dirt_path', 150, 1200)), anchor: true };
    const land = () => landRoute({ detour: 1.1, snapM: 25, bumps: [{ at: hill, heightM: 30, widthM: 300 }] });
    const [a, b] = [await proposeRoutes(input, land()), await proposeRoutes(input, land())];
    expect(a).toEqual(b);
    // The order of hills on the map does not matter.
    const shuffled = { ...input, terrain: { ...input.terrain!, features: [...input.terrain!.features].reverse() } };
    expect(await proposeRoutes(shuffled, land())).toEqual(a);
  });
});

// Per made-up place: distance, ascent and notice.
describe('Examples per made-up place', () => {
  const hillA = feature('hill', 50, 1300, 45);
  const hillB = feature('hill', 210, 2100, 30);
  const cases: { name: string; input: PlanInput; route: () => RouteFn }[] = [
    { name: 'polder, 10 km en 120 m', input: { start: START, target: { distanceKm: 10, ascentM: 120 }, terrain: terrain(feature('dirt_path', 30, 900), feature('dirt_path', 140, 1400), feature('dirt_path', 260, 1100)) }, route: () => landRoute() },
    { name: 'twee heuvels, 10 km en 300 m', input: { start: START, target: { distanceKm: 10, ascentM: 300 }, terrain: terrain(hillA, hillB, feature('dirt_path', 130, 1500)), anchor: true }, route: () => landRoute({ snapM: 30, bumps: [{ at: hillA, heightM: 45, widthM: 350 }, { at: hillB, heightM: 30, widthM: 300 }] }) },
    { name: 'hellingen zonder hoogte, 8 km en 200 m', input: { start: START, target: { distanceKm: 8, ascentM: 200 }, terrain: terrain(feature('hill', 20, 700), feature('hill', 100, 800), feature('hill', 300, 750)) }, route: () => landRoute() },
    { name: 'vlakke duurloop, 12 km', input: { start: START, target: { distanceKm: 12, ascentM: 0 }, terrain: terrain(feature('dirt_path', 80, 2500), feature('dirt_path', 200, 1800)), anchor: true }, route: () => landRoute({ detour: 1.1, snapM: 15 }) },
    { name: 'eiland van 900 m, 10 km', input: { start: START, target: { distanceKm: 10, ascentM: 0 }, terrain: terrain(feature('dirt_path', 40, 500)) }, route: () => landRoute({ fenceM: 900 }) },
  ];

  it('every place gives two outcomes without an em dash, and the distance fits or it says so', async () => {
    for (const c of cases) {
      const plans = await proposeRoutes(c.input, c.route());
      const lines = summary(plans, c.input.target);
      expect(lines.join(' ')).not.toMatch(/[\u2013\u2014]/);
      for (const o of [plans.adventure, plans.simple]) {
        if (!o.ok) continue;
        const short = proposalNotes(o.proposal, c.input.target).some((n) => /korter dan de/.test(n));
        // Out and back says it in a sentence; a round loop with a number (the band is
        // SHORT_LIMIT).
        expect(short).toBe(o.proposal.style === 'simple' && tooShort(o.proposal, c.input.target));
        if (o.proposal.style === 'adventure' && tooShort(o.proposal, c.input.target)) expect(loopMark(o.proposal, c.input.target)).toBeDefined();
      }
    }
  });
});

describe('A route without elevation', () => {
  // The same planner without `ele`, as a source without height answers.
  const withoutEle = (route: RouteFn): RouteFn => async (...args) => {
    const answer = await route(...args);
    return answer.ok ? { ok: true, line: { ...answer.line, points: answer.line.points.map(({ ele: _ele, ...p }) => p) } } : answer;
  };
  const hill = terrain(feature('hill', 30, 1200, 40), feature('hill', 140, 1500, 35));
  const target: RouteTarget = { distanceKm: 5, ascentM: 150 };

  it('Heen en weer says the elevation was missing, not that there is no slope', async () => {
    const plans = await proposeRoutes({ start: START, target, terrain: hill }, withoutEle(landRoute({ bumps: [{ at: offsetPoint(START, 30, 1200), heightM: 40, widthM: 300 }] })));
    expect(plans.simple).toEqual({ ok: false, reason: 'noElevation' });
    const line = failureLine('simple', plans.simple as Extract<typeof plans.simple, { ok: false }>, false, target);
    expect(line).toBe('De route geeft geen hoogte door, dus de app vindt geen helling.');
    expect(line).not.toContain('Geen helling op loopafstand gevonden');
  });

  it('without a choice (proposeSimple) the same reason', async () => {
    const o = await proposeSimple({ start: START, target, terrain: hill }, withoutEle(landRoute()));
    expect(o).toEqual({ ok: false, reason: 'noElevation' });
  });

  it('with a choice (proposeSimpleChoices) both choices the same reason', async () => {
    const plans = await proposeRoutes({ start: START, target, terrain: hill, loop: { priority: 'ascent' } }, withoutEle(landRoute()));
    expect(plans.choices?.simple.ascent).toEqual({ ok: false, reason: 'noElevation' });
    expect(plans.choices?.simple.distance).toEqual({ ok: false, reason: 'noElevation' });
  });

  it('a route with elevation on only a few points counts as with elevation', async () => {
    const some = landRoute({ bumps: [{ at: offsetPoint(START, 30, 1200), heightM: 40, widthM: 300 }] });
    const mixed: RouteFn = async (...args) => {
      const a = await some(...args);
      return a.ok ? { ok: true, line: { ...a.line, points: a.line.points.map(({ ele, ...p }, i) => (i % 2 === 0 ? { ...p, ele } : p)) } } : a;
    };
    const o = await proposeSimple({ start: START, target, terrain: hill }, mixed);
    expect(!o.ok && o.reason === 'noElevation').toBe(false);
  });

  it('with elevation the outcome stays a loop', async () => {
    const o = await proposeSimple({ start: START, target, terrain: hill }, landRoute({ bumps: [{ at: offsetPoint(START, 30, 1200), heightM: 40, widthM: 300 }] }));
    expect(o.ok).toBe(true);
  });
});
