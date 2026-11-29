// ASCEND: hoogte langs een lus uit de hoogtetegels van Mapterhorn, in Nederland nagemeten bij PDOK (AHN). Stap 2 van
// Hoogtemeters met precisie; besluit docs/beslissingen/2026-11-29-hoogte-uit-tegels.md.
//
//   GET https://tiles.mapterhorn.com/{z}/{x}/{y}.webp   Terrarium in WebP zonder verlies, 512 px, geen sleutel,
//                                                       access-control-allow-origin: * (gemeten 14 en 29 november)
//   GET https://service.pdok.nl/rws/ahn/wms/v1_0?...REQUEST=GetFeatureInfo&LAYERS=dtm_05m...
//                                                       één hoogte als JSON, CC0, geen sleutel, CORS open (29 november)
//
// De lijn komt van de routeplanner; alleen de hoogte komt hier vandaan. Wat de deur uit gaat: welke tegels (een vak
// van ongeveer 3 km) en in Nederland twee punten van de lus. Geen naam, geen account. Gooit nooit: elke uitkomst is
// een lijn met hoogte of een reden, en bij een reden houdt de lijn de hoogte van de routeplanner (withTileHeights).

import type { HeightAnswer, HeightFn, RouteFn, RoutePoint } from '../models/route';
import { densify, elevateLine, inNetherlands, MAX_TILES_PER_LINE, parentKey, pdokVerdict, decodeTerrarium, tileKeyText, tilesFor, topAndFoot, TILE_FALLBACK_ZOOM, type HeightGrid, type TileKey } from '../engine/tileHeights';
import { isOffline, parseJson } from './routing';
import { reliefInGrid, reliefTileOf } from '../engine/adventurePlaces';

export const MAPTERHORN_TILES = 'https://tiles.mapterhorn.com';
export const MAPTERHORN_ATTRIBUTION = 'https://mapterhorn.com/attribution';
export const PDOK_AHN_WMS = 'https://service.pdok.nl/rws/ahn/wms/v1_0';
// De hosts, voor de uitleg en de zoekregel.
export const HEIGHT_HOSTS = ['tiles.mapterhorn.com', 'service.pdok.nl'] as const;

// Zoveel tijd krijgt de hoogte van één lijn, alle tegels en de controle samen. Daarna houdt de lijn de hoogte van de
// routeplanner: de zoektocht wacht nooit op de tegels.
export const HEIGHT_LIMIT_MS = 6_000;
// De controle bij PDOK krijgt hoogstens zoveel; zonder antwoord telt de lijn als niet gecontroleerd.
export const PDOK_LIMIT_MS = 3_000;
// Zoveel tegels tegelijk.
const PARALLEL = 4;
// Zoveel uitgepakte tegels blijven in het geheugen (elk ongeveer 1 MB): een tweede lus in hetzelfde gebied vraagt
// niets opnieuw.
export const TILE_MEMORY = 12;

// Een tegel uitpakken tot RGBA-pixels. In de browser via createImageBitmap en een canvas; in tests nagemaakt.
export type TileDecoder = (bytes: Blob) => Promise<{ rgba: ArrayLike<number>; width: number; height: number } | undefined>;

export async function decodeInBrowser(bytes: Blob): Promise<{ rgba: ArrayLike<number>; width: number; height: number } | undefined> {
  try {
    // Geen kleurbeheer en geen voorvermenigvuldiging: de pixels zijn getallen, geen kleuren.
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

export const mapterhornUrl = (k: TileKey): string => `${MAPTERHORN_TILES}/${k.z}/${k.x}/${k.y}.webp`;

// Een punt bij PDOK: het maaiveld van AHN op 0,5 m, als één hoogte. Een klein vak om het punt, het punt in het
// midden. Vier decimalen: ongeveer 10 m, genoeg voor een controle.
export function pdokUrl(p: RoutePoint): string {
  const lat = Math.round(p.lat * 10_000) / 10_000;
  const lon = Math.round(p.lon * 10_000) / 10_000;
  const d = 0.0001;
  const bbox = [lat - d, lon - d, lat + d, lon + d].map((v) => v.toFixed(5)).join(',');
  return `${PDOK_AHN_WMS}?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=dtm_05m&QUERY_LAYERS=dtm_05m&STYLES=&CRS=EPSG:4326&BBOX=${bbox}&WIDTH=3&HEIGHT=3&I=1&J=1&INFO_FORMAT=application/json`;
}

// Het antwoord van PDOK: `features[0].properties.value_list` als tekst ("266.3609009"). Buiten Nederland, onder
// water of een gebouw: geen getal.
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
  // Zonder controle bij PDOK (bijvoorbeeld als de gebruiker dat niet wil); standaard aan.
  pdok?: boolean;
}

// De bron van hoogte achter de vorm HeightFn. Eén geheugen voor tegels per bron: maak hem één keer per app.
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
      // Een tegel die niet te vertrouwen is, wordt niet onthouden: de volgende lijn probeert het opnieuw.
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
            // Op zoom 13 niet: de ouder op zoom 12 (buiten Lidar zijn er minder zoomstappen).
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
      // In Nederland: de top en de voet van de lijn naast AHN bij PDOK. Wijkt de tegel daar af, dan is hij niet
      // goed uitgepakt en geldt hij niet; zonder antwoord blijft hij gelden, niet gecontroleerd.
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

// De routeplanner met de hoogte uit de tegels: een lijn die terugkomt krijgt de hoogte van `heights`; lukt dat niet
// (geen netwerk, te laat, een tegel die ontbreekt of niet klopt), dan blijft de lijn precies zoals de routeplanner
// hem gaf. Een mislukte lijn van de routeplanner gaat ongewijzigd door. `budgetMs`: zoveel tijd is er nog voor de
// hoogte van deze lijn (de zoektocht heeft een grens); is die op, dan wacht de lijn niet en houdt hij de hoogte van
// de routeplanner. De tegels zelf stoppen na hun eigen grens (HEIGHT_LIMIT_MS).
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

// Eén bron voor de hele app, zodat het geheugen voor tegels gedeeld is.
let shared: HeightFn | undefined;
export const sharedTileHeights = (): HeightFn => (shared ??= mapterhornHeights());

// Voor het ijkpaar na een loop (engine/heightCalibration.ts): dezelfde tegels, maar zonder controle bij PDOK, want
// die zou twee precieze punten van je echte spoor krijgen. Een eigen geheugen voor tegels.
let sharedTrack: HeightFn | undefined;
export const sharedTrackHeights = (): HeightFn => (sharedTrack ??= mapterhornHeights({ pdok: false }));

// ---------- Hoogte per plek (stap 4, I-216) ----------
// Het hoogteverschil in de buurt van elke kandidaat-plek uit één tegel van Mapterhorn (besluit
// docs/beslissingen/2026-11-29-hoogte-per-plek.md). Wat de deur uit gaat: alleen welke tegels, een vak van ongeveer
// 3 km per plek. Geen route, geen spoor, niets naar PDOK. Plekken in dezelfde tegel delen hem. Gooit nooit: een
// plek zonder tegel (fout, te laat, geen netwerk) krijgt geen getal.
export const RELIEF_LIMIT_MS = 10_000;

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
        // Op zoom 13 niet: de ouder op zoom 12.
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
