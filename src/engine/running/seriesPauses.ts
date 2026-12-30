// Pauses of the watch in a series: a hole in the clock in which the distance hardly grows. Pure.

export interface SeriesPoint {
  t: number;
  d: number;
}

export interface SeriesPause {
  fromSec: number;
  toSec: number;
}

const MIN_PAUSE_SEC = 10;
// More metres than this in the hole: the readings were lost while you ran on, that is no pause.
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

export function pausesOf(p: readonly SeriesPoint[]): SeriesPause[] {
  const out: SeriesPause[] = [];
  for (let i = 1; i < p.length; i++) {
    if (p[i].t - p[i - 1].t > MIN_PAUSE_SEC && p[i].d - p[i - 1].d <= MAX_PAUSE_METRES) out.push({ fromSec: p[i - 1].t, toSec: p[i].t });
  }
  return out;
}

export const pauseSeconds = (pauses: readonly SeriesPause[]): number => pauses.reduce((sum, x) => sum + x.toSec - x.fromSec, 0);
