import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint } from '../../models/route';
import type { SessionTemplate } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { metersBetween, offsetPoint } from './routeGeometry';
import { proposeRoutes } from './planner/proposeRoutes';
import { failureLine } from './planner/outcomeNotes';
import { firstLoopStyle, hillRepeatsFor, routeTarget } from './routeTarget';
import { walkPlanTarget } from './walkPlan';

// A plain steady run once planned repeats on a bridge instead of a round loop. Made up: an 8 m
// "bridge" as a map hill.
const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;

function feature(kind: TerrainFeature['kind'], deg: number, meters: number, heightM?: number): TerrainFeature {
  const p = offsetPoint(START, deg, meters);
  return { kind, lat: Math.round(p.lat * 1e4) / 1e4, lon: Math.round(p.lon * 1e4) / 1e4, distanceM: Math.round(meters), heightM };
}
const terrain = (...features: TerrainFeature[]): NearbyTerrain => ({ source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: 52.1, lon: 5.9 }, radiusM: 3000, features });

// A straight line, a point per 25 m; with two points the last part rises `height` metres (the
// bridge).
function fakeRoute(height: number, climbLen: number): RouteFn {
  return (async (waypoints: RoutePoint[]): Promise<RouteAnswer> => {
    const points: RoutePoint[] = [];
    for (let w = 1; w < waypoints.length; w++) {
      const a = waypoints[w - 1];
      const b = waypoints[w];
      const len = metersBetween(a, b);
      const steps = Math.max(1, Math.round(len / 25));
      for (let i = w === 1 ? 0 : 1; i <= steps; i++) {
        const t = i / steps;
        const climb = waypoints.length === 2 ? Math.max(0, 1 - (len * (1 - t)) / climbLen) * height : 0;
        points.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, ele: 2 + climb });
      }
    }
    return { ok: true, line: { source: 'brouter', points } };
  }) as RouteFn;
}

// A 12 m bridge at 900 m and a pond to walk around.
const bridgeAndLake = terrain(feature('hill', 90, 900, 12), feature('water', 0, 1500), feature('water', 120, 1800), feature('water', 240, 1600));

describe('the shape of the loop follows the type of training (point 4)', () => {
  it('a long endurance run with elevation gain is no hill training: no repeats', () => {
    const long = byId('tpl_long_run');
    const target = routeTarget({ template: long, date: '2026-11-12' });
    expect(target.ascentM).toBeGreaterThanOrEqual(20);
    expect(target.hillRepeats).toBe(false);
    expect(hillRepeatsFor(long)).toBe(false);
  });

  it('hill intervals, hill sprints and descending, and walking up and down hills are hill trainings', () => {
    expect(hillRepeatsFor(byId('tpl_hill_intervals'))).toBe(true);
    expect(hillRepeatsFor(byId('tpl_hills_descent'))).toBe(true);
    expect(hillRepeatsFor(byId('tpl_bergconditie'), 'walking_hill_repeats')).toBe(true);
    expect(hillRepeatsFor(byId('tpl_bergconditie'))).toBe(false);
    expect(hillRepeatsFor(byId('tpl_mountain_hike'))).toBe(false);
    expect(routeTarget({ template: byId('tpl_hill_intervals'), date: '2026-11-12' }).hillRepeats).toBe(true);
    expect(routeTarget({ template: byId('tpl_bergconditie'), date: '2026-11-12', modalityKey: 'walking_hill_repeats' }).hillRepeats).toBe(true);
  });

  it('the endurance run gets no repeats on the bridge: Heen en weer is out and back, the Rondje stays', async () => {
    const target = routeTarget({ template: byId('tpl_long_run'), date: '2026-11-12' });
    const plans = await proposeRoutes({ start: START, target, terrain: bridgeAndLake, loop: { priority: 'ascent' } }, fakeRoute(12, 300));
    expect(plans.simple.ok).toBe(true);
    if (plans.simple.ok) expect(plans.simple.proposal.repeats).toBeUndefined();
    for (const o of Object.values(plans.choices?.simple ?? {})) if (o.ok) expect(o.proposal.repeats).toBeUndefined();
    // The round loop misses the height and says so.
    expect(plans.adventure.ok).toBe(true);
    if (plans.adventure.ok) expect(plans.adventure.proposal.notice).toMatch(/Deze route stijgt \d+ m; de training vraagt 300 m\./);
    // Also without the choice (the old sum).
    const plain = await proposeRoutes({ start: START, target, terrain: bridgeAndLake }, fakeRoute(12, 300));
    if (plain.simple.ok) expect(plain.simple.proposal.repeats).toBeUndefined();
  });

  it('Wandeling plannen with hills does not repeat a slope on the bridge either (29 November)', async () => {
    const target = walkPlanTarget({ km: 5, climb: 'hilly' });
    expect(target.hillRepeats).toBe(false);
    const plans = await proposeRoutes({ start: START, target, terrain: bridgeAndLake, loop: { priority: 'ascent' } }, fakeRoute(12, 300));
    if (plans.simple.ok) expect(plans.simple.proposal.repeats).toBeUndefined();
    for (const o of Object.values(plans.choices?.simple ?? {})) if (o.ok) expect(o.proposal.repeats).toBeUndefined();
    expect(firstLoopStyle(target, 'simple')).toBe('adventure');
    // Flat or no preference: no ascent, so no field.
    expect(walkPlanTarget({ km: 5, climb: 'flat' }).hillRepeats).toBeUndefined();
  });

  it('a hill training does still repeat the slope', async () => {
    const target = routeTarget({ template: byId('tpl_hill_intervals'), date: '2026-11-12' });
    const plans = await proposeRoutes({ start: START, target, terrain: bridgeAndLake, loop: { priority: 'ascent' } }, fakeRoute(12, 300));
    expect(plans.simple.ok && (plans.simple.proposal.repeats ?? 0) > 1).toBe(true);
  });

  it('which loop first: Heen en weer for a hill training, a Rondje for everything else', () => {
    expect(firstLoopStyle({ hillRepeats: true }, 'adventure')).toBe('simple');
    expect(firstLoopStyle({ hillRepeats: false }, 'simple')).toBe('adventure');
    // Without ascent or without the field the setting decides.
    expect(firstLoopStyle({}, 'simple')).toBe('simple');
    expect(firstLoopStyle({}, undefined)).toBe('adventure');
  });

  it('Heen en weer without a slope says no slope in its error', () => {
    expect(failureLine('simple', { ok: false, reason: 'nothing' }, false, { hillRepeats: false })).toBe('Geen pad gevonden vanaf je plek.');
  });
});
