// Exact heights in the Netherlands for the line of a route: AHN, the height survey of the Dutch government, through the
// free coverage service of PDOK (no key, any origin). What goes out is a box of whole hundreds of metres around the
// route, no line and no start. Never throws. Abroad, or when PDOK is silent, the tiles are asked (elevationTiles.ts).

import type { HeightAnswer, HeightFn, RoutePoint } from '../models/route';
import { ahnBox, coversLine, gridOf, groundLine, readTiff, type AhnBox, type AhnGrid } from '../engine/route/ahn';
import { mapterhornHeights } from './elevationTiles';
import { isOffline } from './routing';

const PDOK_AHN_WCS = 'https://service.pdok.nl/rws/ahn/wcs/v1_0';
// Then the tiles still have their turn within the limit of a line (HEIGHT_LIMIT_MS).
const AHN_LIMIT_MS = 3_500;
// A service that gave nothing in time is left alone for a while, or every line of a search waits for it again.
const SILENT_MS = 60_000;
// One is at most about two megabytes in memory: the loops of this search and the place looked at before.
const KEPT = 3;

const ahnUrl = (b: AhnBox): string =>
  `${PDOK_AHN_WCS}?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=dtm_05m&FORMAT=image/tiff&SUBSET=x(${b.west},${b.east})&SUBSET=y(${b.south},${b.north})&SCALESIZE=x(${(b.east - b.west) / b.cell}),y(${(b.north - b.south) / b.cell})`;

async function unpack(strip: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([strip as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function ahnHeights(options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}): HeightFn {
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  let kept: AhnGrid[] = [];
  let silentUntil = 0;

  const ask = async (box: AhnBox, signal: AbortSignal): Promise<AhnGrid | undefined> => {
    const res = await doFetch(ahnUrl(box), { signal });
    const tiff = res.ok ? readTiff(await res.arrayBuffer()) : undefined;
    if (!tiff) return undefined;
    return gridOf(box, tiff, tiff.packed ? await Promise.all(tiff.strips.map(unpack)) : tiff.strips);
  };

  return async (points: RoutePoint[]): Promise<HeightAnswer> => {
    const box = ahnBox(points);
    if (!box) return { ok: false, reason: 'missing' };
    const controller = new AbortController();
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      controller.abort();
    }, options.timeoutMs ?? AHN_LIMIT_MS);
    try {
      let grid = kept.find((g) => g.box.cell <= box.cell && coversLine(g.box, points));
      if (!grid) {
        if (Date.now() < silentUntil) return { ok: false, reason: 'timeout' };
        if (isOffline()) return { ok: false, reason: 'offline' };
        grid = await ask(box, controller.signal);
        if (!grid) return { ok: false, reason: 'untrusted' };
      }
      const used = grid;
      kept = [used, ...kept.filter((g) => g !== used)].slice(0, KEPT);
      const line = groundLine(points, used);
      return line ? { ok: true, points: line, height: { source: 'ahn', kind: 'lidar' } } : { ok: false, reason: 'missing' };
    } catch {
      if (late) silentUntil = Date.now() + SILENT_MS;
      return { ok: false, reason: late ? 'timeout' : 'error' };
    } finally {
      clearTimeout(timer);
    }
  };
}

/** The first source that knows the whole line. */
export const firstHeights = (...sources: HeightFn[]): HeightFn => async (points) => {
  let answer: HeightAnswer = { ok: false, reason: 'missing' };
  for (const source of sources) {
    answer = await source(points);
    if (answer.ok) break;
  }
  return answer;
};

// One for the whole app, so that the pictures and the tiles are kept between searches.
let shared: HeightFn | undefined;
// The tiles without their own check at PDOK: that would send two points of the route to a service that just gave nothing,
// and its wait on top of this one is more than the limit of a line.
export const heightsInTurn = (options: { fetchImpl?: typeof fetch } = {}): HeightFn => firstHeights(ahnHeights(options), mapterhornHeights({ ...options, pdok: false }));
export const routeHeights = (): HeightFn => (shared ??= heightsInTurn());
