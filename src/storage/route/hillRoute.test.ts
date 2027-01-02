// A route over the hill you start at, through the whole search, the kept route and a backup. A made-up hill in the sea.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HillSpot, RouteFn, RoutePoint, RouteProposal, RouteTarget } from '../../models/route';
import type { RoutePlans } from '../../engine/route/planner/planInput';
import { metersBetween } from '../../engine/route/routeGeometry';
import { sessionRouteFacts, sessionRouteFrom, sessionRouteLine } from '../../engine/route/sessionRoute';
import { densify } from '../../engine/route/tileHeights';
import { readSessionRoute } from '../core/migrationsSessionRoutes';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { findRoutes, type RouteSearchDeps } from './routeProposal';

const TOP = { lat: 54, lon: 4 };
const foot = (north: number, east: number): RoutePoint => ({ lat: TOP.lat + north / 111_195, lon: TOP.lon + east / 65_360 });
const hill: HillSpot = { top: TOP, feet: [foot(0, -600), foot(400, -100), foot(450, 500)] };
const ground = (p: RoutePoint) => Math.max(0, ...hill.feet.map((f) => {
  const [a, b, c] = [metersBetween(f, p), metersBetween(p, TOP), metersBetween(f, TOP)];
  return a + b < c + 2 ? 40 * (1 - b / c) : 0;
}));
const route: RouteFn = async (points) => ({ ok: true, line: { source: 'brouter', points: densify(points).map((p) => ({ lat: p.lat, lon: p.lon, ele: 10 + ground(p) })), height: { source: 'ahn', kind: 'lidar' } } });
const target: RouteTarget = { distanceKm: 7.5, ascentM: 400, hillRepeats: false, overLimit: 0.03, run: { paceSecKm: 467, flatKm: 9, minutes: 70 } };
const deps: RouteSearchDeps = { terrain: async () => undefined, offline: () => false, route, hillAt: async () => hill };
const search = async (over: Partial<RouteSearchDeps> = {}, t = target) => {
  const found = await findRoutes(hill.feet[0], t, { ...deps, ...over }, hill.feet[0]);
  if (found.kind !== 'plans') throw new Error(found.kind);
  return found.plans;
};
const simple = (plans: RoutePlans): RouteProposal | undefined => (plans.simple.ok ? plans.simple.proposal : undefined);

afterEach(() => vi.useRealTimers());

describe('the search at the foot of a hill', () => {
  it('shows the route over the hill first, with both to choose from, and keeps it at the end', async () => {
    const heard: RoutePlans[] = [];
    const plans = await search({ named: 'adventure', onPartial: (p) => heard.push(p) });
    expect(heard).toHaveLength(1);
    expect(heard[0].shown).toBe('simple');
    expect(heard[0].hill).toBeDefined();
    expect(plans.shown).toBe('simple');
    expect(simple(plans)).toEqual(simple(heard[0]));
    expect(simple(plans)!.hill!.kind).toBe('varied');
  });
  it('starts with the kind you took last', async () => {
    expect(simple(await search({ hillKind: 'steepest' }))!.hill!.kind).toBe('steepest');
  });
  it('does not go before a kind of loop you chose yourself', async () => {
    const heard: RoutePlans[] = [];
    await search({ named: 'adventure', ownKind: true, onPartial: (p) => heard.push(p) });
    expect(heard.every((p) => p.shown === 'adventure')).toBe(true);
  });
  it('stays away without a hill, when the list fails and when the training asks no climb', async () => {
    expect((await search({ hillAt: async () => undefined })).hill).toBeUndefined();
    expect((await search({ hillAt: async () => { throw new Error('no list'); } })).hill).toBeUndefined();
    const asked = vi.fn(async () => hill);
    expect((await search({ hillAt: asked }, { ...target, ascentM: 0 })).hill).toBeUndefined();
    expect(asked).not.toHaveBeenCalled();
  });
  it('keeps both when the rest of the search runs out of time', async () => {
    let n = 0;
    const slow: RouteFn = async (w, o) => (++n === 1 ? route(w, o) : new Promise(() => undefined));
    const plans = await search({ route: slow, named: 'adventure', onPartial: () => undefined, limitMs: 300 });
    expect(simple(plans)!.hill).toBeDefined();
    expect(plans.hill).toBeDefined();
  });
});

describe('the kept route over a hill', () => {
  it('keeps its name and its times up, also through a backup, and an old one stays as it was', async () => {
    const kept = sessionRouteFrom('p1', simple(await search())!, '2027-01-02');
    expect(kept.hill).toMatchObject({ kind: 'varied' });
    expect(kept.hill!.sides.reduce((n, s) => n + s.times, 0)).toBe(kept.repeats);
    expect(readSessionRoute({ ...kept, hill: { ...kept.hill, top: 'x' } })).toEqual({ ...kept, hill: undefined });
    expect(readSessionRoute(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
    expect(sessionRouteLine(kept)).toContain('Over de heuvel');
    expect(sessionRouteFacts(kept)).toContain(`${kept.repeats} keer omhoog`);
    const { hill: _hill, ...old } = kept;
    expect(readSessionRoute(old)).not.toHaveProperty('hill');
    expect(sessionRouteLine(old)).not.toContain('heuvel');
  });
});

describe('the last choice in a backup', () => {
  it('reads only a kind it knows', () => {
    expect(cleanSettings({ routeHillKind: 'steepest' }, { n: 0 })).toMatchObject({ routeHillKind: 'steepest' });
    const skipped = { n: 0 };
    expect(cleanSettings({ routeHillKind: 'highest' }, skipped)).not.toHaveProperty('routeHillKind');
    expect(skipped.n).toBe(1);
  });
});
