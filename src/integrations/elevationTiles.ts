// Height along a line from the elevation tiles of Mapterhorn (Terrarium in lossless WebP, 512 px), checked in the
// Netherlands against AHN at PDOK. Both without a key and observed to allow any origin (CORS). What goes out: which
// tiles (a square of about 3 km), and in the Netherlands two points of the loop; no name, no account. Never throws: the
// outcome is a line with height or a reason, and then the line keeps the height of the route planner.

import type { HeightAnswer, HeightFn, RouteFn, RoutePoint } from '../models/route';
import { densify, elevateLine, inNetherlands, MAX_TILES_PER_LINE, parentKey, pdokVerdict, decodeTerrarium, tileKeyText, tilesFor, topAndFoot, TILE_FALLBACK_ZOOM, type HeightGrid, type TileKey } from '../engine/route/tileHeights';
import { isOffline, parseJson } from './routing';
import { reliefInGrid, reliefTileOf } from '../engine/route/adventurePlaces';

const MAPTERHORN_TILES = 'https://tiles.mapterhorn.com';
export const MAPTERHORN_ATTRIBUTION = 'https://mapterhorn.com/attribution';
const PDOK_AHN_WMS = 'https://service.pdok.nl/rws/ahn/wms/v1_0';
// For the explanation and the search line in the settings.
export const HEIGHT_HOSTS = ['tiles.mapterhorn.com', 'service.pdok.nl'] as const;

/**
 * For one line: all tiles and the check together. After that the line keeps the height of the route planner, so the
 * search never waits for the tiles.
 */
export const HEIGHT_LIMIT_MS = 6_000;
// Without an answer the line counts as not checked.
const PDOK_LIMIT_MS = 3_000;
const PARALLEL = 4;
// Each is about 1 MB. A second loop in the same area then asks for nothing again.
const TILE_MEMORY = 12;

/** Unpacks a tile to RGBA pixels. In the browser through createImageBitmap and a canvas; made up in tests. */
export type TileDecoder = (bytes: Blob) => Promise<{ rgba: ArrayLike<number>; width: number; height: number } | undefined>;

async function decodeInBrowser(bytes: Blob): Promise<{ rgba: ArrayLike<number>; width: number; height: number } | undefined> {
  try {
    // No colour management and no premultiplied alpha: the pixels are numbers, not colours.
    const bmp = await createImageBitmap(bytes, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const canvas: OffscreenCanvas | HTMLCanvasElement = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bmp.width, bmp.height) : Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
    if (!ctx) return undefined;
    ctx.drawImage(bmp, 0, 0);
    const data = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
    const out = { rgba: data, width: bmp.width, height: bmp.height };
    bmp.close();
    return out;
  } catch {
    return undefined;
  }
}

const mapterhornUrl = (k: TileKey): string => `${MAPTERHORN_TILES}/${k.z}/${k.x}/${k.y}.webp`;

/**
 * One point at PDOK: the ground level of AHN at 0.5 m, in the middle of a small box. Four decimals is about 10 m,
 * enough for a check.
 */
export function pdokUrl(p: RoutePoint): string {
  const lat = Math.round(p.lat * 10_000) / 10_000;
  const lon = Math.round(p.lon * 10_000) / 10_000;
  const d = 0.0001;
  const bbox = [lat - d, lon - d, lat + d, lon + d].map((v) => v.toFixed(5)).join(',');
  return `${PDOK_AHN_WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=dtm_05m&QUERY_LAYERS=dtm_05m&STYLES=&CRS=EPSG:4326&BBOX=${bbox}&WIDTH=3&HEIGHT=3&I=1&J=1&INFO_FORMAT=application/json`;
}

/**
 * `features[0].properties.value_list` as text ("266.3609009"). Outside the Netherlands, under water or under a building
 * there is no number.
 */
export function mapPdok(raw: unknown): number | undefined {
  const features = (raw as { features?: unknown })?.features;
  if (!Array.isArray(features) || features.length === 0) return undefined;
  const value = (features[0] as { properties?: { value_list?: unknown } })?.properties?.value_list;
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number.parseFloat(value) : NaN;
  return Number.isFinite(n) && n > -100 && n < 400 ? n : undefined;
}

type Tile = HeightGrid | 'missing' | 'failed';

export interface TileHeightOptions {
  fetchImpl?: typeof fetch;
  decode?: TileDecoder;
  timeoutMs?: number;
  pdokTimeoutMs?: number;
  // False skips the check at PDOK; it is on by default.
  pdok?: boolean;
}

/** Each source has its own memory for tiles, so make it once per app. */
export function mapterhornHeights(options: TileHeightOptions = {}): HeightFn {
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const decode = options.decode ?? decodeInBrowser;
  const limitMs = options.timeoutMs ?? HEIGHT_LIMIT_MS;
  const pdokMs = options.pdokTimeoutMs ?? PDOK_LIMIT_MS;
  const memory = new Map<string, Tile>();
  const remember = (key: string, tile: Tile) => {
    memory.delete(key);
    memory.set(key, tile);
    while (memory.size > TILE_MEMORY) memory.delete(memory.keys().next().value as string);
  };

  const getTile = async (k: TileKey, signal: AbortSignal): Promise<Tile> => {
    const key = tileKeyText(k);
    const known = memory.get(key);
    if (known && known !== 'failed') {
      remember(key, known);
      return known;
    }
    try {
      const res = await doFetch(mapterhornUrl(k), { signal });
      if (res.status === 404) {
        remember(key, 'missing');
        return 'missing';
      }
      if (!res.ok) return 'failed';
      const pixels = await decode(await res.blob());
      const grid = pixels ? decodeTerrarium(pixels.rgba, pixels.width, pixels.height) : undefined;
      // A tile that cannot be trusted is not remembered, so that the next line tries again.
      if (!grid) return 'failed';
      remember(key, grid);
      return grid;
    } catch {
      return 'failed';
    }
  };

  const pdokPoint = async (p: RoutePoint, signal: AbortSignal): Promise<number | undefined> => {
    try {
      const res = await doFetch(pdokUrl(p), { signal });
      if (!res.ok) return undefined;
      return mapPdok(parseJson(await res.text()));
    } catch {
      return undefined;
    }
  };

  return async (points: RoutePoint[]): Promise<HeightAnswer> => {
    if (isOffline()) return { ok: false, reason: 'offline' };
    const keys = tilesFor(densify(points));
    if (keys.length === 0) return { ok: false, reason: 'missing' };
    if (keys.length > MAX_TILES_PER_LINE) return { ok: false, reason: 'missing' };
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, limitMs);
    try {
      const grids = new Map<string, HeightGrid>();
      let failed = false;
      const want = [...keys];
      const work = async () => {
        while (want.length > 0 && !failed) {
          const k = want.shift() as TileKey;
          const tile = await getTile(k, controller.signal);
          if (tile === 'missing') {
            // Not at zoom 13: the parent at zoom 12, because outside Lidar areas there are fewer zoom levels.
            const up = parentKey(k, TILE_FALLBACK_ZOOM);
            const parent = grids.get(tileKeyText(up)) ?? (await getTile(up, controller.signal));
            if (parent !== 'missing' && parent !== 'failed') grids.set(tileKeyText(up), parent);
            else failed = true;
            continue;
          }
          if (tile === 'failed') {
            failed = true;
            continue;
          }
          grids.set(tileKeyText(k), tile);
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, keys.length) }, work));
      if (timedOut) return { ok: false, reason: 'timeout' };
      if (failed) return { ok: false, reason: isOffline() ? 'offline' : 'untrusted' };
      const made = elevateLine(points, (k) => grids.get(tileKeyText(k)));
      if (!made) return { ok: false, reason: 'missing' };
      const height = { source: 'mapterhorn' as const, kind: made.kind };
      if (options.pdok === false) return { ok: true, points: made.points, height };
      // In the Netherlands: the top and the foot of the line beside AHN at PDOK. When the tile differs there, it was
      // unpacked wrong and does not count; without an answer it does count, as not checked.
      const check = topAndFoot(made.raw).filter(inNetherlands);
      if (check.length === 0) return { ok: true, points: made.points, height };
      const pdokController = new AbortController();
      const pdokTimer = setTimeout(() => pdokController.abort(), pdokMs);
      const onAbort = () => pdokController.abort();
      controller.signal.addEventListener('abort', onAbort);
      try {
        const answers = await Promise.all(check.map((p) => pdokPoint(p, pdokController.signal)));
        const verdict = pdokVerdict(check, answers);
        if (verdict === 'disagree') return { ok: false, reason: 'untrusted' };
        return { ok: true, points: made.points, height: verdict === 'agree' ? { ...height, checked: 'pdok' } : height };
      } finally {
        clearTimeout(pdokTimer);
        controller.signal.removeEventListener('abort', onAbort);
      }
    } catch {
      return { ok: false, reason: timedOut ? 'timeout' : 'error' };
    } finally {
      clearTimeout(timer);
    }
  };
}

/**
 * The route planner with the height from the tiles. When that fails, the line stays exactly as the route planner gave
 * it. `budgetMs` is the time left for the height of this line, because the search has a limit of its own.
 */
export function withTileHeights(route: RouteFn, heights: HeightFn, budgetMs: () => number = () => HEIGHT_LIMIT_MS): RouteFn {
  return async (waypoints, options) => {
    const answer = await route(waypoints, options);
    if (!answer.ok) return answer;
    const left = Math.min(HEIGHT_LIMIT_MS, budgetMs());
    if (!(left > 0)) return answer;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<HeightAnswer>((resolve) => {
      timer = setTimeout(() => resolve({ ok: false, reason: 'timeout' }), left);
    });
    const lifted = await Promise.race([heights(answer.line.points).catch((): HeightAnswer => ({ ok: false, reason: 'error' })), late]);
    clearTimeout(timer);
    if (!lifted.ok) return answer;
    return { ok: true, line: { ...answer.line, points: lifted.points, height: lifted.height } };
  };
}

// One source for the whole app, so that the memory for tiles is shared.
let shared: HeightFn | undefined;
export const sharedTileHeights = (): HeightFn => (shared ??= mapterhornHeights());

// For the calibration after a run (engine/route/heightCalibration.ts): the same tiles without the check at PDOK,
// because that would send two precise points of the user's real track.
let sharedTrack: HeightFn | undefined;
export const sharedTrackHeights = (): HeightFn => (sharedTrack ??= mapterhornHeights({ pdok: false }));

// The height difference around each candidate place, from one tile. Only which tiles go out, about 3 km square per
// place: no route, no track, nothing to PDOK. Places in the same tile share it. Never throws: a place without a tile
// gets no number.
const RELIEF_LIMIT_MS = 10_000;

export async function reliefOfPlaces<T extends { lat: number; lon: number }>(
  places: readonly T[],
  keyOf: (p: T) => string,
  options: { fetchImpl?: typeof fetch; decode?: TileDecoder; timeoutMs?: number } = {},
): Promise<Map<string, number | undefined>> {
  const out = new Map<string, number | undefined>();
  if (places.length === 0 || isOffline()) return out;
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const decode = options.decode ?? decodeInBrowser;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? RELIEF_LIMIT_MS);
  const grids = new Map<string, Promise<{ key: TileKey; grid: HeightGrid } | undefined>>();
  const one = async (k: TileKey): Promise<{ key: TileKey; grid: HeightGrid } | 'missing' | undefined> => {
    try {
      const res = await doFetch(mapterhornUrl(k), { signal: controller.signal });
      if (res.status === 404) return 'missing';
      if (!res.ok) return undefined;
      const pixels = await decode(await res.blob());
      const grid = pixels ? decodeTerrarium(pixels.rgba, pixels.width, pixels.height) : undefined;
      return grid ? { key: k, grid } : undefined;
    } catch {
      return undefined;
    }
  };
  const gridFor = (k: TileKey) => {
    const text = tileKeyText(k);
    let p = grids.get(text);
    if (!p) {
      p = one(k).then(async (got) => {
        if (got !== 'missing') return got;
        // Not at zoom 13: the parent at zoom 12.
        const up = await one(parentKey(k, TILE_FALLBACK_ZOOM));
        return up === 'missing' ? undefined : up;
      });
      grids.set(text, p);
    }
    return p;
  };
  try {
    const queue = [...places];
    const work = async () => {
      while (queue.length > 0 && !controller.signal.aborted) {
        const place = queue.shift() as T;
        const got = await gridFor(reliefTileOf(place));
        out.set(keyOf(place), got ? reliefInGrid(got.grid, got.key, place) : undefined);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, places.length) }, work));
  } finally {
    clearTimeout(timer);
  }
  return out;
}
