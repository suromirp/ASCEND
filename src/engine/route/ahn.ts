// Exact Dutch heights along a line: bare ground from AHN at PDOK, as one small picture of numbers around the line. The
// elevation tiles count trees as ground, so a route through the woods climbs twice what it really does there. Pure: the
// box to ask, reading the picture and the height per point; fetching is in integrations/ahnHeights.ts.

import type { RoutePoint } from '../../models/route';
import { densify, inNetherlands, smoothAlong } from './tileHeights';
import { cumulative } from './routeGeometry';

// The Dutch grid (RD), in metres, from degrees: the usual series around Amersfoort, within a metre.
const RD_X = [[0, 1, 190094.945], [1, 1, -11832.228], [2, 1, -114.221], [0, 3, -32.391], [1, 0, -0.705], [3, 1, -2.34], [1, 3, -0.608], [0, 2, -0.008], [2, 3, 0.148]] as const;
const RD_Y = [[1, 0, 309056.544], [0, 2, 3638.893], [2, 0, 73.077], [1, 2, -157.984], [3, 0, 59.788], [0, 1, 0.433], [2, 2, -6.439], [1, 1, -0.032], [0, 4, 0.092], [1, 4, -0.054]] as const;
export function rdOf(p: { lat: number; lon: number }): { x: number; y: number } {
  const lat = 0.36 * (p.lat - 52.1551744);
  const lon = 0.36 * (p.lon - 5.38720621);
  const sum = (series: readonly (readonly [number, number, number])[]) => series.reduce((s, [a, b, k]) => s + k * lat ** a * lon ** b, 0);
  return { x: 155_000 + sum(RD_X), y: 463_000 + sum(RD_Y) };
}

// Edges on whole hundreds of metres, with room around the line, so the next loop from the same start mostly fits in the
// picture that is already there.
const EDGE_M = 100;
const ROOM_M = 300;
// Fine enough for a path along a slope, coarser for a long loop, so a picture stays well under a megabyte or two.
const CELLS_M = [5, 10, 20] as const;
const MAX_CELLS = 500_000;

/** A picture to ask: the box in the Dutch grid and the size of a cell, in metres. */
export interface AhnBox { west: number; south: number; east: number; north: number; cell: number }

/** Undefined outside the Netherlands or for a line over too wide an area. */
export function ahnBox(points: readonly RoutePoint[]): AhnBox | undefined {
  if (points.length < 2 || !points.every(inNetherlands)) return undefined;
  const at = points.map(rdOf);
  const low = (v: number[]) => Math.floor((v.reduce((a, b) => Math.min(a, b)) - ROOM_M) / EDGE_M) * EDGE_M;
  const high = (v: number[]) => Math.ceil((v.reduce((a, b) => Math.max(a, b)) + ROOM_M) / EDGE_M) * EDGE_M;
  const [xs, ys] = [at.map((p) => p.x), at.map((p) => p.y)];
  const box = { west: low(xs), south: low(ys), east: high(xs), north: high(ys) };
  const cell = CELLS_M.find((c) => ((box.east - box.west) / c) * ((box.north - box.south) / c) <= MAX_CELLS);
  return cell && { ...box, cell };
}

/** Whether every point lies in this box, a cell from its edge. */
export const coversLine = (b: AhnBox, points: readonly RoutePoint[]): boolean =>
  points.every((p) => { const { x, y } = rdOf(p); return x >= b.west + b.cell && x <= b.east - b.cell && y >= b.south + b.cell && y <= b.north - b.cell; });

export interface AhnGrid { box: AhnBox; cols: number; rows: number; heights: Float32Array }

/**
 * The parts of a height picture (TIFF with one band of 32 bit numbers in strips), still packed. `spread`: per row the
 * first bytes of all numbers, then the second, and each byte is the difference with the one before (predictor 3).
 */
export interface TiffStrips { cols: number; rows: number; packed: boolean; spread: boolean; strips: Uint8Array[]; little: boolean }

const TIFF = { cols: 256, rows: 257, bits: 258, packing: 259, offsets: 273, samples: 277, counts: 279, predictor: 317, tile: 322, format: 339 } as const;
// Bytes per number of the field types that are read: 16 and 32 bit.
const WIDTH: Record<number, number> = { 3: 2, 4: 4 };

/** Undefined for any other kind of picture, or an error page. */
export function readTiff(bytes: ArrayBuffer): TiffStrips | undefined {
  if (bytes.byteLength < 8) return undefined;
  const view = new DataView(bytes);
  const order = view.getUint16(0);
  const little = order === 0x4949;
  if ((!little && order !== 0x4d4d) || view.getUint16(2, little) !== 42) return undefined;
  try {
    const at = view.getUint32(4, little);
    const fields = new Map<number, number[]>();
    for (let i = 0; i < view.getUint16(at, little); i++) {
      const entry = at + 2 + i * 12;
      const width = WIDTH[view.getUint16(entry + 2, little)];
      const count = view.getUint32(entry + 4, little);
      if (!width || count > 100_000) continue;
      const from = width * count <= 4 ? entry + 8 : view.getUint32(entry + 8, little);
      fields.set(view.getUint16(entry, little), Array.from({ length: count }, (_, k) => (width === 2 ? view.getUint16(from + k * 2, little) : view.getUint32(from + k * 4, little))));
    }
    const one = (tag: number, or = 0) => fields.get(tag)?.[0] ?? or;
    const packing = one(TIFF.packing, 1);
    const packed = packing === 8 || packing === 32_946;
    const predictor = one(TIFF.predictor, 1);
    if (one(TIFF.bits) !== 32 || one(TIFF.format) !== 3 || one(TIFF.samples, 1) !== 1 || !(predictor === 1 || predictor === 3) || fields.has(TIFF.tile) || (packing !== 1 && !packed)) return undefined;
    const offsets = fields.get(TIFF.offsets) ?? [];
    const counts = fields.get(TIFF.counts) ?? [];
    const [cols, rows] = [one(TIFF.cols), one(TIFF.rows)];
    if (!cols || !rows || offsets.length === 0 || offsets.length !== counts.length) return undefined;
    return { cols, rows, packed, spread: predictor === 3, little, strips: offsets.map((o, i) => new Uint8Array(bytes, o, counts[i])) };
  } catch {
    // A picture that ends too early.
    return undefined;
  }
}

// One row of a spread picture back to plain numbers, the highest byte first.
function joined(row: Uint8Array): DataView {
  const plain = new Uint8Array(row.length);
  const cols = row.length / 4;
  let byte = 0;
  for (let i = 0; i < row.length; i++) {
    byte = (byte + row[i]) & 255;
    plain[(i % cols) * 4 + Math.floor(i / cols)] = byte;
  }
  return new DataView(plain.buffer);
}

/** The unpacked strips as heights; water and buildings have none (NaN). Undefined when the size does not fit the box. */
export function gridOf(box: AhnBox, tiff: Pick<TiffStrips, 'cols' | 'rows' | 'little' | 'spread'>, strips: readonly Uint8Array[]): AhnGrid | undefined {
  const { cols, rows } = tiff;
  if (cols !== (box.east - box.west) / box.cell || rows !== (box.north - box.south) / box.cell) return undefined;
  if (strips.reduce((n, s) => n + s.byteLength, 0) !== cols * rows * 4 || strips.some((s) => s.byteLength % (cols * 4) !== 0)) return undefined;
  const heights = new Float32Array(cols * rows);
  let i = 0;
  for (const s of strips) {
    for (let at = 0; at < s.byteLength; at += cols * 4) {
      const row = s.subarray(at, at + cols * 4);
      const view = tiff.spread ? joined(row) : new DataView(row.buffer, row.byteOffset, row.byteLength);
      for (let c = 0; c < cols; c++) {
        const h = view.getFloat32(c * 4, !tiff.spread && tiff.little);
        heights[i++] = h > -100 && h < 400 ? h : NaN;
      }
    }
  }
  return { box, cols, rows, heights };
}

/** The ground at a point, between the four cells around it; a cell without ground is left out of that mean. */
export function groundAt(grid: AhnGrid, p: { lat: number; lon: number }): number | undefined {
  const { x, y } = rdOf(p);
  const c = (x - grid.box.west) / grid.box.cell - 0.5;
  const r = (grid.box.north - y) / grid.box.cell - 0.5;
  const [c0, r0] = [Math.floor(c), Math.floor(r)];
  let sum = 0;
  let weight = 0;
  for (const [cc, rr] of [[c0, r0], [c0 + 1, r0], [c0, r0 + 1], [c0 + 1, r0 + 1]]) {
    if (cc < 0 || rr < 0 || cc >= grid.cols || rr >= grid.rows) continue;
    const h = grid.heights[rr * grid.cols + cc];
    const w = (1 - Math.abs(c - cc)) * (1 - Math.abs(r - rr));
    if (Number.isNaN(h) || !(w > 0)) continue;
    sum += h * w;
    weight += w;
  }
  return weight > 0 ? sum / weight : undefined;
}

// A bridge, a culvert or a building: over such a piece the line goes straight from one side to the other. Longer, or more
// of it in all, and this is not the source for this line.
const GAP_MAX_M = 250;
const GAP_SHARE = 0.1;

/** The line with the height of the ground every ten metres, smoothed like the tiles. Undefined when too much is missing. */
export function groundLine(points: readonly RoutePoint[], grid: AhnGrid): RoutePoint[] | undefined {
  if (points.length < 2) return undefined;
  const line = densify(points);
  const ele = line.map((p) => groundAt(grid, p));
  const cum = cumulative(line);
  const total = cum[cum.length - 1];
  let missing = 0;
  for (let i = 0; i < line.length; i++) {
    if (ele[i] !== undefined) continue;
    let to = i;
    while (to < line.length && ele[to] === undefined) to++;
    const [a, b] = [ele[i - 1], ele[to]];
    const from = Math.max(0, i - 1);
    const end = Math.min(line.length - 1, to);
    const gap = cum[end] - cum[from];
    missing += gap;
    if (gap > GAP_MAX_M || (a === undefined && b === undefined)) return undefined;
    for (let k = i; k < to; k++) ele[k] = a === undefined ? b : b === undefined ? a : a + ((b - a) * (cum[k] - cum[from])) / Math.max(gap, 1);
    i = to;
  }
  if (missing > GAP_SHARE * total) return undefined;
  return smoothAlong(line.map((p, i) => ({ ...p, ele: ele[i] })));
}
