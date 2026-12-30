// Pauses of the watch in a series: a hole in the clock in which you did not get further. Pure.

import type { StreamSet } from '../../models/activityDetail';
import { isNum } from '../../utils/guards';

export interface SeriesPoint {
  t: number;
  d: number;
}

export interface SeriesPause {
  fromSec: number;
  toSec: number;
  /** Metres the distance still grew, by drift. */
  metres: number;
}

const MIN_PAUSE_SEC = 10;
// So many times the usual step of the series: a sparse series has holes of its own.
const HOLE_STEPS = 3;
// More metres than this in the hole: the readings were lost while you ran on.
const MAX_PAUSE_METRES = 15;

/** Distance at time `t`, linear between two points. */
export function distAt(p: readonly SeriesPoint[], t: number): number | undefined {
  if (p.length === 0 || t < p[0].t || t > p[p.length - 1].t) return undefined;
  let lo = 0;
  let hi = p.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = p[lo];
  const b = p[hi];
  if (b.t === a.t) return a.d;
  return a.d + ((b.d - a.d) * (t - a.t)) / (b.t - a.t);
}

/** Only holes in the clock itself, and only with a distance on both sides: an empty reading, or a series with only
 * speed, says nothing about standing still. */
export function pausesOf(set: StreamSet): SeriesPause[] {
  const { timeSec: t, distanceM: d } = set;
  if (!d || t.length < 2) return [];
  const steps = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
  const hole = Math.max(MIN_PAUSE_SEC, HOLE_STEPS * steps[Math.floor(steps.length / 2)]);
  const out: SeriesPause[] = [];
  for (let i = 1; i < t.length; i++) {
    const from = d[i - 1];
    const to = d[i];
    if (t[i] - t[i - 1] <= hole || !isNum(from) || !isNum(to) || to - from > MAX_PAUSE_METRES) continue;
    out.push({ fromSec: t[i - 1], toSec: t[i], metres: Math.max(0, to - from) });
  }
  return out;
}

export const pauseSeconds = (pauses: readonly SeriesPause[]): number => pauses.reduce((sum, x) => sum + x.toSec - x.fromSec, 0);
