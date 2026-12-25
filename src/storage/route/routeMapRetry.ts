// "Opnieuw proberen" for a missing area map: fetches only hills and paths around the place, with
// the same place and rounding as findRoutes and a time limit. Never throws.

import { getTerrainFailure, refreshNearbyTerrain } from './nearbyTerrain';
import { failureSince, gaveUpFailure } from './routeProposal';
import { roundStart } from '../../engine/route/routeTarget';
import { isOffline } from '../../integrations/routing';
import { ELEVATION_TIMEOUT_MS, OVERPASS_SERVERS, OVERPASS_TIMEOUT_MS } from '../../integrations/overpass';
import type { NearbyTerrain, TerrainFailure } from '../../models/nearbyTerrain';
import type { RoutePoint } from '../../models/route';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

// The limit of the Overpass call on both servers plus elevation, with a second of margin.
const MAP_RETRY_LIMIT_MS = OVERPASS_SERVERS.length * OVERPASS_TIMEOUT_MS + ELEVATION_TIMEOUT_MS + 1_000;

export interface MapRetryDeps {
  terrain?: (place: { name: string; lat: number; lon: number }, exact: boolean) => Promise<NearbyTerrain | undefined>;
  offline?: () => boolean;
  limitMs?: number;
  failure?: (place: { name: string; lat: number; lon: number }, exact: boolean) => Promise<TerrainFailure | undefined>;
}

// ok: the map is there. Otherwise the reason, when known.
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
