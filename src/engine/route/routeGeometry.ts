// Geometry of a proposed loop: length, climb and which part you walk twice.

import type { RoutePoint } from '../../models/route';
import { ELEVATION_THRESHOLD_M, climbAndDescent, modelThresholdM } from './elevation';

// A rise below this is noise: a 30 m height model errs a few metres in forest, which would add
// up to climb that is not there.
export const ASCENT_DEAD_BAND_M = ELEVATION_THRESHOLD_M.model30;

const RAD = Math.PI / 180;
const EARTH_M = 6_371_000;

// Straight line metres, unrounded, or the rounding adds up over hundreds of pieces.
export function metersBetween(a: RoutePoint, b: RoutePoint): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function lineLength(points: RoutePoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += metersBetween(points[i - 1], points[i]);
  return total;
}

// Distance from the start to each point.
export function cumulative(points: RoutePoint[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + metersBetween(points[i - 1], points[i]));
  return out;
}

// Total climb with the elevation counter; without a threshold that of a 30 m model (5 m, 10 m in
// the mountains). Points without height drop.
export function ascentOf(points: readonly RoutePoint[], thresholdM?: number): number {
  const ele = points.map((p) => p.ele);
  return climbAndDescent(ele, thresholdM ?? modelThresholdM(ele)).ascentM;
}

// At `meters` along `bearingDeg` (0 north, 90 east).
export function offsetPoint(from: RoutePoint, bearingDeg: number, meters: number): RoutePoint {
  const d = meters / EARTH_M;
  const b = bearingDeg * RAD;
  const lat1 = from.lat * RAD;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(b));
  const lon2 = from.lon * RAD + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
  return { lat: lat2 / RAD, lon: lon2 / RAD };
}

// Bearing from a to b in degrees, 0 to 360.
export function bearing(a: RoutePoint, b: RoutePoint): number {
  const y = Math.sin((b.lon - a.lon) * RAD) * Math.cos(b.lat * RAD);
  const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lon - a.lon) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

// About 22 m north to south.
const CELL_DEG = 0.0002;
const STEP_M = 20;
// Points this recent still count as just walked, not as walked twice.
const RECENT_M = 120;

// Share of the line that goes where you already went (0 to 1): sampled every twenty metres, a
// sample repeats when its cell or a neighbour holds one from over 120 m earlier.
export function repeatedShare(points: RoutePoint[]): number {
  const samples = repeatSamples(points);
  return samples.length === 0 ? 0 : samples.filter((x) => x.hit).length / samples.length;
}

// The samples of repeatedShare with their position and whether they repeat.
function repeatSamples(points: RoutePoint[]): { lat: number; lon: number; hit: boolean }[] {
  if (points.length < 2) return [];
  const cum = cumulative(points);
  const total = cum[cum.length - 1];
  if (total < STEP_M * 2) return [];
  // Cell to distance of the first sample.
  const seen = new Map<string, number>();
  const out: { lat: number; lon: number; hit: boolean }[] = [];
  let seg = 1;
  const lonCell = CELL_DEG / Math.max(0.2, Math.cos(points[0].lat * RAD));
  for (let d = 0; d <= total; d += STEP_M) {
    while (seg < points.length - 1 && cum[seg] < d) seg++;
    const span = cum[seg] - cum[seg - 1];
    const t = span > 0 ? (d - cum[seg - 1]) / span : 0;
    const lat = points[seg - 1].lat + (points[seg].lat - points[seg - 1].lat) * t;
    const lon = points[seg - 1].lon + (points[seg].lon - points[seg - 1].lon) * t;
    const cy = Math.floor(lat / CELL_DEG);
    const cx = Math.floor(lon / lonCell);
    let hit = false;
    for (let dy = -1; dy <= 1 && !hit; dy++) {
      for (let dx = -1; dx <= 1 && !hit; dx++) {
        const at = seen.get(`${cy + dy},${cx + dx}`);
        if (at !== undefined && d - at > RECENT_M) hit = true;
      }
    }
    const key = `${cy},${cx}`;
    if (!seen.has(key)) seen.set(key, d);
    out.push({ lat, lon, hit });
  }
  return out;
}

// The stretches walked twice, as lines for the dotted line on the map. A lone sample does not
// count.
function repeatedPieces(points: RoutePoint[]): RoutePoint[][] {
  const pieces: RoutePoint[][] = [];
  let run: RoutePoint[] = [];
  for (const x of repeatSamples(points)) {
    if (x.hit) run.push({ lat: x.lat, lon: x.lon });
    else {
      if (run.length >= 2) pieces.push(run);
      run = [];
    }
  }
  if (run.length >= 2) pieces.push(run);
  return pieces;
}

// A dead end is a branch walked in and out: the line turns back along the same path and nothing
// passes beyond the turn. Out and back has one, a Y two, a real loop none; the same summit six
// times is one.

// Sampled this finely, so a turn is at most half a step from a sample.
const SPUR_STEP_M = 5;
// Shorter branches are ignored (the router sometimes adds a few metres to a path). For "Heen en
// weer", "Vlak" and the approach to a slope.
export const SPUR_MIN_M = 80;
// For a "Rondje" a branch counts from 30 m, since you see and feel it.
export const LOOP_SPUR_MIN_M = 30;
// Out and back lie within this distance of each other on the same path.
const SPUR_SAME_M = 12;
// Within this radius of a turn everything belongs to it.
const SPUR_NEAR_M = 25;
// Turns closer than this are one.
const SPUR_SAME_TIP_M = 40;

function resample(points: readonly RoutePoint[], stepM: number): { at: number[]; pts: RoutePoint[] } {
  const cum = cumulative(points as RoutePoint[]);
  const total = cum[cum.length - 1] ?? 0;
  const at: number[] = [];
  const pts: RoutePoint[] = [];
  let seg = 1;
  for (let d = 0; d <= total; d += stepM) {
    while (seg < points.length - 1 && cum[seg] < d) seg++;
    const span = cum[seg] - cum[seg - 1];
    const t = span > 0 ? (d - cum[seg - 1]) / span : 0;
    const a = points[seg - 1];
    const b = points[seg];
    at.push(d);
    pts.push({ lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t });
  }
  return { at, pts };
}

export interface DeadEnd {
  // The turning point.
  tip: RoutePoint;
  // Where along the line (metres) and how long the branch is, at first visit.
  atM: number;
  lengthM: number;
}

// A turn counts only if every pass is a turn around: the foot of a slope you also pass going
// home is no branch. Start and end are never a branch.
export function deadEnds(points: readonly RoutePoint[], minM = SPUR_MIN_M): DeadEnd[] {
  if (points.length < 3) return [];
  const { at, pts } = resample(points, SPUR_STEP_M);
  const n = pts.length;
  const k = Math.ceil(minM / SPUR_STEP_M);
  const same = (i: number, j: number) => j >= 0 && j < n && metersBetween(pts[i], pts[j]) <= SPUR_SAME_M;
  // How far the line around sample i runs back over itself (in steps).
  const foldAt = (i: number): number => {
    let s = 0;
    while (i - s - 1 >= 0 && i + s + 1 < n && (same(i - s - 1, i + s + 1) || same(i - s - 1, i + s + 2) || same(i - s - 1, i + s))) s++;
    return s;
  };
  // Candidates: samples where the line folds back at least `minM`; neighbours are one turn.
  const folds: { i: number; s: number }[] = [];
  for (let i = k; i + k < n; i++) {
    if (!same(i - k, i + k) && !same(i - k, i + k + 1) && !same(i - k, i + k - 1)) continue;
    const s = foldAt(i);
    if (s < k) continue;
    const last = folds[folds.length - 1];
    if (last && i - last.i <= 2) {
      if (s > last.s) folds[folds.length - 1] = { i, s };
      // Middle of the run: moves along.
      else if (s === last.s) last.i = i;
      continue;
    }
    folds.push({ i, s });
  }
  const tips: DeadEnd[] = [];
  for (const f of folds) {
    const tip = pts[f.i];
    if (tips.some((t) => metersBetween(t.tip, tip) <= SPUR_SAME_TIP_M)) continue;
    if (!onlyTurnsAt(pts, tip)) continue;
    // The count overshoots by two steps of slack, which come off.
    tips.push({ tip, atM: at[f.i], lengthM: Math.max(0, f.s - 2) * SPUR_STEP_M });
  }
  return tips;
}

// Every pass at `tip` turns back along the same path. A pass through it, or the line's start or
// end there, is no dead end.
function onlyTurnsAt(pts: RoutePoint[], tip: RoutePoint): boolean {
  const n = pts.length;
  let i = 0;
  while (i < n) {
    if (metersBetween(pts[i], tip) > SPUR_NEAR_M) {
      i++;
      continue;
    }
    const a = i;
    while (i < n && metersBetween(pts[i], tip) <= SPUR_NEAR_M) i++;
    const b = i - 1;
    if (a === 0 || b === n - 1) return false;
    if (metersBetween(pts[a - 1], pts[b + 1]) > 2 * SPUR_STEP_M) return false;
  }
  return true;
}

// The line without dead ends, for an approach to a slope and every "Rondje". `keep` keeps a
// branch whose turn it accepts (your via point). A branch within a branch appears only after
// cutting, hence a few rounds.
export function withoutDeadEnds(points: RoutePoint[], keep?: (tip: RoutePoint) => boolean, minM = SPUR_MIN_M): RoutePoint[] {
  let line = points;
  for (let round = 0; round < PRUNE_ROUNDS; round++) {
    const ends = deadEnds(line, minM).filter((e) => !keep?.(e.tip));
    if (ends.length === 0) return line;
    const cum = cumulative(line);
    const cuts = ends.map((e) => [e.atM - e.lengthM, e.atM + e.lengthM] as const);
    const kept = line.filter((_, i) => !cuts.some(([from, to]) => cum[i] > from && cum[i] < to));
    if (kept.length < 2 || kept.length === line.length) return line;
    line = kept;
  }
  return line;
}
const PRUNE_ROUNDS = 3;

// The approach from the start that the loop walks back at the end (out of an enclosed site, to
// the first junction). Unavoidable, so measured on the line without branches.
export function approachLength(points: RoutePoint[], minM = SPUR_MIN_M): number {
  const clean = withoutDeadEnds(points, undefined, minM);
  if (clean.length < 4) return 0;
  const { at, pts } = resample(clean, SPUR_STEP_M);
  const half = Math.floor(pts.length / 2);
  let reach = 0;
  for (let i = 0; i < half; i++) {
    let near = false;
    for (let j = half; j < pts.length && !near; j++) near = metersBetween(pts[i], pts[j]) <= SPUR_SAME_M;
    if (!near) break;
    reach = at[i];
  }
  return reach;
}

// The loop's own dead ends; a branch in the approach does not count.
export function loopDeadEnds(points: readonly RoutePoint[], minM = LOOP_SPUR_MIN_M): DeadEnd[] {
  const ends = deadEnds(points, minM);
  if (ends.length === 0) return ends;
  const approach = approachLength(points as RoutePoint[], minM);
  if (approach <= 0) return ends;
  const total = lineLength(points as RoutePoint[]);
  return ends.filter((e) => e.atM - e.lengthM > approach + SPUR_NEAR_M && total - (e.atM + e.lengthM) > approach + SPUR_NEAR_M);
}

// A "Rondje" is clean with no branches from LOOP_SPUR_MIN_M and at most `maxRepeat` walked twice
// outside the approach, which is often the only way.

// The advised share of a "Rondje" that may repeat (outside the approach): 10 percent.
export const CLEAN_REPEAT_MAX = 0.1;

// Share walked twice, without the approach at both ends.
export function loopRepeatedShare(points: RoutePoint[]): number {
  const middle = loopMiddle(points);
  return middle.length >= 2 ? repeatedShare(middle) : 0;
}

// The line without the approach at both ends.
function loopMiddle(points: RoutePoint[]): RoutePoint[] {
  const approach = approachLength(points, LOOP_SPUR_MIN_M);
  if (approach <= 0) return points;
  const total = lineLength(points);
  const cum = cumulative(points);
  return points.filter((_, i) => cum[i] >= approach && cum[i] <= total - approach);
}

// The repeated stretches outside the approach, for the dotted line.
export function loopRepeatedPieces(points: RoutePoint[]): RoutePoint[][] {
  const middle = loopMiddle(points);
  return middle.length >= 2 ? repeatedPieces(middle) : [];
}

export interface CleanLoopOptions {
  // How much may repeat (0 to 1); CLEAN_REPEAT_MAX by default.
  maxRepeat?: number;
  // A branch to an accepted turn is no fault (via point).
  allowTip?: (tip: RoutePoint) => boolean;
}

// No branches and at most `maxRepeat` repeated outside the approach.
export function isCleanLoop(points: RoutePoint[], opts: CleanLoopOptions = {}): boolean {
  const ends = loopDeadEnds(points).filter((e) => !opts.allowTip?.(e.tip));
  if (ends.length > 0) return false;
  return loopRepeatedShare(points) <= (opts.maxRepeat ?? CLEAN_REPEAT_MAX);
}

// Metres on a big road: a step counts when both points are on one, so a reversed line counts the
// same.
export function bigRoadMeters(points: readonly RoutePoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) if (points[i].bigRoad && points[i - 1].bigRoad) total += metersBetween(points[i - 1], points[i]);
  return total;
}
