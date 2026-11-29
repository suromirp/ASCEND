import { describe, expect, it } from 'vitest';
import type { NearbyTerrain, TerrainFeature } from '../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint } from '../models/route';
import type { SessionTemplate } from '../models/training';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { metersBetween, offsetPoint } from './routeGeometry';
import { proposeRoutes, failureLine } from './routePlanner';
import { firstLoopStyle, hillRepeatsFor, routeTarget } from './routeTarget';
import { walkPlanTarget } from './walkPlan';

// De fout van de eigenaar (I-173): een gewone duurloop plande herhalingen op een brug in plaats van een rondje.
// Alles is nagemaakt: een startpunt dat nergens is, een "brug" van 8 m als helling op de kaart.
const START: RoutePoint = { lat: 52.1, lon: 5.9 };
const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id) as SessionTemplate;

function feature(kind: TerrainFeature['kind'], deg: number, meters: number, heightM?: number): TerrainFeature {
  const p = offsetPoint(START, deg, meters);
  return { kind, lat: Math.round(p.lat * 1e4) / 1e4, lon: Math.round(p.lon * 1e4) / 1e4, distanceM: Math.round(meters), heightM };
}
const terrain = (...features: TerrainFeature[]): NearbyTerrain => ({ source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: 52.1, lon: 5.9 }, radiusM: 3000, features });

// Een rechte lijn, een punt per 25 m; bij twee punten stijgt het laatste stuk `height` meter (de brug).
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

// Een brug van 12 m op 900 m, een plas om heen te lopen.
const bridgeAndLake = terrain(feature('hill', 90, 900, 12), feature('water', 0, 1500), feature('water', 120, 1800), feature('water', 240, 1600));

describe('de vorm van de lus volgt de soort training (I-173, punt 4)', () => {
  it('een lange duurloop met hoogtemeters is geen heuveltraining: geen herhalingen', () => {
    const long = byId('tpl_long_run');
    const target = routeTarget({ template: long, date: '2026-11-12' });
    expect(target.ascentM).toBeGreaterThanOrEqual(20);
    expect(target.hillRepeats).toBe(false);
    expect(hillRepeatsFor(long)).toBe(false);
  });

  it('heuvelintervallen, heuvelsprints en afdalen, en heuvel op en af wandelen zijn heuveltrainingen', () => {
    expect(hillRepeatsFor(byId('tpl_hill_intervals'))).toBe(true);
    expect(hillRepeatsFor(byId('tpl_hills_descent'))).toBe(true);
    expect(hillRepeatsFor(byId('tpl_bergconditie'), 'walking_hill_repeats')).toBe(true);
    expect(hillRepeatsFor(byId('tpl_bergconditie'))).toBe(false);
    expect(hillRepeatsFor(byId('tpl_mountain_hike'))).toBe(false);
    expect(routeTarget({ template: byId('tpl_hill_intervals'), date: '2026-11-12' }).hillRepeats).toBe(true);
    expect(routeTarget({ template: byId('tpl_bergconditie'), date: '2026-11-12', modalityKey: 'walking_hill_repeats' }).hillRepeats).toBe(true);
  });

  it('de duurloop krijgt geen herhalingen op de brug: Heen en weer is heen en terug, het Rondje blijft staan', async () => {
    const target = routeTarget({ template: byId('tpl_long_run'), date: '2026-11-12' });
    const plans = await proposeRoutes({ start: START, target, terrain: bridgeAndLake, loop: { priority: 'ascent' } }, fakeRoute(12, 300));
    expect(plans.simple.ok).toBe(true);
    if (plans.simple.ok) expect(plans.simple.proposal.repeats).toBeUndefined();
    for (const o of Object.values(plans.choices?.simple ?? {})) if (o.ok) expect(o.proposal.repeats).toBeUndefined();
    // Het rondje haalt de hoogtemeters niet: de lus zegt het eerlijk.
    expect(plans.adventure.ok).toBe(true);
    if (plans.adventure.ok) expect(plans.adventure.proposal.notice).toMatch(/Deze lus stijgt \d+ m; de training vraagt 300 m\./);
    // Ook zonder de keuze (de oude som).
    const plain = await proposeRoutes({ start: START, target, terrain: bridgeAndLake }, fakeRoute(12, 300));
    if (plain.simple.ok) expect(plain.simple.proposal.repeats).toBeUndefined();
  });

  it('Wandeling plannen met heuvels herhaalt ook geen helling op de brug (Warden 29 november)', async () => {
    const target = walkPlanTarget({ km: 5, climb: 'hilly' });
    expect(target.hillRepeats).toBe(false);
    const plans = await proposeRoutes({ start: START, target, terrain: bridgeAndLake, loop: { priority: 'ascent' } }, fakeRoute(12, 300));
    if (plans.simple.ok) expect(plans.simple.proposal.repeats).toBeUndefined();
    for (const o of Object.values(plans.choices?.simple ?? {})) if (o.ok) expect(o.proposal.repeats).toBeUndefined();
    expect(firstLoopStyle(target, 'simple')).toBe('adventure');
    // Vlak of zonder voorkeur: geen hoogtemeters, dan geen veld.
    expect(walkPlanTarget({ km: 5, climb: 'flat' }).hillRepeats).toBeUndefined();
  });

  it('een heuveltraining herhaalt de helling nog wel', async () => {
    const target = routeTarget({ template: byId('tpl_hill_intervals'), date: '2026-11-12' });
    const plans = await proposeRoutes({ start: START, target, terrain: bridgeAndLake, loop: { priority: 'ascent' } }, fakeRoute(12, 300));
    expect(plans.simple.ok && (plans.simple.proposal.repeats ?? 0) > 1).toBe(true);
  });

  it('welke lus eerst: Heen en weer bij een heuveltraining, een Rondje bij alles anders', () => {
    expect(firstLoopStyle({ hillRepeats: true }, 'adventure')).toBe('simple');
    expect(firstLoopStyle({ hillRepeats: false }, 'simple')).toBe('adventure');
    // Zonder hoogtemeters of zonder het veld: de instelling Welke lus eerst, zoals voorheen.
    expect(firstLoopStyle({}, 'simple')).toBe('simple');
    expect(firstLoopStyle({}, undefined)).toBe('adventure');
  });

  it('Heen en weer zonder helling zegt geen helling in zijn fout', () => {
    expect(failureLine('simple', { ok: false, reason: 'nothing' }, false, { hillRepeats: false })).toBe('Geen pad gevonden vanaf je plek.');
  });
});
