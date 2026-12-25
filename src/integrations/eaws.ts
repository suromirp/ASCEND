// The avalanche bulletin in the open format of the EAWS: the warning regions of one service as GeoJSON, and per day the
// highest danger level per region for all of Europe. Both without a key and observed to allow any origin (CORS). Only a
// date and a file name go out, never a place: which region belongs to a trip is worked out on the phone. Only this file
// knows the shape of those files.

const EAWS_REGIONS_URL = 'https://regions.avalanches.org/micro-regions';
const EAWS_RATINGS_URL = 'https://static.avalanche.report/eaws_bulletins';
export const EAWS_SITE = 'https://www.avalanches.org/';

const TIMEOUT_MS = 10_000;

export interface FetchOptions {
  fetchImpl?: typeof fetch;
}

/** The id looks like FR-74; the dates say when the region is valid. */
export interface AvalancheRegion {
  id: string;
  startDate?: string;
  endDate?: string;
  /** Polygons, each a list of rings, each ring points as [lon, lat]; the first ring is the outer edge. */
  polygons: number[][][][];
}

async function getJson(url: string, options: FetchOptions): Promise<unknown> {
  const doFetch = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await doFetch(url, { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) throw new Error(`EAWS ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export const regionsUrl = (file: string) => `${EAWS_REGIONS_URL}/${encodeURIComponent(file)}_micro-regions.geojson.json`;
export const ratingsUrl = (date: string) => `${EAWS_RATINGS_URL}/${date}/${date}.ratings.json`;

const isPoint = (p: unknown): p is number[] => Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number';
const isRing = (r: unknown): r is number[][] => Array.isArray(r) && r.length >= 4 && r.every(isPoint);
const isPolygon = (p: unknown): p is number[][][] => Array.isArray(p) && p.length > 0 && p.every(isRing);
const dateOf = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);

export function mapRegions(raw: unknown): AvalancheRegion[] {
  const features = (raw as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) return [];
  const out: AvalancheRegion[] = [];
  for (const f of features as { properties?: Record<string, unknown>; geometry?: { type?: unknown; coordinates?: unknown } }[]) {
    const id = f?.properties?.id;
    const g = f?.geometry;
    if (typeof id !== 'string' || !g || !Array.isArray(g.coordinates)) continue;
    const polygons = g.type === 'MultiPolygon' ? (g.coordinates as unknown[]).filter(isPolygon) : g.type === 'Polygon' && isPolygon(g.coordinates) ? [g.coordinates] : [];
    if (polygons.length === 0) continue;
    const start = dateOf(f.properties?.start_date);
    const end = dateOf(f.properties?.end_date);
    out.push({ id, polygons, ...(start ? { startDate: start } : {}), ...(end ? { endDate: end } : {}) });
  }
  return out;
}

/**
 * The highest level per region, 1 to 5; 0 or anything else means no bulletin and is dropped. Only the plain keys, not
 * those for a part of the day or a height (such as FR-74:pm).
 */
export function mapRatings(raw: unknown): Record<string, number> {
  const r = (raw as { maxDangerRatings?: unknown } | null)?.maxDangerRatings;
  if (!r || typeof r !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(r as Record<string, unknown>)) {
    if (key.includes(':')) continue;
    if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5) out[key] = value;
  }
  return out;
}

export async function fetchRegions(file: string, options: FetchOptions = {}): Promise<AvalancheRegion[]> {
  return mapRegions(await getJson(regionsUrl(file), options));
}

export async function fetchRatings(date: string, options: FetchOptions = {}): Promise<Record<string, number>> {
  return mapRatings(await getJson(ratingsUrl(date), options));
}
