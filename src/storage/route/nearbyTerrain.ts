// Hills and stairs around a place, cached per place on this device and never in a backup,
// without address or name. Only the loop's own start (`exact`) is stored to four decimals, the
// rest rounded. At most once per 90 days, at most 30 places, or 30 days and six places with long
// keeping off. Never throws. Nothing goes to OpenStreetMap before consent.

import { MetaRepo } from '../core/database';
import { SettingsRepo } from '../settings/databaseSettings';
import { distanceMeters, fetchNearbyTerrainResult, fetchScenery, onlyCooldown, overpassCooling, type OverpassOptions } from '../../integrations/overpass';
import { roundCoordinate } from '../../integrations/openMeteo';
import type { NearbyTerrain, TerrainFailure } from '../../models/nearbyTerrain';
import type { WeatherPlace } from '../../models/weather';

const KEY = 'nearbyTerrain';
const ASKED_KEY = 'nearbyTerrainAsked';
// Why the map of a place last failed to arrive (kind, status, time per server), so the sheet can
// give the reason. Same cache rules; a successful fetch clears the reason.
const FAILURE_KEY = 'nearbyTerrainFailure';
export const TERRAIN_FETCH_DAYS = 90;
export const TERRAIN_MAX_PLACES = 30;
// The limits when long keeping of the area map is off.
export const TERRAIN_SHORT_DAYS = 30;
export const TERRAIN_SHORT_PLACES = 6;
// A saved map covers a point when it lies this far inside its circle, because loops reach around
// it.
const TERRAIN_COVER_MARGIN_M = 1_000;

interface TerrainLimits {
  days: number;
  places: number;
}

// The limits from the setting; without setting or storage the long ones.
async function terrainLimits(): Promise<TerrainLimits> {
  try {
    const s = await SettingsRepo.get();
    return s.terrainKeepLong === false ? { days: TERRAIN_SHORT_DAYS, places: TERRAIN_SHORT_PLACES } : { days: TERRAIN_FETCH_DAYS, places: TERRAIN_MAX_PLACES };
  } catch {
    return { days: TERRAIN_FETCH_DAYS, places: TERRAIN_MAX_PLACES };
  }
}

// `exact` (the loop's own start) gets its own key with four decimals, next to the rounded place.
const r4 = (v: number) => Math.round(v * 10_000) / 10_000;
export const terrainKey = (place: WeatherPlace, exact = false): string =>
  exact ? `${r4(place.lat).toFixed(4)},${r4(place.lon).toFixed(4)}` : `${roundCoordinate(place.lat).toFixed(2)},${roundCoordinate(place.lon).toFixed(2)}`;

function valid(t: unknown): t is NearbyTerrain {
  const x = t as NearbyTerrain | undefined;
  return !!x && typeof x.fetchedAt === 'string' && Array.isArray(x.features) && typeof x.place?.lat === 'number' && typeof x.place?.lon === 'number';
}

async function readAll(): Promise<Record<string, NearbyTerrain>> {
  try {
    const all = await MetaRepo.get<Record<string, NearbyTerrain>>(KEY);
    if (!all || typeof all !== 'object') return {};
    return Object.fromEntries(Object.entries(all).filter(([, v]) => valid(v)));
  } catch {
    return {};
  }
}

// The saved map of a nearby place whose circle amply covers the point, closest first, with
// distances recalculated from the point and marked stale. Undefined if there is none.
export function coveringTerrain(all: Record<string, NearbyTerrain>, place: WeatherPlace, exact = false): NearbyTerrain | undefined {
  const lat = exact ? r4(place.lat) : roundCoordinate(place.lat);
  const lon = exact ? r4(place.lon) : roundCoordinate(place.lon);
  let best: { t: NearbyTerrain; d: number } | undefined;
  for (const t of Object.values(all)) {
    const d = distanceMeters(lat, lon, t.place.lat, t.place.lon);
    if (d + TERRAIN_COVER_MARGIN_M >= t.radiusM) continue;
    if (!best || d < best.d) best = { t, d };
  }
  if (!best) return undefined;
  const features = best.t.features.map((f) => ({ ...f, distanceM: distanceMeters(lat, lon, f.lat, f.lon) })).sort((a, b) => a.distanceM - b.distanceM);
  return { ...best.t, place: { name: '', lat, lon }, radiusM: best.t.radiusM - best.d, features, stale: true };
}

// The saved map of this place; without it, with `nearby` on, that of a nearby place as a stale
// map.
export async function getNearbyTerrain(place: WeatherPlace, exact = false, nearby = true): Promise<NearbyTerrain | undefined> {
  const all = await readAll();
  return all[terrainKey(place, exact)] ?? (nearby ? coveringTerrain(all, place, exact) : undefined);
}

// Whether the user said yes on this device. A no is not stored: it turns the switch off, and
// turning it on asks again.
export async function hasTerrainConsent(): Promise<boolean> {
  try {
    return (await MetaRepo.get<string>(ASKED_KEY)) === 'yes';
  } catch {
    return false;
  }
}

export async function grantTerrainConsent(): Promise<void> {
  try {
    await MetaRepo.set(ASKED_KEY, 'yes');
  } catch {
    // Without storage the app asks again next time.
  }
}

const inFlight = new Map<string, Promise<NearbyTerrain | undefined>>();

function validFailure(f: unknown): f is TerrainFailure {
  const x = f as TerrainFailure | undefined;
  return !!x && typeof x.at === 'string' && Array.isArray(x.tries);
}

async function readFailures(): Promise<Record<string, TerrainFailure>> {
  try {
    const all = await MetaRepo.get<Record<string, TerrainFailure>>(FAILURE_KEY);
    if (!all || typeof all !== 'object') return {};
    return Object.fromEntries(Object.entries(all).filter(([, v]) => validFailure(v)));
  } catch {
    return {};
  }
}

// The reason of the last failed fetch, or undefined when the last one succeeded or never ran.
export async function getTerrainFailure(place: WeatherPlace, exact = false): Promise<TerrainFailure | undefined> {
  return (await inQueue(readFailures))[terrainKey(place, exact)];
}

function noteFailure(key: string, failure: TerrainFailure | null, maxPlaces = TERRAIN_MAX_PLACES): Promise<void> {
  return inQueue(async () => {
    try {
      const all = await readFailures();
      if (failure) all[key] = failure;
      else if (!(key in all)) return;
      else delete all[key];
      const newest = Object.entries(all).sort((a, b) => Date.parse(b[1].at) - Date.parse(a[1].at)).slice(0, maxPlaces);
      await MetaRepo.set(FAILURE_KEY, Object.fromEntries(newest));
    } catch {
      // Without storage the reason stays in memory only.
    }
  });
}

// A key with four decimals: the loop's own start (`exact`).
const isExactKey = (key: string) => /^-?\d+\.\d{4},-?\d+\.\d{4}$/.test(key);

// One queue for every step that reads and writes this cache, so a search never reads a state
// from before a clear and writes a cleared point back, and two searches do not overwrite each
// other. The fetch stays outside the queue, so a clear never waits on the network. A second tab
// has its own queue.
let queue: Promise<unknown> = Promise.resolve();
function inQueue<T>(step: () => Promise<T>): Promise<T> {
  const run = queue.then(step, step);
  queue = run.catch(() => undefined);
  return run;
}

// Counts each clear at the moment it is asked. The queue is not enough for a search already
// running: after the clear its place is gone from the read, and without this count it would add
// it back.
const clears = { exact: 0 };

const fresh = (t: NearbyTerrain, now: Date, days = TERRAIN_FETCH_DAYS) => now.getTime() - Date.parse(t.fetchedAt) < days * 86_400_000;
const withoutScenery = (t: NearbyTerrain) => t.features.filter((f) => f.kind !== 'water' && f.kind !== 'wood');

// Water and forest are a second step. If it fails the place stays without them.
async function addScenery(base: NearbyTerrain, place: WeatherPlace, options: OverpassOptions): Promise<NearbyTerrain> {
  const answer = await fetchScenery(place, options);
  if (!answer.ok) return base;
  return { ...base, features: [...withoutScenery(base), ...answer.value].sort((a, b) => a.distanceM - b.distanceM), scenery: true };
}

// The cached result when fresh enough, otherwise a new search. On failure the old result of the
// same place stays, unrenewed, and getTerrainFailure gives the reason. Without one, a covering
// nearby map. Anything overdue or borrowed is marked `stale` and never saved as such.
// `needScenery` also fetches water and forest.
export function refreshNearbyTerrain(place: WeatherPlace, options: OverpassOptions & { needScenery?: boolean } = {}): Promise<NearbyTerrain | undefined> {
  const key = terrainKey(place, options.exact);
  const flightKey = options.needScenery ? `${key}+scenery` : key;
  const running = inFlight.get(flightKey);
  if (running) return running;
  const job = (async () => {
    const now = options.now ?? new Date();
    const clearsAtStart = { ...clears };
    const limits = await terrainLimits();
    const all = await inQueue(readAll);
    const have = all[key];
    const haveFresh = have && fresh(have, now, limits.days);
    if (haveFresh && (!options.needScenery || have.scenery)) return have;
    let next: NearbyTerrain;
    if (haveFresh) {
      next = await addScenery(have, place, { ...options, now });
      if (next === have) return have;
    } else {
      const answer = await fetchNearbyTerrainResult(place, { ...options, now });
      if (!answer.ok) {
        // Only a 429 cooldown (no request made) keeps the previous reason.
        if (!onlyCooldown(answer.failure)) await noteFailure(key, answer.failure, limits.places);
        return have ? { ...have, stale: true as const } : coveringTerrain(all, place, options.exact);
      }
      await noteFailure(key, null, limits.places);
      next = options.needScenery ? await addScenery(answer.value, place, { ...options, now }) : answer.value;
    }
    // Re-read inside the queue before adding, so anything cleared meanwhile stays gone. Do not
    // save when the place of this search was itself cleared while it ran.
    await inQueue(async () => {
      if (isExactKey(key) && clears.exact !== clearsAtStart.exact) return;
      const stored = await readAll();
      stored[key] = next;
      const newest = Object.entries(stored).sort((a, b) => Date.parse(b[1].fetchedAt) - Date.parse(a[1].fetchedAt)).slice(0, limits.places);
      try {
        await MetaRepo.set(KEY, Object.fromEntries(newest));
      } catch {
        // Failing to save is no reason to drop the answer.
      }
    });
    return next;
  })().finally(() => {
    inFlight.delete(flightKey);
  });
  inFlight.set(flightKey, job);
  return job;
}

// Removes the four decimal places, so a removed or replaced start point does not linger. Rounded
// places stay.
export function clearExactTerrain(): Promise<void> {
  clears.exact++;
  return inQueue(async () => {
    try {
      const all = await readAll();
      const rounded = Object.entries(all).filter(([key]) => !isExactKey(key));
      if (rounded.length !== Object.keys(all).length) await MetaRepo.set(KEY, Object.fromEntries(rounded));
      const failures = await readFailures();
      const kept = Object.entries(failures).filter(([key]) => !isExactKey(key));
      if (kept.length !== Object.keys(failures).length) await MetaRepo.set(FAILURE_KEY, Object.fromEntries(kept));
    } catch {
      // Nothing to clear.
    }
  });
}

// Fetches the map of a saved place in the background, outside the route search, so the search
// finds it in the cache. Only with consent, the setting on, network, no fresh map, and after a
// failure at most once a day per place. After a 429 it asks nothing (`automatic`). Never throws.
const PREFETCH_RETRY_MS = 86_400_000;
export async function prefetchPlaceTerrain(place: WeatherPlace, options: OverpassOptions = {}): Promise<'fetched' | 'skipped' | 'failed'> {
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'skipped';
    if (!(await hasTerrainConsent())) return 'skipped';
    const settings = await SettingsRepo.get();
    if (settings.terrainPrefetch === false) return 'skipped';
    const now = options.now ?? new Date();
    const key = terrainKey(place, options.exact);
    const limits = await terrainLimits();
    const have = (await inQueue(readAll))[key];
    if (have && fresh(have, now, limits.days)) return 'skipped';
    const failed = (await inQueue(readFailures))[key];
    if (failed && now.getTime() - Date.parse(failed.at) < PREFETCH_RETRY_MS) return 'skipped';
    if (overpassCooling()) return 'skipped';
    const got = await refreshNearbyTerrain(place, { ...options, now, automatic: true });
    return got && !got.stale ? 'fetched' : 'failed';
  } catch {
    return 'failed';
  }
}
