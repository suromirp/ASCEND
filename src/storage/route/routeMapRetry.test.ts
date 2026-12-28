// "Opnieuw proberen" with a missing map, and a map that fails or is late. Made-up place.
import { describe, expect, it, vi } from 'vitest';
import type { NearbyTerrain, TerrainFailure } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint } from '../../models/route';
import { retryRouteMap } from './routeMapRetry';
import { findRoutes } from './routeProposal';
import { mapAgeLine, searchLines } from '../../engine/route/planner/outcomeNotes';
import { MAP_MISSING_LINE, mapMissing, mapRetryLine } from '../../engine/route/routeSheet';

const place = { lat: 52.1, lon: 5.9 };
const MAP: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-25T08:00:00.000Z', place: { name: '', lat: 52.1, lon: 5.9 }, radiusM: 3000, features: [] };

const straight: RouteFn = async (waypoints: RoutePoint[]): Promise<RouteAnswer> => ({ ok: true, line: { source: 'brouter', points: [...waypoints, waypoints[0]].map((p) => ({ ...p, ele: 10 })) } });

describe('Opnieuw proberen: only the map', () => {
  it('the map comes in: yes, at the rounded place', async () => {
    const terrain = vi.fn(async () => MAP);
    expect(await retryRouteMap(place, undefined, undefined, { terrain, offline: () => false })).toEqual({ ok: true });
    expect(terrain).toHaveBeenCalledTimes(1);
    expect(terrain).toHaveBeenCalledWith({ name: '', lat: 52.1, lon: 5.9 }, false);
  });

  it('Overpass fails: no', async () => {
    const none = async () => undefined;
    expect((await retryRouteMap(place, undefined, undefined, { terrain: async () => undefined, offline: () => false, failure: none })).ok).toBe(false);
    expect((await retryRouteMap(place, undefined, undefined, { terrain: async () => { throw new Error('stuk'); }, offline: () => false, failure: none })).ok).toBe(false);
  });

  it('Overpass fails: the kept reason comes along', async () => {
    const failure: TerrainFailure = { at: new Date(Date.now() + 60_000).toISOString(), tries: [{ server: 'main', kind: 'refused', status: 429, ms: 300 }, { server: 'spare', kind: 'timeout', ms: 13_000 }] };
    const out = await retryRouteMap(place, undefined, undefined, { terrain: async () => undefined, offline: () => false, failure: async () => failure });
    expect(out).toEqual({ ok: false, failure });
    expect(mapRetryLine('failed', 2, out.ok ? undefined : out.failure)).toBe('De kaart kwam weer niet binnen (poging 2). De kaartserver weigerde de vraag (status 429, te veel vragen), de reserveserver antwoordde niet binnen 13 seconden. Probeer het later nog eens.');
  });

  it('too late: no, after the time limit', async () => {
    const never = () => new Promise<NearbyTerrain | undefined>(() => undefined);
    const out = await retryRouteMap(place, undefined, undefined, { terrain: never, offline: () => false, limitMs: 20 });
    expect(out.ok).toBe(false);
    expect(!out.ok && out.failure?.gaveUpAfterS).toBe(0);
  });

  it('without a network: no, without a call', async () => {
    const terrain = vi.fn(async () => MAP);
    const out = await retryRouteMap(place, undefined, undefined, { terrain, offline: () => true });
    expect(out.ok).toBe(false);
    expect(terrain).not.toHaveBeenCalled();
    expect(mapRetryLine('failed', 1, out.ok ? undefined : out.failure)).toBe('De kaart kwam niet binnen. Je telefoon had geen netwerk. Probeer het later nog eens.');
  });

  it('a precise starting point: the map around that point', async () => {
    const terrain = vi.fn(async () => MAP);
    await retryRouteMap(place, { lat: 52.11111, lon: 5.92222 }, undefined, { terrain, offline: () => false });
    expect(terrain).toHaveBeenCalledWith({ name: '', lat: 52.11111, lon: 5.92222 }, true);
  });
});

describe('the map fails during the search', () => {
  it('Overpass or the tile fails: loops without a map, and the line at the top', async () => {
    const found = await findRoutes(place, { distanceKm: 10, ascentM: 300 }, { route: straight, terrain: async () => { throw new Error('stuk'); }, cachedTerrain: async () => undefined, offline: () => false, loop: { priority: 'ascent', driveLimitMin: 30 } });
    expect(found.kind).toBe('plans');
    if (found.kind !== 'plans') return;
    expect(found.plans.map).toBe('none');
    expect(mapMissing(found.plans)).toBe(true);
  });

  it('the map is too late: the same', async () => {
    const never = () => new Promise<NearbyTerrain | undefined>(() => undefined);
    const found = await findRoutes(place, { distanceKm: 10, ascentM: 300 }, { route: straight, terrain: never, cachedTerrain: async () => undefined, offline: () => false, limitMs: 3000, loop: { priority: 'distance' } });
    expect(found.kind === 'plans' && mapMissing(found.plans)).toBe(true);
    // The search stopped waiting: the line says that, not a server reason.
    expect(found.kind === 'plans' && found.plans.mapFailure?.gaveUpAfterS).toBe(1);
  });

  it('the map failed: the reason of the server is with the loops and in the line at the top', async () => {
    const failure: TerrainFailure = { at: new Date(Date.now() + 60_000).toISOString(), tries: [{ server: 'main', kind: 'refused', status: 504, ms: 900 }, { server: 'spare', kind: 'network', ms: 400 }] };
    const found = await findRoutes(place, { distanceKm: 10, ascentM: 300 }, { route: straight, terrain: async () => undefined, cachedTerrain: async () => undefined, terrainFailure: async () => failure, offline: () => false });
    expect(found.kind).toBe('plans');
    if (found.kind !== 'plans') return;
    expect(found.plans.mapFailure).toEqual(failure);
    expect(mapRetryLine('idle', 1, found.plans.mapFailure)).toBe('Er is geen actuele kaart van de omgeving, dus de routes zijn zonder heuvels gezocht. De kaartserver weigerde de vraag (status 504, te druk), de reserveserver was niet te bereiken. Probeer het opnieuw voor je een route kiest.');
  });

  it('an old reason from an earlier attempt does not come along', async () => {
    const old: TerrainFailure = { at: new Date(Date.now() - 60_000).toISOString(), tries: [{ server: 'main', kind: 'refused', status: 429, ms: 300 }] };
    const found = await findRoutes(place, { distanceKm: 10, ascentM: 300 }, { route: straight, terrain: async () => undefined, cachedTerrain: async () => undefined, terrainFailure: async () => old, offline: () => false });
    expect(found.kind === 'plans' && found.plans.mapFailure).toBe(undefined);
    const out = await retryRouteMap(place, undefined, undefined, { terrain: async () => undefined, offline: () => false, failure: async () => old });
    expect(out).toEqual({ ok: false });
  });

  it('without a known reason: the line as before', () => {
    expect(mapRetryLine('idle', 1, undefined)).toBe(MAP_MISSING_LINE);
  });
});

describe('the map is there, but there is no slope that gets the elevation gain', () => {
  it('then no line that the map is missing, but one that there are no hills nearby', async () => {
    const flat: NearbyTerrain = { ...MAP, fetchedAt: new Date().toISOString(), features: [{ kind: 'dirt_path', lat: 52.101, lon: 5.901, distanceM: 120 }] };
    const terrainFailure = vi.fn(async () => undefined);
    const found = await findRoutes(place, { distanceKm: 10, ascentM: 120 }, { route: straight, terrain: async () => flat, cachedTerrain: async () => flat, terrainFailure, offline: () => false });
    expect(found.kind).toBe('plans');
    if (found.kind !== 'plans') return;
    expect(found.plans.map).toBeUndefined();
    expect(mapMissing(found.plans)).toBe(false);
    expect(found.plans.mapFailure).toBeUndefined();
    expect(terrainFailure).not.toHaveBeenCalled();
    const said = [...searchLines(found.plans, { distanceKm: 10, ascentM: 120 }), ...[found.plans.simple, found.plans.adventure].flatMap((o) => (o.ok && o.proposal.notice ? [o.proposal.notice] : []))].join(' ');
    expect(said).toMatch(/Geen heuvels op loopafstand, binnen 3 km|Geen helling in de buurt op de kaart/);
    expect(said).not.toContain('geen actuele kaart');
    expect(mapAgeLine(found.plans)).toBe('');
  });
});
