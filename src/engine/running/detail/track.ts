// A run's streams on one time and distance line, with the pauses between the points.

import type { StreamSet } from '../../../models/activityDetail';
import { fillGaps } from '../../history/activityDetail';
import { watchLine } from '../../route/elevation';
import { MAX_GAP_SEC } from '../bestEffort';
import { isNum } from '../../../utils/guards';

export const round = (n: number, decimals: number): number => {
  const f = 10 ** decimals;
  // + 0 turns minus zero into zero (it would not survive a file).
  return Math.round(n * f) / f + 0;
};

// Shorter runs say nothing per kilometre.
const MIN_RUN_M = 1000;
// Below this speed a reading is standing still.
const STILL_MS = 0.5;

// Aligned points.

export interface Pt {
  /** Seconds since the start. */
  t: number;
  /** Metres from the first reading; never goes back. */
  d: number;
  /** Index in the series. */
  i: number;
}

/** Keeps the series index so every series can be read at the same place. Without a distance series the
 * speed is added up. */
export function alignedPoints(set: StreamSet): Pt[] {
  const out: Pt[] = [];
  const hasDistance = !!set.distanceM && set.distanceM.some(isNum);
  let run = 0;
  let prevT: number | undefined;
  let d0: number | undefined;
  for (let i = 0; i < set.timeSec.length; i++) {
    const t = set.timeSec[i];
    if (!isNum(t)) continue;
    if (out.length > 0 && t <= out[out.length - 1].t) continue;
    if (hasDistance) {
      const d = set.distanceM![i];
      if (!isNum(d)) continue;
      d0 ??= d;
      run = Math.max(run, d - d0);
      out.push({ t, d: run, i });
    } else if (set.speedMs) {
      const v = set.speedMs[i];
      if (!isNum(v)) {
        prevT = undefined;
        continue;
      }
      if (prevT !== undefined && t > prevT) run += v * (t - prevT);
      prevT = t;
      out.push({ t, d: run, i });
    }
  }
  return out;
}

/** Seconds of each segment (point k to k+1) that are a pause: standing still or a hole over MAX_GAP_SEC. */
export function pausePerSegment(p: Pt[]): number[] {
  const out: number[] = new Array(Math.max(0, p.length - 1)).fill(0);
  let k = 0;
  while (k < out.length) {
    const still = (j: number) => {
      const dt = p[j + 1].t - p[j].t;
      return dt > 0 && (p[j + 1].d - p[j].d) / dt < STILL_MS;
    };
    if (!still(k)) {
      k++;
      continue;
    }
    let j = k;
    let sec = 0;
    while (j < out.length && still(j)) {
      sec += p[j + 1].t - p[j].t;
      j++;
    }
    if (sec > MAX_GAP_SEC) for (let m = k; m < j; m++) out[m] = p[m + 1].t - p[m].t;
    k = j;
  }
  return out;
}

// Geometry of the series.

export interface Track {
  p: Pt[];
  pause: number[];
  // Moving seconds up to each point.
  moving: number[];
  // Altitude as the shared counter sees it (route/elevation.ts), per point.
  alt?: number[];
  set: StreamSet;
  total: number;
}

export function trackOf(set: StreamSet): Track | undefined {
  const p = alignedPoints(set);
  if (p.length < 3) return undefined;
  const total = p[p.length - 1].d;
  if (total < MIN_RUN_M) return undefined;
  const pause = pausePerSegment(p);
  const moving: number[] = [0];
  for (let k = 0; k < pause.length; k++) moving.push(moving[k] + (p[k + 1].t - p[k].t) - pause[k]);
  let alt: number[] | undefined;
  if (set.altitudeM && set.altitudeM.some(isNum)) {
    const times = p.map((q) => q.t);
    const raw = p.map((q) => set.altitudeM![q.i]);
    const filled = fillGaps(raw, times, 30);
    if (filled && filled.some(isNum)) alt = watchLine(filled, times);
  }
  return { p, pause, moving, alt, set, total };
}

// First point with at least `m` metres covered.
export function indexAtDistance(p: Pt[], m: number): number {
  let lo = 0;
  let hi = p.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (p[mid].d >= m) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

// Value at a distance, by a straight line between the two readings around it.
export function atDistance(tr: Track, m: number, values: (k: number) => number): number {
  if (m <= tr.p[0].d) return values(0);
  const last = tr.p.length - 1;
  if (m >= tr.p[last].d) return values(last);
  const j = indexAtDistance(tr.p, m);
  if (tr.p[j].d === m || j === 0) return values(j);
  const a = j - 1;
  const span = tr.p[j].d - tr.p[a].d;
  const f = span > 0 ? (m - tr.p[a].d) / span : 0;
  return values(a) + (values(j) - values(a)) * f;
}

// Clock time and moving time at a distance.
export const clockAt = (tr: Track, m: number) => atDistance(tr, m, (k) => tr.p[k].t);
export const movingAt = (tr: Track, m: number) => atDistance(tr, m, (k) => tr.moving[k]);

export function atTime(tr: Track, t: number, values: (k: number) => number): number {
  const last = tr.p.length - 1;
  if (t <= tr.p[0].t) return values(0);
  if (t >= tr.p[last].t) return values(last);
  let lo = 0;
  let hi = last;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (tr.p[mid].t >= t) hi = mid;
    else lo = mid + 1;
  }
  if (tr.p[lo].t === t) return values(lo);
  const a = lo - 1;
  const f = (t - tr.p[a].t) / (tr.p[lo].t - tr.p[a].t);
  return values(a) + (values(lo) - values(a)) * f;
}
