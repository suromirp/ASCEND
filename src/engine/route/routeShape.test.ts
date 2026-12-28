// The shape of a loop: dead ends, name, choice, the climb on the map, big roads and the
// collapsed row warning. All made up.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint, RouteProposal } from '../../models/route';
import { LOOP_SPUR_MIN_M, SPUR_MIN_M, bearing, bigRoadMeters, deadEnds, loopDeadEnds, lineLength, metersBetween, offsetPoint, withoutDeadEnds } from './routeGeometry';
import { BIG_ROAD_LEAD, BIG_ROAD_NOTE_M, proposalNotes, proposalTitle } from './planner/proposalText';
import { proposeSimple } from './planner/outAndBack';
import { adventureVias } from './planner/loopVias';
import { climbStretch } from './planner/lineClimbs';
import { composeSimple } from './planner/hillRepeats';
import { proposeAdventure } from './planner/roundLoop';
import { proposeRoutes } from './planner/proposeRoutes';
import { MAX_WARN_LINES, loopLines } from './routeSheet';
import { brouterRoute, brouterUrl, mapBrouter } from '../../integrations/brouter';
import { valhallaRoute, valhallaUrl } from '../../integrations/valhalla';
import { findRoutes } from '../../storage/route/routeProposal';
import routeSearchSource from '../../components/route/search/useRouteSearch.ts?raw';

const START: RoutePoint = { lat: 52.1, lon: 5.9 };

// A line along points with one every 25 m.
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
const at = (deg: number, m: number, from: RoutePoint = START): RoutePoint => offsetPoint(from, deg, m);
// From the start, so a branch does not run over the loop.
const bearingOut = (p: RoutePoint): number => bearing(START, p);

describe('counting dead-end stretches', () => {
  const junction = at(0, 600);
  const tipA = at(45, 400, junction);
  const tipB = at(315, 400, junction);

  it('a Y: two branches, even when you walk them out and back', () => {
    const y = walk(START, junction, tipA, junction, tipB, junction, START);
    expect(deadEnds(y)).toHaveLength(2);
  });

  it('out and back without branches: one, with a bend in it', () => {
    const bend = at(90, 800);
    const out = walk(START, bend, at(0, 700, bend));
    const line = [...out, ...[...out].reverse().slice(1)];
    expect(deadEnds(line)).toHaveLength(1);
  });

  it('the length of a branch is right to within a step, and cutting leaves the rest', () => {
    const j = at(0, 1000);
    const y = walk(START, j, at(90, 500, j), j, at(0, 1000, j));
    const ends = deadEnds(y);
    expect(ends).toHaveLength(1);
    expect(Math.abs(ends[0].lengthM - 500)).toBeLessThanOrEqual(10);
    expect(Math.abs(lineLength(withoutDeadEnds(y)) - 2000)).toBeLessThanOrEqual(25);
  });

  it('a real loop: none', () => {
    expect(deadEnds(walk(START, at(0, 1000), at(45, 1414), at(90, 1000), START))).toHaveLength(0);
  });

  it('a loop with one dead-end stretch: one, at the turning point', () => {
    const side = at(0, 1000);
    const spurTip = at(270, 250, at(0, 500));
    const loop = walk(START, at(0, 500), spurTip, at(0, 500), side, at(45, 1414), at(90, 1000), START);
    const ends = deadEnds(loop);
    expect(ends).toHaveLength(1);
    expect(metersBetween(ends[0].tip, spurTip)).toBeLessThan(15);
  });

  it('a branch shorter than 80 m does not count, on a loop from 30 m already; nor a hairpin with legs 30 m apart', () => {
    const mid = at(0, 500);
    expect(SPUR_MIN_M).toBe(80);
    expect(LOOP_SPUR_MIN_M).toBe(30);
    expect(deadEnds(walk(START, mid, at(90, 50, mid), mid, at(0, 1000), at(90, 1000), START))).toHaveLength(0);
    expect(deadEnds(walk(START, mid, at(90, 20, mid), mid, at(0, 1000), at(90, 1000), START), LOOP_SPUR_MIN_M)).toHaveLength(0);
    expect(deadEnds(walk(START, mid, at(90, 40, mid), mid, at(0, 1000), at(90, 1000), START), LOOP_SPUR_MIN_M)).toHaveLength(1);
    expect(loopDeadEnds(walk(START, mid, at(90, 40, mid), mid, at(0, 1000), at(90, 1000), START))).toHaveLength(1);
    const bend = at(0, 300);
    expect(deadEnds(walk(START, bend, at(90, 30, bend), at(180, 300, at(90, 30, bend)), at(90, 600)))).toHaveLength(0);
  });

  it('six times the same slope up and down is one stretch: the foot is no turning point, the summit is', () => {
    const foot = { ...at(0, 800), ele: 20 };
    const top = { ...at(0, 1300), ele: 70 };
    const up = walk(foot, top);
    const down = [...up].reverse();
    const points = walk({ ...START, ele: 20 }, foot);
    for (let i = 0; i < 6; i++) points.push(...up.slice(1), ...down.slice(1));
    points.push(...walk(foot, { ...START, ele: 20 }).slice(1));
    expect(deadEnds(points)).toHaveLength(1);
  });

  it('withoutDeadEnds takes a branch out of an approach', () => {
    const j = at(0, 500);
    const line = walk(START, j, at(90, 300, j), j, at(0, 1000));
    const clean = withoutDeadEnds(line);
    expect(deadEnds(clean)).toHaveLength(0);
    expect(lineLength(clean)).toBeLessThan(lineLength(line) - 500);
    expect(metersBetween(clean[clean.length - 1], at(0, 1000))).toBeLessThan(1);
  });
});

describe('the name says the shape', () => {
  const base: RouteProposal = { style: 'simple', source: 'brouter', points: [START], distanceM: 6000, ascentM: 0, repeatedShare: 1 };

  it('Simpel: out and back over two branches; with repeats after it', () => {
    expect(proposalTitle({ ...base, deadEnds: 1 })).toBe('Heen en terug over hetzelfde pad');
    expect(proposalTitle({ ...base, deadEnds: 2 })).toBe('Heen en terug over twee takken');
    expect(proposalTitle({ ...base, repeats: 6, deadEnds: 2 })).toBe('6 × de helling op en af, over twee takken');
    expect(proposalTitle({ ...base, repeats: 6, deadEnds: 1 })).toBe('6 × de helling op en af');
  });

  it('Avontuurlijk: "zonder stukken heen en terug" only without a dead-end stretch', () => {
    const adv: RouteProposal = { ...base, style: 'adventure', repeatedShare: 0 };
    expect(proposalTitle(adv)).toBe('Route zonder stukken heen en terug');
    expect(proposalTitle({ ...adv, deadEnds: 1 })).toBe('Route met een stuk heen en terug');
    expect(proposalTitle({ ...adv, deadEnds: 2, hills: 3 })).toBe('Route langs 3 hellingen met twee stukken heen en terug');
  });
});

describe('the choice: a Y drops out when there is a better one', () => {
  it('Simpel: a branch in the approach (the reserve from the loop) drops out, the loop has one dead-end stretch', () => {
    const j = { ...at(0, 500), ele: 20 };
    const foot = { ...at(0, 900), ele: 20 };
    const top = { ...at(0, 1400), ele: 70 };
    const line = walk({ ...START, ele: 20 }, j, { ...at(90, 300, j), ele: 20 }, j, foot, top);
    const made = composeSimple({ source: 'brouter', points: line }, { distanceKm: 8, ascentM: 300 });
    expect(made?.deadEnds).toBe(1);
    expect(proposalTitle(made as RouteProposal)).toBe('6 × de helling op en af');
  });

  it('Rondje: a branch is cut, no point drops out and the length comes from the cut line', async () => {
    const feature = (deg: number, m: number): TerrainFeature => ({ kind: 'dirt_path', ...at(deg, m), distanceM: m });
    const terrain: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: START.lat, lon: START.lon }, radiusM: 3000, features: [0, 60, 120, 180, 240, 300].map((d) => feature(d, 900)) };
    // The planner detours (1.3 times straight): the loop goes past points farther than asked.
    const wide = (v: readonly RoutePoint[]) => v.map((p) => at(bearingOut(p), metersBetween(START, p) * 1.3));
    // A training where the clean loop fits, also with a 2 × 150 m branch.
    const fitting = [3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8].map((km) => {
      const v = adventureVias({ start: START, target: { distanceKm: km, ascentM: 0 }, terrain });
      return { km, vias: v, len: lineLength(walk(START, ...wide(v), START)) };
    }).find((t) => t.vias.length >= 3 && t.len >= 0.9 * t.km * 1000 && t.len + 300 <= 1.12 * t.km * 1000);
    expect(fitting).toBeDefined();
    const { km: targetKm, vias } = fitting as { km: number; vias: RoutePoint[] };
    const corners = wide(vias);
    const clean = walk(START, ...corners, START);
    const spurAt = vias[1];
    // The branch runs inward from the corner to near the asked point.
    const inward = at(bearingOut(corners[1]) + 180, 150, corners[1]);
    const withSpur = walk(START, corners[0], corners[1], inward, corners[1], ...corners.slice(2), START);
    const calls: RoutePoint[][] = [];
    const route: RouteFn = async (wps): Promise<RouteAnswer> => {
      calls.push(wps);
      return { ok: true, line: { source: 'brouter', points: calls.length === 1 ? withSpur : clean } };
    };
    const out = await proposeAdventure({ start: START, target: { distanceKm: targetKm, ascentM: 0 }, terrain }, route);
    // The first loop fits after pruning: one call with all points.
    expect(calls).toHaveLength(1);
    expect(calls[0].some((p) => p.lat === spurAt.lat && p.lon === spurAt.lon)).toBe(true);
    expect(calls[0]).toHaveLength(vias.length + 2);
    if (!out.ok) throw new Error('geen route');
    expect(out.proposal.deadEnds).toBeUndefined();
    expect(deadEnds(out.proposal.points)).toHaveLength(0);
    expect(out.proposal.distanceM).toBeCloseTo(lineLength(out.proposal.points), 6);
    expect(out.proposal.distanceM).toBeLessThan(lineLength(withSpur) - 250);
    expect(proposalTitle(out.proposal)).toBe('Route zonder stukken heen en terug');
  });

  it('Simpel does not stop at a fitting Y: the next candidate without a branch wins', async () => {
    const path: TerrainFeature = { kind: 'dirt_path', ...at(0, 1500), distanceM: 1500 };
    const terrain: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: START.lat, lon: START.lon }, radiusM: 3000, features: [path] };
    const j = at(90, 500);
    const y = walk(START, j, at(0, 200, j), j, at(90, 2500));
    const straight = walk(START, at(180, 2500));
    let calls = 0;
    const route: RouteFn = async () => ({ ok: true, line: { source: 'brouter', points: ++calls === 1 ? y : straight } });
    const out = await proposeSimple({ start: START, target: { distanceKm: 4, ascentM: 0 }, terrain }, route);
    expect(calls).toBe(2);
    expect(out.ok && out.proposal.deadEnds).toBe(1);
    expect(out.ok && proposalTitle(out.proposal)).toBe('Heen en terug over hetzelfde pad');
  });
});

describe('edge cases of the whole search', () => {
  const straight: RouteFn = async (wps) => ({ ok: true, line: { source: 'brouter', points: walk(...wps) } });

  it('no slope nearby: Simpel finds nothing, Avontuurlijk is one loop without a branch', async () => {
    const plans = await proposeRoutes({ start: START, target: { distanceKm: 6, ascentM: 150 } }, straight);
    expect(plans.simple.ok).toBe(false);
    expect(plans.adventure.ok && proposalTitle(plans.adventure.proposal)).toBe('Route zonder stukken heen en terug');
  });

  it('flat: out and back without branches is called that and has one dead-end stretch', async () => {
    const plans = await proposeRoutes({ start: START, target: { distanceKm: 6, ascentM: 0 } }, straight);
    expect(plans.simple.ok && plans.simple.proposal.deadEnds).toBe(1);
    expect(plans.simple.ok && proposalTitle(plans.simple.proposal)).toBe('Heen en terug over hetzelfde pad');
  });

  it('offline: no loop, no count, no error', async () => {
    const offline: RouteFn = async () => ({ ok: false, reason: 'offline' });
    const plans = await proposeRoutes({ start: START, target: { distanceKm: 6, ascentM: 0 } }, offline);
    expect(plans.simple).toEqual({ ok: false, reason: 'offline' });
    expect(plans.adventure).toEqual({ ok: false, reason: 'offline' });
  });
});

describe('hill intervals: the slope on the map', () => {
  it('climbStretch is the stretch from the foot to the summit, the line says how often', () => {
    const foot = { ...at(0, 900), ele: 20 };
    const top = { ...at(0, 1400), ele: 70 };
    const made = composeSimple({ source: 'brouter', points: walk({ ...START, ele: 20 }, foot, top) }, { distanceKm: 8, ascentM: 300 }) as RouteProposal;
    const stretch = climbStretch(made) as RoutePoint[];
    expect(lineLength(stretch)).toBeCloseTo(made.climbLengthM as number, -1);
    expect(metersBetween(stretch[0], foot)).toBeLessThan(30);
    expect(metersBetween(stretch[stretch.length - 1], top)).toBeLessThan(30);
    // The same list, so the map does not update every render.
    expect(climbStretch(made)).toBe(stretch);
    expect(proposalNotes(made, { distanceKm: 8, ascentM: 300 })[0]).toBe(`Gemarkeerd op de kaart: hier ${made.repeats} keer op, 50 m omhoog over 500 m.`);
  });

  it('with once up and down no marking and no line about it; nor with a stretch chosen in Per stuk', () => {
    const foot = { ...at(0, 900), ele: 20 };
    const top = { ...at(0, 1400), ele: 70 };
    const made = composeSimple({ source: 'brouter', points: walk({ ...START, ele: 20 }, foot, top) }, { distanceKm: 8, ascentM: 300 }) as RouteProposal;
    const once = { ...made, repeats: 1 };
    expect(climbStretch(once)).toBeUndefined();
    expect(proposalNotes(once, { distanceKm: 8, ascentM: 300 })[0]).toBe('De helling: 50 m omhoog over 500 m.');
    expect(proposalNotes(made, { distanceKm: 8, ascentM: 300 }, false)[0]).toBe(`De helling: hier ${made.repeats} keer op, 50 m omhoog over 500 m.`);
  });

  it('out and back without a slope and Avontuurlijk have no marked stretch', () => {
    const p: RouteProposal = { style: 'adventure', source: 'brouter', points: walk(START, at(0, 1000), START), distanceM: 2000, ascentM: 0, repeatedShare: 1 };
    expect(climbStretch(p)).toBeUndefined();
    expect(climbStretch({ ...p, style: 'simple' })).toBeUndefined();
  });
});

describe('big roads', () => {
  it('BRouter: the road type per stretch becomes a marking per point; an unknown end point marks nothing', () => {
    const coords = [[5.9, 52.1, 10], [5.901, 52.1, 10], [5.902, 52.1, 10], [5.903, 52.1, 10]];
    const head = ['Longitude', 'Latitude', 'Elevation', 'Distance', 'CostPerKm', 'ElevCost', 'TurnCost', 'NodeCost', 'InitialCost', 'WayTags', 'NodeTags', 'Time', 'Energy'];
    const row = (lon: number, tags: string, dist = 68) => [String(Math.round(lon * 1e6)), '52100000', '10', String(dist), '0', '0', '0', '0', '0', tags, '', '0', '0'];
    const raw = (rows: unknown[][]) => ({ features: [{ geometry: { coordinates: coords }, properties: { messages: [head, ...rows] } }] });
    const points = mapBrouter(raw([row(5.901, 'highway=track'), row(5.903, 'highway=primary surface=asphalt', 137)])) as RoutePoint[];
    expect(points.map((p) => !!p.bigRoad)).toEqual([false, false, true, true]);
    expect(bigRoadMeters(points)).toBeCloseTo(metersBetween(points[2], points[3]), 3);
    // Reversed (the way back) counts the same.
    expect(bigRoadMeters([...points].reverse())).toBeCloseTo(bigRoadMeters(points), 6);
    const lost = mapBrouter(raw([row(5.9055, 'highway=primary')])) as RoutePoint[];
    expect(lost.some((p) => p.bigRoad)).toBe(false);
    expect(mapBrouter(raw([row(5.903, 'highway=primary_linkage')]))?.some((p) => p.bigRoad)).toBe(false);
    // A provincial road (secondary) counts as a big road too.
    expect(mapBrouter(raw([row(5.903, 'highway=secondary', 205)]))?.filter((p) => p.bigRoad)).toHaveLength(3);
    // One row too many after the last point: no error, no mark.
    const extra = mapBrouter(raw([row(5.903, 'highway=primary', 205), row(5.904, 'highway=primary')])) as RoutePoint[];
    expect(extra).toHaveLength(4);
    expect(extra.some((p) => p.bigRoad)).toBe(false);
  });

  it('a line that touches the same place twice: the end of the row is where the length also matches', () => {
    const coords = [[5.9, 52.1], [5.901, 52.1], [5.901, 52.101], [5.9, 52.101], [5.9, 52.1], [5.899, 52.1]];
    const head = ['Longitude', 'Latitude', 'Distance', 'WayTags'];
    const points = mapBrouter({ features: [{ geometry: { coordinates: coords }, properties: { messages: [head, ['5900000', '52100000', '359', 'highway=track'], ['5899000', '52100000', '68', 'highway=primary']] } }] }) as RoutePoint[];
    expect(points.map((p) => !!p.bigRoad)).toEqual([false, false, false, false, false, true]);
  });

  it('the line and the amber recognition share their beginning; at most two amber lines per row', () => {
    // Out and back says too short in a sentence.
    const p: RouteProposal = { style: 'simple', source: 'brouter', points: [START], distanceM: 4000, ascentM: 0, repeatedShare: 0, bigRoadM: 800, notice: 'Deze route stijgt 0 m; de training vraagt 100 m.' };
    const target = { distanceKm: 6, ascentM: 100 };
    const { warn, info } = loopLines(p, target, proposalNotes(p, target));
    expect(warn).toHaveLength(MAX_WARN_LINES);
    // The big road goes first and never drops; the ascent notice moves to the explanation.
    expect(warn[0].startsWith(BIG_ROAD_LEAD)).toBe(true);
    expect(warn[1]).toBe('4 km, korter dan de 6 km van je training.');
    expect(info).toContain(p.notice);
    expect(loopLines({ ...p, notice: undefined, distanceM: 6000 }, target, proposalNotes({ ...p, notice: undefined, distanceM: 6000 }, target)).warn).toEqual(['Langs een grote weg: 0,8 km.']);
  });

  it('the wiring: the request of brouterRoute and valhallaRoute follows quiet', async () => {
    const urls: string[] = [];
    const fetchImpl = vi.fn(async (u: RequestInfo | URL) => { urls.push(String(u)); return new Response('stuk', { status: 500 }); });
    await brouterRoute({ fetchImpl, quiet: false })([START, at(0, 1000)]);
    await brouterRoute({ fetchImpl })([START, at(0, 1000)]);
    await valhallaRoute({ fetchImpl, quiet: false })([START, at(0, 1000)]);
    await valhallaRoute({ fetchImpl })([START, at(0, 1000)]);
    expect(urls[0]).not.toContain('consider_noise');
    expect(urls[1]).toContain('consider_noise');
    expect(decodeURIComponent(urls[2])).not.toContain('walkway_factor');
    expect(decodeURIComponent(urls[3])).toContain('walkway_factor');
  });

  it('the wiring: findRoutes passes on avoidBigRoads, and the Briefing passes the setting along', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: RequestInfo | URL) => { urls.push(decodeURIComponent(String(u))); return new Response('stuk', { status: 500 }); }));
    const deps = { terrain: async () => undefined, offline: () => false, limitMs: 20_000 };
    await findRoutes(START, { distanceKm: 3, ascentM: 0 }, { ...deps, avoidBigRoads: false });
    const off = urls.splice(0);
    await findRoutes(START, { distanceKm: 3, ascentM: 0 }, deps);
    expect(off.length).toBeGreaterThan(0);
    expect(off.some((u) => u.includes('consider_noise') || u.includes('walkway_factor'))).toBe(false);
    expect(urls.some((u) => u.includes('consider_noise'))).toBe(true);
    expect(routeSearchSource).toContain('avoidBigRoads, ...(avoid.length');
    expect(routeSearchSource).toContain('const avoidBigRoads = settings.routeAvoidBigRoads !== false;');
  }, 30_000);

  it('setting Grote wegen mijden: on asks for the quiet road, off does not', () => {
    expect(brouterUrl([START, at(0, 1000)])).toContain('profile:consider_noise=1');
    expect(brouterUrl([START, at(0, 1000)], undefined, [], false)).not.toContain('consider_noise');
    expect(valhallaUrl([START, at(0, 1000)])).toContain('walkway_factor');
    expect(valhallaUrl([START, at(0, 1000)], [], false)).not.toContain('costing_options');
  });

  it('a line from 300 m, nothing below that', () => {
    const p: RouteProposal = { style: 'adventure', source: 'brouter', points: [START], distanceM: 6000, ascentM: 0, repeatedShare: 0 };
    const target = { distanceKm: 6, ascentM: 0 };
    expect(proposalNotes({ ...p, bigRoadM: BIG_ROAD_NOTE_M - 1 }, target)).toEqual([]);
    expect(proposalNotes({ ...p, bigRoadM: 800 }, target)).toEqual(['Langs een grote weg: 0,8 km.']);
  });
});

afterEach(() => vi.unstubAllGlobals());
