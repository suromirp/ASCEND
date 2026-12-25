// The personal ratio between two series of strength trainings, for the same machine in two gyms or for a related
// machine. No fixed factor but your own estimated strength on both, from the logs and never stored. Every training in
// one series is paired with the nearest one in the other, within RATIO_WINDOW_DAYS; the ratio is the median of the
// pairs.

import type { SetLog } from '../../../models/sessionMeasures';
import { daysBetween } from '../../../utils/dates';
import { median } from '../../../utils/stats';
import { sessionStrength, type LoadContext } from './strengthModel/setEstimate';

/** Further apart the strength itself can have changed. */
export const RATIO_WINDOW_DAYS = 28;
// One pair is one day; two is the least that dampens chance. A choice, not from research.
const RATIO_MIN_PAIRS = 2;
// A ratio outside a quarter and four times is a typo or another machine, and no measurement.
const RATIO_MIN = 0.25;
const RATIO_MAX = 4;

export interface StrengthPoint {
  date: string;
  strengthKg: number;
}

export interface StrengthRatio {
  /** Strength in `to` divided by strength in `from`. */
  ratio: number;
  pairs: number;
}

/** Trainings without an estimate fall away. */
export function strengthPoints(sessions: { date: string; sets: SetLog[] }[], ctx: LoadContext): StrengthPoint[] {
  const out: StrengthPoint[] = [];
  for (const s of sessions) {
    const kg = sessionStrength(s.sets, ctx);
    if (kg !== undefined && kg > 0) out.push({ date: s.date, strengthKg: kg });
  }
  return out;
}

/** Undefined when there are too few pairs. */
export function strengthRatio(from: StrengthPoint[], to: StrengthPoint[]): StrengthRatio | undefined {
  if (from.length === 0 || to.length === 0) return undefined;
  const ratios: number[] = [];
  for (const t of to) {
    let best: StrengthPoint | undefined;
    let gap = Infinity;
    for (const f of from) {
      const d = Math.abs(daysBetween(f.date, t.date));
      if (d < gap) {
        gap = d;
        best = f;
      }
    }
    if (best && gap <= RATIO_WINDOW_DAYS) ratios.push(t.strengthKg / best.strengthKg);
  }
  if (ratios.length < RATIO_MIN_PAIRS) return undefined;
  const ratio = median(ratios);
  if (!(ratio >= RATIO_MIN && ratio <= RATIO_MAX)) return undefined;
  return { ratio, pairs: ratios.length };
}
