// Measures over one stretch of a run.

import { isNum } from '../../../utils/guards';
import { type Track, indexAtDistance } from './track';

// A reading counts for at most this long (smart recording writes every few seconds).
const MAX_WEIGHT_SEC = 10;

// Averages of a series over a stretch.

export type Series = readonly (number | null | undefined)[] | undefined;

interface Stretch {
  // Points from `from` up to but not including `to`.
  from: number;
  to: number;
}

export function stretchByDistance(tr: Track, a: number, b: number): Stretch {
  return { from: indexAtDistance(tr.p, a), to: b >= tr.total ? tr.p.length : indexAtDistance(tr.p, b) };
}

export function stretchByTime(tr: Track, a: number, b: number): Stretch {
  let from = 0;
  while (from < tr.p.length && tr.p[from].t < a) from++;
  let to = from;
  while (to < tr.p.length && tr.p[to].t < b) to++;
  return { from, to };
}

// Time-weighted mean; undefined when under half the moving time has a reading.
export function meanOver(tr: Track, values: Series, s: Stretch): number | undefined {
  if (!values) return undefined;
  let sum = 0;
  let covered = 0;
  let total = 0;
  for (let k = s.from; k < s.to && k < tr.p.length - 1; k++) {
    if (tr.pause[k] > 0) continue;
    const w = Math.min(tr.p[k + 1].t - tr.p[k].t, MAX_WEIGHT_SEC);
    total += w;
    const v = values[tr.p[k].i];
    if (isNum(v)) {
      sum += v * w;
      covered += w;
    }
  }
  return total > 0 && covered / total >= 0.5 ? sum / covered : undefined;
}

export function maxOver(tr: Track, values: Series, s: Stretch): number | undefined {
  if (!values) return undefined;
  let best: number | undefined;
  for (let k = s.from; k < s.to && k < tr.p.length; k++) {
    const v = values[tr.p[k].i];
    if (isNum(v) && (best === undefined || v > best)) best = v;
  }
  return best;
}

export function climbOver(tr: Track, s: Stretch): { gain: number; loss: number } | undefined {
  if (!tr.alt) return undefined;
  let gain = 0;
  let loss = 0;
  const to = Math.min(s.to, tr.p.length - 1);
  for (let k = s.from; k < to; k++) {
    const dy = tr.alt[k + 1] - tr.alt[k];
    if (dy > 0) gain += dy;
    else loss -= dy;
  }
  return { gain, loss };
}

// GAP.

/** Energy per kg and metre on a slope `grade` (a fraction), joules (Minetti et al. 2002, valid -0.45 to 0.45). */
export function minettiCost(grade: number): number {
  const i = Math.max(-0.45, Math.min(0.45, grade));
  return 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6;
}

// Seconds per km on the flat with the same cost; slope from smoothed altitude in steps of at least 25 m.
export function gapPace(tr: Track, s: Stretch, movingSec: number): number | undefined {
  if (!tr.alt || movingSec <= 0) return undefined;
  const flat = minettiCost(0);
  let equivalent = 0;
  let k = s.from;
  const end = Math.min(s.to, tr.p.length) - 1;
  while (k < end) {
    let j = k + 1;
    while (j < end && tr.p[j].d - tr.p[k].d < 25) j++;
    const dd = tr.p[j].d - tr.p[k].d;
    if (dd > 0) equivalent += dd * (minettiCost((tr.alt[j] - tr.alt[k]) / dd) / flat);
    k = j;
  }
  return equivalent > 50 ? (movingSec / equivalent) * 1000 : undefined;
}
