// ASCEND: Opnieuw proberen bij een ontbrekende kaart van de omgeving (I-160). Haalt alleen de heuvels en
// paden rond de plek opnieuw op (storage/nearbyTerrain.ts, dezelfde plek en afronding als findRoutes), met
// een grens in tijd; het zoeken van de lussen daarna is een gewone nieuwe zoektocht. Gooit nooit: de
// uitkomst is ja (de kaart is er) of nee (niet binnen of zonder netwerk).

import { getTerrainFailure, refreshNearbyTerrain } from './nearbyTerrain';
import { failureSince, gaveUpFailure } from './routeProposal';
import { roundStart } from '../engine/routeTarget';
import { isOffline } from '../integrations/routing';
import { ELEVATION_TIMEOUT_MS, OVERPASS_SERVERS, OVERPASS_TIMEOUT_MS } from '../integrations/overpass';
import type { NearbyTerrain, TerrainFailure } from '../models/nearbyTerrain';
import type { RoutePoint } from '../models/route';
import { TimeoutError, withTimeout } from '../utils/withTimeout';

// De grens van de Overpass-aanroep op beide servers (hoofd en reserve) en de hoogtes samen, plus een seconde marge.
export const MAP_RETRY_LIMIT_MS = OVERPASS_SERVERS.length * OVERPASS_TIMEOUT_MS + ELEVATION_TIMEOUT_MS + 1_000;

export interface MapRetryDeps {
  terrain?: (place: { name: string; lat: number; lon: number }, exact: boolean) => Promise<NearbyTerrain | undefined>;
  offline?: () => boolean;
  limitMs?: number;
  failure?: (place: { name: string; lat: number; lon: number }, exact: boolean) => Promise<TerrainFailure | undefined>;
}

// ok: de kaart is er. Anders de reden (I-172), als die bekend is.
export type MapRetryOutcome = { ok: true } | { ok: false; failure?: TerrainFailure };

export async function retryRouteMap(place: { lat: number; lon: number }, exactStart?: RoutePoint, terrainAt?: RoutePoint, deps: MapRetryDeps = {}): Promise<MapRetryOutcome> {
  if ((deps.offline ?? isOffline)()) return { ok: false, failure: { at: new Date().toISOString(), tries: [{ server: 'main', kind: 'offline', ms: 0 }] } };
  const terrainOf = deps.terrain ?? ((p, exact) => refreshNearbyTerrain(p, { exact }));
  const at = exactStart ? terrainAt ?? exactStart : roundStart(place);
  const limitMs = deps.limitMs ?? MAP_RETRY_LIMIT_MS;
  const where = { name: '', lat: at.lat, lon: at.lon };
  const began = Date.now();
  try {
    const terrain = await withTimeout(terrainOf(where, !!exactStart), limitMs);
    if (terrain !== undefined) return { ok: true };
  } catch (err) {
    if (err instanceof TimeoutError) return { ok: false, failure: gaveUpFailure(limitMs) };
  }
  const failure = failureSince(await (deps.failure ?? getTerrainFailure)(where, !!exactStart).catch(() => undefined), began);
  return failure ? { ok: false, failure } : { ok: false };
}
