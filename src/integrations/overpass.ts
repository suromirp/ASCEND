// Hills, stairs, unpaved paths, sports grounds and tracks around a place from OpenStreetMap through Overpass, with the
// height from Open-Meteo. A place goes out rounded to two decimals; with `exact` (the user's own starting point of a
// loop) to four. Never a name of the user. Never throws: the main server first, on any error the spare one once, and
// then the reason comes back. Map data from OpenStreetMap, licence ODbL (https://www.openstreetmap.org/copyright), on
// both servers.

import type { NearbyTerrain, TerrainFailure, TerrainFeature, TerrainKind, TerrainServerFailure } from '../models/nearbyTerrain';
import type { Roundabout } from '../models/turnCue';
import type { WeatherPlace } from '../models/weather';
import { roundCoordinate } from './openMeteo';
import type { AdventureCandidate, AdventureKind } from '../engine/route/adventurePlaces';

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
export const OVERPASS_SPARE_URL = 'https://overpass.private.coffee/api/interpreter';
export const OVERPASS_SERVERS: { server: TerrainServerFailure['server']; url: string }[] = [
  { server: 'main', url: OVERPASS_URL },
  { server: 'spare', url: OVERPASS_SPARE_URL },
];
const ELEVATION_URL = 'https://api.open-meteo.com/v1/elevation';
export const OSM_COPYRIGHT = 'https://www.openstreetmap.org/copyright';
export const DEFAULT_RADIUS_M = 3000;
/** Our own limit is longer than the [timeout] in the query, so that the server can give its own error. */
export const OVERPASS_QUERY_TIMEOUT_S = 10;
export const OVERPASS_TIMEOUT_MS = 13_000;
export const ELEVATION_TIMEOUT_MS = 8_000;
// The nearest first.
const MAX_HILLS_WITH_HEIGHT = 12;
const MAX_PER_KIND = 8;
const UNPAVED = '^(dirt|ground|earth|grass|gravel|fine_gravel|compacted|unpaved|sand)$';

export interface OverpassOptions {
  fetchImpl?: typeof fetch;
  radiusM?: number;
  now?: Date;
  /** Search around the point itself (four decimals) instead of the rounded place. */
  exact?: boolean;
  /**
   * An attempt without a tap of the user (fetching ahead for a saved place): within OVERPASS_COOLDOWN_MS after a 429 no
   * request goes out at all.
   */
  automatic?: boolean;
}

const r4 = (v: number) => Math.round(v * 10_000) / 10_000;
const centre = (value: number, exact?: boolean) => (exact ? r4(value) : roundCoordinate(value));

const aroundOf = (place: WeatherPlace, radiusM: number, exact: boolean) => `(around:${Math.round(radiusM)},${centre(place.lat, exact)},${centre(place.lon, exact)})`;

// 32 MiB instead of the default 512 MiB. The server reckons with timeout and maxsize beforehand and accepts a light
// query sooner.
const OVERPASS_MAXSIZE = 33_554_432;
const PATH_KINDS = ['path', 'track', 'footway'] as const;

/**
 * Only what the loops need. Every line starts with a fixed value (`=`), which the server looks up in its index; only
 * the surface of a path is a list. Of the grounds only `sports_ground`: single pitches are most of the answer in a city
 * and of little use for loops.
 */
export function overpassQuery(place: WeatherPlace, radiusM = DEFAULT_RADIUS_M, exact = false): string {
  const at = aroundOf(place, radiusM, exact);
  return [
    `[out:json][timeout:${OVERPASS_QUERY_TIMEOUT_S}][maxsize:${OVERPASS_MAXSIZE}];(`,
    `nwr["natural"="hill"]${at};`,
    `nwr["natural"="peak"]${at};`,
    `way["highway"]["incline"]${at};`,
    `way["highway"="steps"]${at};`,
    ...PATH_KINDS.map((k) => `way["highway"="${k}"]["surface"~"${UNPAVED}"]${at};`),
    `nwr["leisure"="track"]["sport"~"athletics|running"]${at};`,
    `nwr["leisure"="sports_ground"]${at};`,
    ');out center tags 300;',
  ].join('');
}

/** Water and woods or green, a query of its own, so that the hills do not wait for it. */
export function sceneryQuery(place: WeatherPlace, radiusM = DEFAULT_RADIUS_M, exact = false): string {
  const at = aroundOf(place, radiusM, exact);
  return [
    `[out:json][timeout:${OVERPASS_QUERY_TIMEOUT_S}][maxsize:${OVERPASS_MAXSIZE}];(`,
    `nwr["natural"="water"]${at};`,
    `way["waterway"~"^(river|canal)$"]${at};`,
    `nwr["landuse"="forest"]${at};`,
    `nwr["natural"="wood"]${at};`,
    `nwr["leisure"~"^(park|nature_reserve)$"]${at};`,
    ');out center tags 200;',
  ].join('');
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** As the crow flies (haversine). */
export function distanceMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

function kindOf(tags: Record<string, unknown>): TerrainKind | undefined {
  const t = (k: string) => (typeof tags[k] === 'string' ? (tags[k] as string) : '');
  if (t('natural') === 'hill' || t('natural') === 'peak') return 'hill';
  if (t('leisure') === 'track' && /athletics|running/.test(t('sport'))) return 'track';
  if (t('highway') === 'steps') return 'steps';
  if (t('highway') && t('incline')) return 'hill';
  if (t('leisure') === 'pitch' || t('leisure') === 'sports_ground') return 'sports_ground';
  if (t('natural') === 'water' || /^(river|canal)$/.test(t('waterway'))) return 'water';
  if (t('landuse') === 'forest' || t('natural') === 'wood' || t('leisure') === 'park' || t('leisure') === 'nature_reserve') return 'wood';
  if (t('highway') && new RegExp(UNPAVED).test(t('surface'))) return 'dirt_path';
  return undefined;
}

/**
 * Elements without a position or a known kind are dropped, and per kind the nearest stay. Throws on an answer without a
 * list.
 */
export function mapOverpass(raw: unknown, place: WeatherPlace, radiusM = DEFAULT_RADIUS_M, exact = false): TerrainFeature[] {
  const elements = (raw as { elements?: unknown } | null)?.elements;
  if (!Array.isArray(elements)) throw new Error('response');
  const lat0 = centre(place.lat, exact);
  const lon0 = centre(place.lon, exact);
  const out: TerrainFeature[] = [];
  for (const el of elements as Record<string, unknown>[]) {
    const tags = (el?.tags ?? {}) as Record<string, unknown>;
    const kind = kindOf(tags);
    const center = (el?.center ?? {}) as Record<string, unknown>;
    const lat = num(el?.lat) ?? num(center.lat);
    const lon = num(el?.lon) ?? num(center.lon);
    if (!kind || lat === undefined || lon === undefined) continue;
    const distanceM = distanceMeters(lat0, lon0, lat, lon);
    if (distanceM > radiusM * 1.1) continue;
    out.push({ kind, lat: r4(lat), lon: r4(lon), distanceM });
  }
  out.sort((a, b) => a.distanceM - b.distanceM);
  const count: Partial<Record<TerrainKind, number>> = {};
  return out.filter((f) => {
    count[f.kind] = (count[f.kind] ?? 0) + 1;
    return count[f.kind]! <= (f.kind === 'hill' ? MAX_HILLS_WITH_HEIGHT : MAX_PER_KIND);
  });
}

export function elevationUrl(points: { lat: number; lon: number }[]): string {
  const lat = points.map((p) => p.lat).join(',');
  const lon = points.map((p) => p.lon).join(',');
  return `${ELEVATION_URL}?latitude=${lat}&longitude=${lon}`;
}

/** In metres, in the order of the points; undefined when the answer does not fit. */
export function mapElevation(raw: unknown, expected: number): number[] | undefined {
  const e = (raw as { elevation?: unknown } | null)?.elevation;
  if (!Array.isArray(e) || e.length !== expected || !e.every((v) => num(v) !== undefined)) return undefined;
  return e as number[];
}

// Without a navigator (tests) there is a network.
const noNetwork = () => typeof navigator !== 'undefined' && navigator.onLine === false;

type Answer = { ok: true; body: unknown } | { ok: false; kind: TerrainServerFailure['kind']; status?: number };

async function request(url: string, init: RequestInit, timeoutMs: number, doFetch: typeof fetch): Promise<Answer> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  // The time limit runs until the body is in: a slow connection does not hang forever.
  try {
    let response: Response;
    try {
      response = await doFetch(url, { ...init, signal: controller.signal });
    } catch {
      return { ok: false, kind: timedOut ? 'timeout' : noNetwork() ? 'offline' : 'network' };
    }
    if (!response.ok) return { ok: false, kind: 'refused', status: response.status };
    try {
      return { ok: true, body: await response.json() };
    } catch {
      return { ok: false, kind: timedOut ? 'timeout' : 'unreadable' };
    }
  } finally {
    clearTimeout(timer);
  }
}

// Overpass sometimes answers 200 with a `remark` when its own time or memory ran out, and then the list is incomplete.
// That is an error, not "nothing there".
const serverGaveUp = (body: unknown): boolean => {
  const remark = (body as { remark?: unknown } | null)?.remark;
  return typeof remark === 'string' && /runtime error|timed out|out of memory/i.test(remark);
};

export type OverpassAnswer<T> = { ok: true; value: T; server: TerrainServerFailure['server'] } | { ok: false; failure: TerrainFailure };

// After a 429 no request to that server for this long: its operators ask for 30 s and block an IP that ignores a 429.
// Trying again within that time asks only the spare server, and an automatic attempt asks nothing. In memory only,
// because after a restart the time is over anyway.
const OVERPASS_COOLDOWN_MS = 30_000;
const refusedAt: Partial<Record<TerrainServerFailure['server'], number>> = {};
const cooling = (server: TerrainServerFailure['server'], at: number) => {
  const t = refusedAt[server];
  return t !== undefined && at - t < OVERPASS_COOLDOWN_MS;
};
/** Fetching ahead then skips instead of keeping an error. */
export const overpassCooling = (): boolean => OVERPASS_SERVERS.some(({ server }) => cooling(server, Date.now()));
// A failure of only skipped servers is no real attempt, so it is not kept. A real 429 can take 0 ms too, so this
// remembers which attempts were skipped.
const skipped = new WeakSet<TerrainServerFailure>();
const skip = (server: TerrainServerFailure['server']): TerrainServerFailure => {
  const t: TerrainServerFailure = { server, kind: 'refused', status: 429, ms: 0 };
  skipped.add(t);
  return t;
};
export const onlyCooldown = (failure: TerrainFailure): boolean => failure.tries.length > 0 && failure.tries.every((t) => skipped.has(t));
/** For tests: forgets every 429. */
export function resetOverpassCooldown(): void {
  for (const k of Object.keys(refusedAt) as TerrainServerFailure['server'][]) delete refusedAt[k];
}

// A server that is cooling down is skipped, as an attempt of 0 ms with status 429. `read` converts the answer and
// throws on one without a list, which counts as unreadable. Never throws itself.
async function askOverpass<T>(query: string, read: (body: unknown) => T, doFetch: typeof fetch, now: () => Date, timeoutMs = OVERPASS_TIMEOUT_MS, automatic = false): Promise<OverpassAnswer<T>> {
  const tries: TerrainServerFailure[] = [];
  const start = Date.now();
  if (automatic && OVERPASS_SERVERS.some(({ server }) => cooling(server, start))) {
    return { ok: false, failure: { at: now().toISOString(), tries: OVERPASS_SERVERS.map(({ server }) => skip(server)) } };
  }
  for (const { server, url } of OVERPASS_SERVERS) {
    if (cooling(server, Date.now())) {
      tries.push(skip(server));
      continue;
    }
    const began = Date.now();
    const answer = await request(
      url,
      { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(query)}` },
      timeoutMs,
      doFetch,
    );
    const ms = Math.max(0, Date.now() - began);
    if (answer.ok) {
      if (serverGaveUp(answer.body)) {
        tries.push({ server, kind: 'timeout', ms });
        continue;
      }
      try {
        return { ok: true, value: read(answer.body), server };
      } catch {
        tries.push({ server, kind: 'unreadable', ms });
        continue;
      }
    }
    tries.push({ server, kind: answer.kind, ...(answer.status !== undefined ? { status: answer.status } : {}), ms });
    if (answer.status === 429) refusedAt[server] = Date.now();
    // Without a network the spare server makes no sense.
    if (answer.kind === 'offline') break;
  }
  return { ok: false, failure: { at: now().toISOString(), tries } };
}

// When the height request fails, the hills stay without a height.
async function addHeights(place: WeatherPlace, features: TerrainFeature[], doFetch: typeof fetch, exact = false): Promise<TerrainFeature[]> {
  const hills = features.filter((f) => f.kind === 'hill');
  if (hills.length === 0) return features;
  const points = [{ lat: centre(place.lat, exact), lon: centre(place.lon, exact) }, ...hills.map((h) => ({ lat: h.lat, lon: h.lon }))];
  const answer = await request(elevationUrl(points), { method: 'GET', headers: { Accept: 'application/json' } }, ELEVATION_TIMEOUT_MS, doFetch);
  const heights = answer.ok ? mapElevation(answer.body, points.length) : undefined;
  if (!heights) return features;
  const base = heights[0];
  return features.map((f) => {
    const i = hills.indexOf(f);
    return i < 0 ? f : { ...f, heightM: Math.round(heights[i + 1] - base) };
  });
}

/** Without water and woods. An empty list is a real answer: there is nothing nearby. */
export async function fetchNearbyTerrainResult(place: WeatherPlace, options: OverpassOptions = {}): Promise<OverpassAnswer<NearbyTerrain>> {
  const doFetch = options.fetchImpl ?? fetch;
  const radiusM = options.radiusM ?? DEFAULT_RADIUS_M;
  const exact = options.exact === true;
  const now = () => options.now ?? new Date();
  const rounded: WeatherPlace = { name: '', lat: centre(place.lat, exact), lon: centre(place.lon, exact) };
  const answer = await askOverpass(overpassQuery(rounded, radiusM, exact), (body) => mapOverpass(body, rounded, radiusM, exact), doFetch, now, OVERPASS_TIMEOUT_MS, options.automatic === true);
  if (!answer.ok) return answer;
  const features = await addHeights(rounded, answer.value, doFetch, exact);
  // The name of the place is not kept in the result, only the position.
  return { ok: true, server: answer.server, value: { source: 'osm', fetchedAt: now().toISOString(), place: rounded, radiusM, features } };
}

export async function fetchNearbyTerrain(place: WeatherPlace, options: OverpassOptions = {}): Promise<NearbyTerrain | undefined> {
  const answer = await fetchNearbyTerrainResult(place, options);
  return answer.ok ? answer.value : undefined;
}

export async function fetchScenery(place: WeatherPlace, options: OverpassOptions = {}): Promise<OverpassAnswer<TerrainFeature[]>> {
  const doFetch = options.fetchImpl ?? fetch;
  const radiusM = options.radiusM ?? DEFAULT_RADIUS_M;
  const exact = options.exact === true;
  const rounded: WeatherPlace = { name: '', lat: centre(place.lat, exact), lon: centre(place.lon, exact) };
  return askOverpass(
    sceneryQuery(rounded, radiusM, exact),
    (body) => mapOverpass(body, rounded, radiusM, exact).filter((f) => f.kind === 'water' || f.kind === 'wood'),
    doFetch,
    () => options.now ?? new Date(),
  );
}

// Adventurous places: named peaks, ridges, viewpoints, nature reserves and national parks within reach of the training,
// around the rounded start. The answer is bounded in time, size and number.
const ADVENTURE_QUERY_TIMEOUT_S = 20;
const ADVENTURE_TIMEOUT_MS = 23_000;
const ADVENTURE_MAX_ELEMENTS = 300;

export function adventureQuery(place: WeatherPlace, radiusM: number): string {
  const at = aroundOf(place, radiusM, false);
  return [
    `[out:json][timeout:${ADVENTURE_QUERY_TIMEOUT_S}][maxsize:16000000];(`,
    `node["natural"="peak"]["name"]${at};`,
    `way["natural"="ridge"]["name"]${at};`,
    `node["tourism"="viewpoint"]["name"]${at};`,
    `nwr["leisure"="nature_reserve"]["name"]${at};`,
    `nwr["boundary"="national_park"]["name"]${at};`,
    `);out center tags ${ADVENTURE_MAX_ELEMENTS};`,
  ].join('');
}

function adventureKindOf(tags: Record<string, unknown>): AdventureKind | undefined {
  const t = (k: string) => (typeof tags[k] === 'string' ? (tags[k] as string) : '');
  if (t('natural') === 'peak') return 'peak';
  if (t('natural') === 'ridge') return 'ridge';
  if (t('tourism') === 'viewpoint') return 'viewpoint';
  if (t('boundary') === 'national_park') return 'park';
  if (t('leisure') === 'nature_reserve') return 'reserve';
  return undefined;
}

/** Throws on an answer without a list. */
export function mapAdventure(raw: unknown, place: WeatherPlace, radiusM: number): AdventureCandidate[] {
  const elements = (raw as { elements?: unknown } | null)?.elements;
  if (!Array.isArray(elements)) throw new Error('response');
  const lat0 = centre(place.lat, false);
  const lon0 = centre(place.lon, false);
  const out: AdventureCandidate[] = [];
  for (const el of elements as Record<string, unknown>[]) {
    const tags = (el?.tags ?? {}) as Record<string, unknown>;
    const kind = adventureKindOf(tags);
    const name = typeof tags.name === 'string' ? tags.name.trim().slice(0, 80) : '';
    const center = (el?.center ?? {}) as Record<string, unknown>;
    const lat = num(el?.lat) ?? num(center.lat);
    const lon = num(el?.lon) ?? num(center.lon);
    if (!kind || !name || lat === undefined || lon === undefined) continue;
    const distanceM = distanceMeters(lat0, lon0, lat, lon);
    if (distanceM > radiusM * 1.1) continue;
    out.push({ kind, name, lat: r4(lat), lon: r4(lon), distanceM });
  }
  return out.sort((a, b) => a.distanceM - b.distanceM);
}

/** Only the rounded start goes out. Never throws. */
export async function fetchAdventurePlaces(place: WeatherPlace, radiusM: number, options: { fetchImpl?: typeof fetch; now?: Date } = {}): Promise<OverpassAnswer<AdventureCandidate[]>> {
  const doFetch = options.fetchImpl ?? fetch;
  const rounded: WeatherPlace = { name: '', lat: centre(place.lat, false), lon: centre(place.lon, false) };
  return askOverpass(adventureQuery(rounded, radiusM), (body) => mapAdventure(body, rounded, radiusM), doFetch, () => options.now ?? new Date(), ADVENTURE_TIMEOUT_MS);
}

// The roundabouts on a loop. Only the corners of the area go out, rounded outwards to about a hundred metres, never the
// loop itself. A run waits for this, so it has less time than the rest.
const RINGS_TIMEOUT_MS = 4_000;
const RINGS_MARGIN_DEG = 0.001;
// Larger than any run asks; the answer stays small.
const RINGS_WIDEST_DEG = 0.6;

export function roundaboutQuery(points: readonly { lat: number; lon: number }[]): string | undefined {
  const lat = points.map((p) => p.lat);
  const lon = points.map((p) => p.lon);
  const low = (v: number[]) => (Math.floor(r4(Math.min(...v) - RINGS_MARGIN_DEG) * 1000) / 1000).toFixed(3);
  const high = (v: number[]) => (Math.ceil(r4(Math.max(...v) + RINGS_MARGIN_DEG) * 1000 - 0.05) / 1000).toFixed(3);
  const area = [low(lat), low(lon), high(lat), high(lon)];
  if (Number(area[2]) - Number(area[0]) > RINGS_WIDEST_DEG || Number(area[3]) - Number(area[1]) > RINGS_WIDEST_DEG) return undefined;
  const at = `(${area.join(',')})`;
  return `[out:json][timeout:4][maxsize:${OVERPASS_MAXSIZE}];(way["junction"="roundabout"]${at};way["junction"="circular"]${at};);out geom 300;`;
}

/** A ring can be drawn in pieces that share their ends. Throws on an answer without a list. */
export function mapRoundabouts(raw: unknown): Roundabout[] {
  const elements = (raw as { elements?: unknown } | null)?.elements;
  if (!Array.isArray(elements)) throw new Error('response');
  const rings: { lat: number; lon: number }[][] = [];
  for (const el of elements as { geometry?: unknown }[]) {
    const line = (Array.isArray(el?.geometry) ? el.geometry : []).flatMap((p: { lat?: unknown; lon?: unknown } | null) => {
      const [lat, lon] = [num(p?.lat), num(p?.lon)];
      return lat === undefined || lon === undefined ? [] : [{ lat, lon }];
    });
    if (line.length < 2) continue;
    const joins = rings.filter((ring) => ring.some((a) => line.some((b) => a.lat === b.lat && a.lon === b.lon)));
    for (const ring of joins) rings.splice(rings.indexOf(ring), 1);
    rings.push([...joins.flat(), ...line]);
  }
  return rings.map((ring) => {
    const middle = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
    const at = { lat: middle(ring.map((p) => p.lat)), lon: middle(ring.map((p) => p.lon)) };
    return { ...at, radiusM: Math.max(...ring.map((p) => distanceMeters(at.lat, at.lon, p.lat, p.lon))) };
  });
}

/** Undefined when nobody answers in time; an empty list means there are none. Never throws. */
export async function fetchRoundabouts(points: readonly { lat: number; lon: number }[], options: { fetchImpl?: typeof fetch; automatic?: boolean } = {}): Promise<Roundabout[] | undefined> {
  const query = points.length > 1 ? roundaboutQuery(points) : undefined;
  if (!query) return undefined;
  const answer = await askOverpass(query, mapRoundabouts, options.fetchImpl ?? fetch, () => new Date(), RINGS_TIMEOUT_MS, options.automatic);
  return answer.ok ? answer.value : undefined;
}
