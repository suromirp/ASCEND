// The ground of the loop you are running, for the graph of a guided run: height, how steep it is and what you run on.
// Everything comes from the line itself; nothing is fetched.

import type { RoutePoint } from '../../../models/route';
import { climbAndDescent, lineThresholdM } from '../elevation';
import { cumulative } from '../routeGeometry';

export type Ground = 'paved' | 'gravel' | 'path';
/** Uphill from calm to very steep; flat and down count as calm. */
export type Steepness = 0 | 1 | 2 | 3;

export interface Terrain {
  totalM: number;
  /** Heights every `stepM` along the line, smoothed; empty when the line has none. */
  heights: number[];
  stepM: number;
  lowM: number;
  highM: number;
  ground: { fromM: number; toM: number; kind: Ground | undefined }[];
}

const STEP_M = 20;
// One metre of noise in the height may not make a steep piece.
const SMOOTH_M = 60;
const GRADE_M = 40;
export const STEEP_FROM = [0.03, 0.06, 0.1] as const;
// A piece this short is no surface you notice; it joins the one before.
const SHORT_GROUND_M = 25;

/** The place and the numbers between two points; `at` in metres along the line. */
export function pointAt(points: readonly RoutePoint[], along: readonly number[], at: number): RoutePoint {
  const last = points.length - 1;
  const i = Math.max(1, Math.min(last, along.findIndex((m) => m >= at) === -1 ? last : along.findIndex((m) => m >= at)));
  const span = along[i] - along[i - 1];
  const part = span > 0 ? Math.max(0, Math.min(1, (at - along[i - 1]) / span)) : 0;
  const a = points[i - 1];
  const b = points[i];
  return {
    lat: a.lat + (b.lat - a.lat) * part,
    lon: a.lon + (b.lon - a.lon) * part,
    ...(a.ele !== undefined && b.ele !== undefined ? { ele: a.ele + (b.ele - a.ele) * part } : {}),
  };
}

export function terrainOf(points: readonly RoutePoint[]): Terrain {
  const along = cumulative([...points]);
  const totalM = along[along.length - 1] ?? 0;
  const count = Math.max(1, Math.round(totalM / STEP_M));
  const stepM = totalM / count;
  const complete = points.length >= 2 && totalM > 0 && points.every((p) => p.ele !== undefined);
  const raw = complete ? Array.from({ length: count + 1 }, (_, i) => pointAt(points, along, i * stepM).ele as number) : [];
  const reach = Math.round(SMOOTH_M / STEP_M);
  const heights = raw.map((_, i) => {
    const near = raw.slice(Math.max(0, i - reach), i + reach + 1);
    return near.reduce((sum, h) => sum + h, 0) / near.length;
  });
  return { totalM, heights, stepM, lowM: heights.length ? Math.min(...heights) : 0, highM: heights.length ? Math.max(...heights) : 0, ground: groundOf(points, along) };
}

function groundOf(points: readonly RoutePoint[], along: readonly number[]): Terrain['ground'] {
  const kindOf = (p: RoutePoint): Ground | undefined => (p.surface === 'paved' ? 'paved' : p.surface === 'unpaved' ? (p.gravel ? 'gravel' : 'path') : undefined);
  const out: Terrain['ground'] = [];
  for (let i = 1; i < points.length; i++) {
    const [fromM, kind] = [along[i - 1], kindOf(points[i])];
    // A piece can lie between several points; its whole length counts.
    while (i + 1 < points.length && kindOf(points[i + 1]) === kind) i++;
    const last = out[out.length - 1];
    if (last && (last.kind === kind || along[i] - fromM < SHORT_GROUND_M)) last.toM = along[i];
    else out.push({ fromM, toM: along[i], kind });
  }
  return out;
}

export function heightAt(t: Terrain, m: number): number | undefined {
  if (t.heights.length === 0) return undefined;
  const at = Math.max(0, Math.min(t.heights.length - 1, m / t.stepM));
  const i = Math.floor(at);
  const next = t.heights[Math.min(t.heights.length - 1, i + 1)];
  return t.heights[i] + (next - t.heights[i]) * (at - i);
}

/** As a share: 0.08 is eight per cent up. */
export function gradeAt(t: Terrain, m: number): number {
  const from = Math.max(0, m - GRADE_M);
  const to = Math.min(t.totalM, m + GRADE_M);
  const a = heightAt(t, from);
  const b = heightAt(t, to);
  return a === undefined || b === undefined || to <= from ? 0 : (b - a) / (to - from);
}

export const steepnessOf = (grade: number): Steepness => STEEP_FROM.filter((limit) => grade >= limit).length as Steepness;

export interface Climb {
  fromM: number;
  toM: number;
  /** The average over the climb, as a share. */
  grade: number;
  riseM: number;
}

// Where the way goes up this much, a climb begins.
const UP_GRADE = 0.02;
// A flat piece up to here, without a drop of `DIP_M`, is part of the climb; after a longer one a new climb begins, or a
// wall behind a long flat would count as gentle. Smoothing shortens the flat, so on the ground the limit is about 260 m.
const REST_M = 200;
const DIP_M = 5;
// Lower than this, or gentler on average, is no climb you prepare for.
const LEAST_RISE_M = 8;
const LEAST_GRADE = 0.025;
// The gentle run-up and the round top do not count, or a short steep climb would sound gentle: at both ends goes what is
// under this share of the average, again with the average that gives.
const FOOT_SHARE = 0.65;

/** The climbs of the loop, in the order you run them. */
export function climbsOf(t: Terrain): Climb[] {
  const h = t.heights;
  const grades = h.slice(1).map((_, i) => gradeAt(t, (i + 0.5) * t.stepM));
  const pieces: { from: number; to: number }[] = [];
  grades.forEach((grade, i) => {
    if (grade < UP_GRADE) return;
    const last = pieces[pieces.length - 1];
    const goesOn = last && (i - last.to) * t.stepM <= REST_M && h[last.to] - Math.min(...h.slice(last.to, i + 1)) < DIP_M;
    if (goesOn) last.to = i + 1;
    else pieces.push({ from: i, to: i + 1 });
  });
  return pieces.flatMap((piece) => {
    let { from, to } = piece;
    const average = () => (to > from ? (h[to] - h[from]) / ((to - from) * t.stepM) : 0);
    for (let round = 0; round < 3; round++) {
      const least = average() * FOOT_SHARE;
      while (from < to && grades[from] < least) from++;
      while (to > from && grades[to - 1] < least) to--;
    }
    const [riseM, grade] = [h[to] - h[from], average()];
    return riseM >= LEAST_RISE_M && grade >= LEAST_GRADE ? [{ fromM: from * t.stepM, toM: to * t.stepM, grade, riseM }] : [];
  });
}

// Closer than this a climb is what you want to know; further away the graph shows it.
const AHEAD_M = 500;

/** The slope to show while you run: where you are, or on the flat that of a climb close by, with how far it still is. */
export function slopeNow(t: Terrain, climbs: readonly Climb[], alongM: number): { grade: number; inM?: number } {
  const here = gradeAt(t, alongM);
  const next = climbs.find((c) => alongM < c.toM);
  const inM = next ? next.fromM - alongM : 0;
  return next && inM > 0 && inM <= AHEAD_M && Math.abs(here) < UP_GRADE ? { grade: next.grade, inM } : { grade: here };
}

/** Which climbs get their number above their top, and where (a share of the loop), when each number needs `apart`: the highest first. */
export function namedClimbs(t: Terrain, climbs: readonly Climb[], apart: number): (Climb & { at: number })[] {
  const kept: (Climb & { at: number })[] = [];
  for (const c of [...climbs].sort((a, b) => b.riseM - a.riseM)) {
    const at = Math.max(apart / 2, Math.min(1 - apart / 2, c.toM / t.totalM));
    if (kept.every((k) => Math.abs(k.at - at) >= apart)) kept.push({ ...c, at });
  }
  return kept.sort((a, b) => a.fromM - b.fromM);
}

export const groundAt = (t: Terrain, m: number): Ground | undefined => t.ground.find((g) => m <= g.toM)?.kind;

export function groundMeters(t: Terrain): Record<Ground, number> {
  const out = { paved: 0, gravel: 0, path: 0 };
  for (const g of t.ground) if (g.kind) out[g.kind] += g.toM - g.fromM;
  return out;
}

/** Metres of climb still ahead, with the counter of the whole app, in steps of five. */
export function climbLeft(points: readonly RoutePoint[], along: readonly number[], fromM: number): number | undefined {
  if (!points.length || points.some((p) => p.ele === undefined)) return undefined;
  const all = points.map((p) => p.ele);
  const ahead = [pointAt(points, along, fromM).ele, ...all.filter((_, i) => along[i] > fromM)];
  return Math.round(climbAndDescent(ahead, lineThresholdM(all)).ascentM / 5) * 5;
}
