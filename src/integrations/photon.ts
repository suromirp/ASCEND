// Photon of Komoot, the second search service for a place. It searches OpenStreetMap and also knows a peak, a hill or a
// nature reserve, while the search of Open-Meteo knows almost only towns. Only the search word goes out. It has no time
// limit of its own: the request stops with the signal of the session (placeSearchSession.ts).

import { roundExact } from '../engine/route/routeStart';
import { PLACE_SEARCH_MAX, type FoundPlace, type PlaceKind } from '../engine/route/placeSearch';

const PHOTON_URL = 'https://photon.komoot.io/api/';

/** No `lang`: Photon has no Dutch and refuses a language it does not know. Names come as they are called locally. */
export function photonUrl(term: string, limit: number = PLACE_SEARCH_MAX): string {
  return `${PHOTON_URL}?${new URLSearchParams({ q: term.trim(), limit: String(limit) }).toString()}`;
}

const PEAKS = new Set(['peak', 'hill', 'volcano', 'ridge', 'saddle']);
const NATURE_KEYS: Record<string, ReadonlySet<string>> = {
  leisure: new Set(['nature_reserve', 'park']),
  boundary: new Set(['national_park', 'protected_area']),
  landuse: new Set(['forest']),
};

/** From the OpenStreetMap tag; undefined is something that does not belong here (a shop, a street, a house). */
export function photonKind(key: unknown, value: unknown): PlaceKind | undefined {
  if (typeof key !== 'string' || typeof value !== 'string') return undefined;
  if (key === 'natural') return PEAKS.has(value) ? 'peak' : 'nature';
  if (NATURE_KEYS[key]?.has(value)) return 'nature';
  if (key === 'place' && value !== 'house') return 'place';
  return undefined;
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const coord = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Only a peak, nature or town with a name and a position on earth. An odd answer throws, an odd row is dropped. */
export function mapPhoton(raw: unknown): FoundPlace[] {
  const features = (raw as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) throw new Error('photon: onleesbaar antwoord');
  const out: FoundPlace[] = [];
  for (const f of features as { geometry?: { coordinates?: unknown }; properties?: Record<string, unknown> }[]) {
    const p = f?.properties;
    const c = f?.geometry?.coordinates;
    const name = text(p?.name);
    const kind = photonKind(p?.osm_key, p?.osm_value);
    const lon = Array.isArray(c) ? coord(c[0]) : undefined;
    const lat = Array.isArray(c) ? coord(c[1]) : undefined;
    if (!name || !kind || lat === undefined || lon === undefined) continue;
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) continue;
    const region = [text(p?.state), text(p?.county), text(p?.city)].find((x) => x && x !== name);
    out.push({ name, ...roundExact({ lat, lon }), kind, region, country: text(p?.country) });
  }
  return out;
}

export async function searchPhoton(term: string, options: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {}): Promise<FoundPlace[]> {
  const response = await (options.fetchImpl ?? fetch)(photonUrl(term), { method: 'GET', headers: { Accept: 'application/json' }, signal: options.signal });
  if (!response.ok) throw new Error(`photon: ${response.status}`);
  return mapPhoton(await response.json());
}
