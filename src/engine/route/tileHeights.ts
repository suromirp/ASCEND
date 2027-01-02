// Height along a line from elevation tiles: which tiles, Terrarium decoding, sampling every 10
// m, smoothing over 30 m and the matching threshold. Pure; fetching and decoding images is in
// integrations/elevationTiles.ts.

import type { LineHeightKind, RoutePoint } from '../../models/route';
import { cumulative, metersBetween } from './routeGeometry';
import { smoothOverTime } from './elevation';

// Zoom 13: a 512 px tile is about 3 km wide at 50° north, 6 m per pixel. Finer adds nothing (the
// line is off the path by a few metres), coarser loses slopes.
export const TILE_ZOOM = 13;
// When a zoom 13 tile does not exist, zoom 12.
export const TILE_FALLBACK_ZOOM = 12;
// Most tiles one line may ask. A 10 km loop touches four to nine; more spans a whole region, so
// the route planner's height stays.
export const MAX_TILES_PER_LINE = 16;
// One height every this many metres.
const SAMPLE_STEP_M = 10;
// Averaged over this distance before counting, to remove jumps from the line being a few metres
// off the path.
const SMOOTH_M = 30;

export interface TileKey {
  z: number;
  x: number;
  y: number;
}

export const tileKeyText = (k: TileKey): string => `${k.z}/${k.x}/${k.y}`;

// Position in tiles (with fraction) at zoom z, Web Mercator.
export function tileCoord(lat: number, lon: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const r = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180;
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
}

// Terrarium: height = R*256 + G + B/256 - 32768 metres.
export const terrariumHeight = (r: number, g: number, b: number): number => r * 256 + g + b / 256 - 32768;

// Heights outside these limits do not exist on land.
const LOWEST_M = -450;
const HIGHEST_M = 9000;
// Neighbouring pixels this far apart at 6 m are noise. A browser that alters pixels
// (fingerprinting protection) shifts red and so height by 256 m: this catches it.
const NEIGHBOUR_JUMP_M = 100;
// This share of neighbours may jump (a real cliff); more and the tile is rejected.
const JUMP_SHARE = 0.001;

export interface HeightGrid {
  size: number;
  heights: Float32Array;
}

// RGBA pixels to heights. Undefined when untrustworthy: wrong size, transparency, impossible
// heights or too many jumps.
export function decodeTerrarium(rgba: ArrayLike<number>, width: number, height: number): HeightGrid | undefined {
  if (width !== height || width < 2 || rgba.length !== width * height * 4) return undefined;
  const heights = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    if (rgba[i * 4 + 3] !== 255) return undefined;
    const h = terrariumHeight(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
    if (!(h >= LOWEST_M && h <= HIGHEST_M)) return undefined;
    heights[i] = h;
  }
  let jumps = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < width; x++) if (Math.abs(heights[y * width + x] - heights[y * width + x - 1]) > NEIGHBOUR_JUMP_M) jumps++;
  }
  if (jumps > JUMP_SHARE * width * height) return undefined;
  return { size: width, heights };
}

// Bilinear height at (`fx`, `fy`) from 0 to 1 within the tile; a pixel centre is at half a
// pixel.
export function heightInGrid(grid: HeightGrid, fx: number, fy: number): number {
  const n = grid.size;
  const px = Math.max(0, Math.min(n - 1, fx * n - 0.5));
  const py = Math.max(0, Math.min(n - 1, fy * n - 0.5));
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(n - 1, x0 + 1);
  const y1 = Math.min(n - 1, y0 + 1);
  const tx = px - x0;
  const ty = py - y0;
  const h = (x: number, y: number) => grid.heights[y * n + x];
  return (h(x0, y0) * (1 - tx) + h(x1, y0) * tx) * (1 - ty) + (h(x0, y1) * (1 - tx) + h(x1, y1) * tx) * ty;
}

// The line with a point every `stepM` metres. Original points stay; inserted ones take surface
// and big road of the segment's end point.
export function densify(points: readonly RoutePoint[], stepM = SAMPLE_STEP_M): RoutePoint[] {
  if (points.length < 2) return points.map((p) => ({ ...p }));
  const out: RoutePoint[] = [{ ...points[0] }];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const span = metersBetween(a, b);
    const parts = Math.floor(span / stepM);
    for (let k = 1; k <= parts; k++) {
      const t = (k * stepM) / span;
      if (t >= 1 - 1e-9) break;
      const mid: RoutePoint = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
      if (b.bigRoad && a.bigRoad) mid.bigRoad = true;
      if (b.surface) mid.surface = b.surface;
      out.push(mid);
    }
    out.push({ ...b });
  }
  return out;
}

// The tiles the points touch at zoom z, without duplicates.
export function tilesFor(points: readonly RoutePoint[], z = TILE_ZOOM): TileKey[] {
  const seen = new Map<string, TileKey>();
  for (const p of points) {
    const c = tileCoord(p.lat, p.lon, z);
    const key = { z, x: Math.floor(c.x), y: Math.floor(c.y) };
    seen.set(tileKeyText(key), key);
  }
  return [...seen.values()];
}

// The parent tile at a lower zoom, for a missing zoom 13 tile.
export function parentKey(k: TileKey, z: number): TileKey {
  const shift = k.z - z;
  return { z, x: k.x >> shift, y: k.y >> shift };
}

// Height from the zoom 13 tile or its parent; undefined when neither is there.
export type GridLookup = (key: TileKey) => HeightGrid | undefined;

export function heightAt(lat: number, lon: number, lookup: GridLookup, z = TILE_ZOOM): number | undefined {
  const c = tileCoord(lat, lon, z);
  const key = { z, x: Math.floor(c.x), y: Math.floor(c.y) };
  const grid = lookup(key);
  if (grid) return heightInGrid(grid, c.x - key.x, c.y - key.y);
  const up = parentKey(key, TILE_FALLBACK_ZOOM);
  const parent = lookup(up);
  if (!parent) return undefined;
  const pc = tileCoord(lat, lon, up.z);
  return heightInGrid(parent, pc.x - up.x, pc.y - up.y);
}

// Running mean over `windowM` metres along the line, centred (like elevation.ts#smoothOverTime
// in metres).
export function smoothAlong(points: readonly RoutePoint[], windowM = SMOOTH_M): RoutePoint[] {
  const cum = cumulative([...points]);
  const smooth = smoothOverTime(points.map((p) => p.ele), cum, windowM);
  return points.map((p, i) => {
    const e = smooth[i];
    if (e === null || e === undefined) {
      const { ele: _gone, ...rest } = p;
      return rest;
    }
    return { ...p, ele: e };
  });
}

// Where Mapterhorn has a fine (Lidar) terrain model, as rough [west, south, east, north] boxes.
// Outside them the tile is Copernicus GLO-30, a 30 m surface model, and the 30 m threshold
// applies. Sources: https://download.mapterhorn.com/attribution.json.
const LIDAR_BOXES: readonly (readonly [number, number, number, number])[] = [
  // Netherlands, Belgium, Luxembourg, Germany
  [2.54, 49.44, 15.04, 55.06],
  // France
  [-4.8, 42.33, 8.23, 51.09],
  // Switzerland and Austria
  [5.96, 45.82, 17.16, 49.02],
  // Spain and Portugal
  [-9.5, 36.0, 3.33, 43.8],
  // Great Britain
  [-6.4, 49.9, 1.77, 58.7],
];

const inBox = (p: RoutePoint, [w, s, e, n]: readonly [number, number, number, number]): boolean => p.lon >= w && p.lon <= e && p.lat >= s && p.lat <= n;

export const inLidarArea = (points: readonly RoutePoint[]): boolean =>
  points.length > 0 && points.every((p) => LIDAR_BOXES.some((b) => inBox(p, b)));

// The Netherlands, generous: PDOK has no height outside it.
const NL_BOX = [3.36, 50.75, 7.23, 53.56] as const;
export const inNetherlands = (p: RoutePoint): boolean => inBox(p, NL_BOX);

// A PDOK (AHN, 0.5 m) check on the highest and lowest point: a larger difference means a badly
// decoded tile and the planner's height stays. AHN5 in the tile is 5 m per pixel, so a few
// metres on a dyke can be real.
const PDOK_AGREE_M = 5;

// Highest and lowest point of a line with height, unsmoothed.
export function topAndFoot(points: readonly RoutePoint[]): RoutePoint[] {
  let top: RoutePoint | undefined;
  let foot: RoutePoint | undefined;
  for (const p of points) {
    if (p.ele === undefined || !Number.isFinite(p.ele)) continue;
    if (!top || p.ele > (top.ele as number)) top = p;
    if (!foot || p.ele < (foot.ele as number)) foot = p;
  }
  if (!top || !foot) return [];
  return top === foot ? [top] : [top, foot];
}

// 'agree' (all within the margin), 'disagree', or undefined when no point got an answer.
export function pdokVerdict(points: readonly RoutePoint[], answers: readonly (number | undefined)[]): 'agree' | 'disagree' | undefined {
  let any = false;
  for (let i = 0; i < points.length; i++) {
    const a = answers[i];
    const e = points[i].ele;
    if (a === undefined || !Number.isFinite(a) || e === undefined) continue;
    any = true;
    if (Math.abs(a - e) > PDOK_AGREE_M) return 'disagree';
  }
  return any ? 'agree' : undefined;
}

// A line with tile heights: a point every 10 m, smoothed over 30 m. Undefined when any point
// lacks height: never a line half from tiles. `raw` is the unsmoothed line for the PDOK check.
export function elevateLine(points: readonly RoutePoint[], lookup: GridLookup): { points: RoutePoint[]; raw: RoutePoint[]; kind: LineHeightKind } | undefined {
  if (points.length < 2) return undefined;
  const dense = densify(points);
  const raw: RoutePoint[] = [];
  for (const p of dense) {
    const h = heightAt(p.lat, p.lon, lookup);
    if (h === undefined) return undefined;
    raw.push({ ...p, ele: h });
  }
  return { points: smoothAlong(raw), raw, kind: inLidarArea(points) ? 'lidar' : 'model30' };
}
