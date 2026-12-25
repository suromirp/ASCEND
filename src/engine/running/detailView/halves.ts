import type { RunKm } from '../../../models/runDetail';
import { isNum } from '../../../utils/guards';
import { sum } from './detailText';

/** Moving seconds between two distances, a straight line within each km. */
export function movingSecBetween(kms: RunKm[], a: number, b: number): number {
  let out = 0;
  for (const k of kms) {
    const lo = Math.max(a, k.startM);
    const hi = Math.min(b, k.endM);
    if (hi > lo && k.distanceM > 0) out += k.sec * ((hi - lo) / k.distanceM);
  }
  return out;
}

// Halves: the spread of pace and heart rate.

export interface Halves {
  firstPace: number;
  secondPace: number;
  /** Seconds per km the second half was slower (positive). */
  diffSec: number;
}

/** Undefined under 2 km. */
export function halvesOf(kms: RunKm[]): Halves | undefined {
  if (kms.length === 0) return undefined;
  const start = kms[0].startM;
  const end = kms[kms.length - 1].endM;
  const total = end - start;
  if (total < 2000) return undefined;
  const mid = start + total / 2;
  const firstPace = (movingSecBetween(kms, start, mid) / (total / 2)) * 1000;
  const secondPace = (movingSecBetween(kms, mid, end) / (total / 2)) * 1000;
  return { firstPace, secondPace, diffSec: secondPace - firstPace };
}

export interface HeartHalves {
  mean: number;
  first: number;
  second: number;
  // Beats the second half was higher.
  diff: number;
}

/** Weighted by time. Undefined when under 80% of the km has a heart rate. */
export function heartOf(kms: RunKm[]): HeartHalves | undefined {
  const withHr = kms.filter((k) => isNum(k.hrAvg));
  if (kms.length === 0 || withHr.length / kms.length < 0.8) return undefined;
  const avg = (xs: RunKm[]) => {
    const w = sum(xs.map((k) => k.sec));
    return w > 0 ? sum(xs.map((k) => (k.hrAvg as number) * k.sec)) / w : undefined;
  };
  const mean = avg(withHr);
  if (mean === undefined) return undefined;
  const half = Math.floor(withHr.length / 2);
  const first = half > 0 ? avg(withHr.slice(0, half)) : undefined;
  const second = half > 0 ? avg(withHr.slice(withHr.length - half)) : undefined;
  if (first === undefined || second === undefined) return { mean, first: mean, second: mean, diff: 0 };
  return { mean, first, second, diff: second - first };
}

export function medianOf(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
