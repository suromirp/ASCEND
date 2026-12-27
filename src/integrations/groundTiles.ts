// Paved or unpaved along a track, from the vector tiles of OpenFreeMap (OpenStreetMap in the OpenMapTiles shape), free
// and without a key; the guided run draws its map from the same tiles. What goes out: which tiles of about 1.5 km are
// asked, never the ones with the start or finish, and no track, name or account. Never throws.

import { groundShares, groundTilesFor, MAX_GROUND_TILES, type GroundWay } from '../engine/running/runGround';
import { tileKeyText, type TileKey } from '../engine/route/tileHeights';
import type { RoutePoint } from '../models/route';
import { isOffline } from './routing';

const TILE_JSON = 'https://tiles.openfreemap.org/planet';
const TILE_HOST = 'https://tiles.openfreemap.org/';
const GROUND_LIMIT_MS = 12_000;
const PARALLEL = 4;
// Runs often go through the same area; read ways are small.
const TILE_MEMORY = 60;

// Ways nobody runs on.
const NOT_ON_FOOT = new Set(['rail', 'transit', 'ferry', 'aerialway', 'motorway', 'trunk', 'busway', 'raceway']);
const UNPAVED_PATHS = new Set(['path', 'bridleway']);

/** The tag wins; without it the kind of way decides. Undefined: not a way for running. */
export function pavedOf(tags: Record<string, unknown>): boolean | undefined {
  const kind = typeof tags.class === 'string' ? tags.class.replace(/_construction$/, '') : undefined;
  if (kind === undefined || NOT_ON_FOOT.has(kind)) return undefined;
  if (tags.surface === 'paved') return true;
  if (tags.surface === 'unpaved') return false;
  if (kind === 'track') return false;
  return !(kind === 'path' && (tags.subclass === undefined || UNPAVED_PATHS.has(String(tags.subclass))));
}

/** The ways of one tile. Throws on a tile that cannot be read. */
export async function waysOfTile(bytes: Uint8Array, key: TileKey): Promise<GroundWay[]> {
  const [{ VectorTile }, { PbfReader }] = await Promise.all([import('@mapbox/vector-tile'), import('pbf')]);
  const layer = new VectorTile(new PbfReader(bytes)).layers.transportation;
  const out: GroundWay[] = [];
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const feature = layer.feature(i);
    const paved = feature.type === 2 ? pavedOf(feature.properties) : undefined;
    if (paved === undefined) continue;
    for (const line of feature.loadGeometry()) out.push({ paved, line: line.map((p) => ({ x: key.x + p.x / layer.extent, y: key.y + p.y / layer.extent })) });
  }
  return out;
}

export type GroundAlong =
  | { ok: true; paved: number; unpaved: number }
  /** 'tooLong': never asked again for this track; 'failed': another time. */
  | { ok: false; reason: 'tooLong' | 'failed' };
export type GroundFn = (points: readonly RoutePoint[]) => Promise<GroundAlong>;

export interface GroundOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  read?: typeof waysOfTile;
}

/** Each source has its own memory for tiles, so make it once per app. */
export function mapGround(options: GroundOptions = {}): GroundFn {
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const read = options.read ?? waysOfTile;
  const memory = new Map<string, readonly GroundWay[]>();
  let template: string | undefined;

  // The address holds the date of the map and changes every week, so it is asked, not written down.
  const templateOf = async (signal: AbortSignal): Promise<string> => {
    if (template) return template;
    const res = await doFetch(TILE_JSON, { signal });
    if (!res.ok) throw new Error('tilejson');
    const url = ((await res.json()) as { tiles?: unknown[] })?.tiles?.[0];
    if (typeof url !== 'string' || !url.startsWith(TILE_HOST) || !['{z}', '{x}', '{y}'].every((k) => url.includes(k))) throw new Error('tilejson');
    template = url;
    return url;
  };

  const waysFor = async (k: TileKey, signal: AbortSignal): Promise<readonly GroundWay[]> => {
    const key = tileKeyText(k);
    const known = memory.get(key);
    if (known) return known;
    const url = (await templateOf(signal)).replace('{z}', String(k.z)).replace('{x}', String(k.x)).replace('{y}', String(k.y));
    const res = await doFetch(url, { signal });
    // An empty tile, such as open water.
    const empty = res.status === 404 || res.status === 204;
    if (!empty && !res.ok) throw new Error('tile');
    const ways = empty ? [] : await read(new Uint8Array(await res.arrayBuffer()), k);
    memory.set(key, ways);
    while (memory.size > TILE_MEMORY) memory.delete(memory.keys().next().value as string);
    return ways;
  };

  return async (points) => {
    const keys = groundTilesFor(points);
    if (keys.length > MAX_GROUND_TILES) return { ok: false, reason: 'tooLong' };
    // A run that stays around its start: nothing is asked, and nothing is known.
    if (keys.length === 0) return { ok: true, paved: 0, unpaved: 0 };
    if (isOffline()) return { ok: false, reason: 'failed' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? GROUND_LIMIT_MS);
    try {
      await templateOf(controller.signal);
      const found = new Map<string, readonly GroundWay[]>();
      const want = [...keys];
      const work = async () => {
        for (let k = want.shift(); k; k = want.shift()) found.set(tileKeyText(k), await waysFor(k, controller.signal));
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, keys.length) }, work));
      return { ok: true, ...groundShares(points, (key) => found.get(key)) };
    } catch {
      controller.abort();
      return { ok: false, reason: 'failed' };
    } finally {
      clearTimeout(timer);
    }
  };
}

let shared: GroundFn | undefined;
/** One source for the whole app, so that the memory for tiles is shared. */
export const sharedMapGround = (): GroundFn => (shared ??= mapGround());

