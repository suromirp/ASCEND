// I-160: Opnieuw proberen bij een ontbrekende kaart, en een kaart die faalt of te laat is. Nagemaakte plek.
import { describe, expect, it, vi } from 'vitest';
import type { NearbyTerrain, TerrainFailure } from '../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint } from '../models/route';
import { retryRouteMap } from './routeMapRetry';
import { findRoutes } from './routeProposal';
import { mapAgeLine, searchLines } from '../engine/routePlanner';
import { MAP_MISSING_LINE, mapMissing, mapRetryLine } from '../engine/routeSheet';

const place = { lat: 52.1, lon: 5.9 };
const MAP: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-25T08:00:00.000Z', place: { name: '', lat: 52.1, lon: 5.9 }, radiusM: 3000, features: [] };

const straight: RouteFn = async (waypoints: RoutePoint[]): Promise<RouteAnswer> => ({ ok: true, line: { source: 'brouter', points: [...waypoints, waypoints[0]].map((p) => ({ ...p, ele: 10 })) } });

describe('Opnieuw proberen: alleen de kaart', () => {
  it('de kaart komt binnen: ja, op de afgeronde plek', async () => {
    const terrain = vi.fn(async () => MAP);
    expect(await retryRouteMap(place, undefined, undefined, { terrain, offline: () => false })).toEqual({ ok: true });
    expect(terrain).toHaveBeenCalledTimes(1);
    expect(terrain).toHaveBeenCalledWith({ name: '', lat: 52.1, lon: 5.9 }, false);
  });

  it('Overpass faalt: nee', async () => {
    const none = async () => undefined;
    expect((await retryRouteMap(place, undefined, undefined, { terrain: async () => undefined, offline: () => false, failure: none })).ok).toBe(false);
    expect((await retryRouteMap(place, undefined, undefined, { terrain: async () => { throw new Error('stuk'); }, offline: () => false, failure: none })).ok).toBe(false);
  });

  it('Overpass faalt: de bewaarde reden komt mee (I-172)', async () => {
    const failure: TerrainFailure = { at: new Date(Date.now() + 60_000).toISOString(), tries: [{ server: 'main', kind: 'refused', status: 429, ms: 300 }, { server: 'spare', kind: 'timeout', ms: 13_000 }] };
    const out = await retryRouteMap(place, undefined, undefined, { terrain: async () => undefined, offline: () => false, failure: async () => failure });
    expect(out).toEqual({ ok: false, failure });
    expect(mapRetryLine('failed', 2, out.ok ? undefined : out.failure)).toBe('De kaart kwam weer niet binnen (poging 2). De kaartserver weigerde de vraag (status 429, te veel vragen), de reserveserver antwoordde niet binnen 13 seconden. Probeer het later nog eens.');
  });

  it('te laat: nee, na de tijdgrens', async () => {
    const never = () => new Promise<NearbyTerrain | undefined>(() => undefined);
    const out = await retryRouteMap(place, undefined, undefined, { terrain: never, offline: () => false, limitMs: 20 });
    expect(out.ok).toBe(false);
    expect(!out.ok && out.failure?.gaveUpAfterS).toBe(0);
  });

  it('zonder netwerk: nee, zonder aanroep', async () => {
    const terrain = vi.fn(async () => MAP);
    const out = await retryRouteMap(place, undefined, undefined, { terrain, offline: () => true });
    expect(out.ok).toBe(false);
    expect(terrain).not.toHaveBeenCalled();
    expect(mapRetryLine('failed', 1, out.ok ? undefined : out.failure)).toBe('De kaart kwam niet binnen. Je telefoon had geen netwerk. Probeer het later nog eens.');
  });

  it('een precies startpunt: de kaart om dat punt', async () => {
    const terrain = vi.fn(async () => MAP);
    await retryRouteMap(place, { lat: 52.11111, lon: 5.92222 }, undefined, { terrain, offline: () => false });
    expect(terrain).toHaveBeenCalledWith({ name: '', lat: 52.11111, lon: 5.92222 }, true);
  });
});

describe('De kaart faalt tijdens het zoeken', () => {
  it('Overpass of de tegel faalt: lussen zonder kaart, en de regel bovenaan', async () => {
    const found = await findRoutes(place, { distanceKm: 10, ascentM: 300 }, { route: straight, terrain: async () => { throw new Error('stuk'); }, cachedTerrain: async () => undefined, offline: () => false, loop: { priority: 'ascent', driveLimitMin: 30 } });
    expect(found.kind).toBe('plans');
    if (found.kind !== 'plans') return;
    expect(found.plans.map).toBe('none');
    expect(mapMissing(found.plans)).toBe(true);
  });

  it('de kaart is te laat: hetzelfde', async () => {
    const never = () => new Promise<NearbyTerrain | undefined>(() => undefined);
    const found = await findRoutes(place, { distanceKm: 10, ascentM: 300 }, { route: straight, terrain: never, cachedTerrain: async () => undefined, offline: () => false, limitMs: 3000, loop: { priority: 'distance' } });
    expect(found.kind === 'plans' && mapMissing(found.plans)).toBe(true);
    // De zoektocht wachtte niet langer: dat zegt de regel, niet een reden van de server.
    expect(found.kind === 'plans' && found.plans.mapFailure?.gaveUpAfterS).toBe(1);
  });

  it('de kaart faalde: de reden van de server staat bij de lussen en in de regel bovenaan (I-172)', async () => {
    const failure: TerrainFailure = { at: new Date(Date.now() + 60_000).toISOString(), tries: [{ server: 'main', kind: 'refused', status: 504, ms: 900 }, { server: 'spare', kind: 'network', ms: 400 }] };
    const found = await findRoutes(place, { distanceKm: 10, ascentM: 300 }, { route: straight, terrain: async () => undefined, cachedTerrain: async () => undefined, terrainFailure: async () => failure, offline: () => false });
    expect(found.kind).toBe('plans');
    if (found.kind !== 'plans') return;
    expect(found.plans.mapFailure).toEqual(failure);
    expect(mapRetryLine('idle', 1, found.plans.mapFailure)).toBe('Er is geen actuele kaart van de omgeving, dus de lussen zijn zonder heuvels gezocht. De kaartserver weigerde de vraag (status 504, te druk), de reserveserver was niet te bereiken. Probeer het opnieuw voor je een route kiest.');
  });

  it('een oude reden van een eerdere poging komt niet mee (Warden)', async () => {
    const old: TerrainFailure = { at: new Date(Date.now() - 60_000).toISOString(), tries: [{ server: 'main', kind: 'refused', status: 429, ms: 300 }] };
    const found = await findRoutes(place, { distanceKm: 10, ascentM: 300 }, { route: straight, terrain: async () => undefined, cachedTerrain: async () => undefined, terrainFailure: async () => old, offline: () => false });
    expect(found.kind === 'plans' && found.plans.mapFailure).toBe(undefined);
    const out = await retryRouteMap(place, undefined, undefined, { terrain: async () => undefined, offline: () => false, failure: async () => old });
    expect(out).toEqual({ ok: false });
  });

  it('zonder bekende reden: de regel van voorheen', () => {
    expect(mapRetryLine('idle', 1, undefined)).toBe(MAP_MISSING_LINE);
  });
});

describe('De kaart is er, maar er ligt geen helling die de hoogtemeters haalt (I-172)', () => {
  it('dan geen regel dat de kaart ontbreekt, wel dat er geen heuvels in de buurt zijn', async () => {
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
    expect(said).toMatch(/Geen heuvels binnen 3 km|Geen helling in de buurt op de kaart/);
    expect(said).not.toContain('geen actuele kaart');
    expect(mapAgeLine(found.plans)).toBe('');
  });
});
