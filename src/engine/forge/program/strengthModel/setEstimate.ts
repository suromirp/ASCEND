import type { Exercise } from '../../../../models/exercise';
import type { SetLog } from '../../../../models/sessionMeasures';
import { isWorkSet } from '../../session/workSets';
import { loadFromExternal, type Candidate } from '../strengthWeights';

/** Epley: one rep is about 1/30 of the estimated strength. */
export const EPLEY_DIVISOR = 30;
// The strictest limit: above this many reps to failure the conversion is too uncertain (Nuzzo, Halperin). It is only
// the fallback when no setting is passed in; the setting is 20 by default, so ranges such as 14 to 16 or 17 to 19
// with 2 or 3 in reserve still count.
const STRICTEST_REPS_TO_FAILURE = 12;
// From this many reps in reserve a set counts half; from this many it does not count.
const HALF_WEIGHT_FROM_RIR = 4;
const NO_ESTIMATE_FROM_RIR = 6;

export interface LoadContext {
  exercise?: Exercise;
  bodyKg?: number;
  /** Up to how many reps to failure a set counts (the setting; 20 by default). */
  maxToFailure?: number;
  /** The weight is logged as the total of two dumbbells (`dumbbellTotalFor`). */
  dumbbellTotal?: boolean;
  /**
   * "Afvinken telt als het doel" (assumedSets.ts): present when the setting is on. `rangeLow` is the bottom of the
   * range for old logs without the reps asked; when absent it is derived from the history. Only `analyseSessions`
   * reads it; `estimateSet` and the learning of fatigue never do.
   */
  confirm?: { rangeLow?: number };
}

/** What moves in total with this set. Undefined when it cannot be known. */
export function setLoad(set: SetLog, ctx: LoadContext): number | undefined {
  // A set on an assisted machine without a weight says nothing about the help. That is not "no help", so there is no
  // load to know.
  if (ctx.exercise?.resistance === 'assisted_bodyweight' && set.weightKg === undefined) return undefined;
  return loadFromExternal(ctx.exercise, set.weightKg ?? 0, ctx.bodyKg, ctx.dumbbellTotal);
}

export interface SetEstimate {
  strengthKg: number;
  /** 1, or 0.5 for a set far from failure. */
  weight: number;
}

/**
 * A hold (`seconds`) has no fraction, and a set with a band has no known load. Neither says anything about your
 * strength, so they do not count.
 */
export function estimateSet(set: SetLog, ctx: LoadContext): SetEstimate | undefined {
  if (set.seconds !== undefined || set.band !== undefined) return undefined;
  if (!isWorkSet(set) || set.rir === undefined || set.reps <= 0) return undefined;
  if (set.rir >= NO_ESTIMATE_FROM_RIR || set.rir < 0) return undefined;
  const toFailure = set.reps + set.rir;
  if (toFailure > (ctx.maxToFailure ?? STRICTEST_REPS_TO_FAILURE)) return undefined;
  const load = setLoad(set, ctx);
  if (load === undefined) return undefined;
  return { strengthKg: load * (1 + toFailure / EPLEY_DIVISOR), weight: set.rir >= HALF_WEIGHT_FROM_RIR ? 0.5 : 1 };
}

/**
 * Within the training, and only to propose heavier: a set above the limit (`maxToFailure`) counts as exactly the
 * limit. That is a lower bound of your strength, so it is safe for a heavier proposal; `capped` says that the text
 * must say "minstens". Never for the prescription of a next training, where `estimateSet` keeps its limit.
 */
export function estimateSetAtLeast(set: SetLog, ctx: LoadContext): (SetEstimate & { capped: boolean; cap: number }) | undefined {
  if (set.rir === undefined) return undefined;
  const cap = ctx.maxToFailure ?? STRICTEST_REPS_TO_FAILURE;
  const capped = set.reps + set.rir > cap;
  const est = estimateSet(capped ? { ...set, reps: cap - set.rir } : set, ctx);
  return est ? { ...est, capped, cap } : undefined;
}

/** Reps you can still do at a load with a given strength, rounded down. */
export function expectedReps(strengthKg: number, loadKg: number, rir: number): number {
  return Math.max(0, Math.floor(EPLEY_DIVISOR * (strengthKg / loadKg - 1) - rir + 1e-9));
}

/**
 * KR-2: the highest estimate among the sets with full weight (up to and including 3 in reserve); with none of those,
 * the highest among the sets with half weight. The set closest to failure is the most reliable one (Halperin 2022),
 * and prescriptionCheck.ts uses the same measure. Later sets are lower because of tiredness, not because you got
 * weaker, so they do not pull the number down.
 */
export function sessionStrength(sets: SetLog[], ctx: LoadContext): number | undefined {
  const estimates = sets.map((s) => estimateSet(s, ctx)).filter((e): e is SetEstimate => !!e);
  if (estimates.length === 0) return undefined;
  const full = estimates.filter((e) => e.weight >= 1);
  const pool = full.length > 0 ? full : estimates;
  return Math.max(...pool.map((e) => e.strengthKg));
}

/**
 * The index of the heaviest weight (up to and including maxIndex) with which you still reach the bottom `minReps`; -1
 * when no weight does.
 */
export function heaviestReaching(candidates: readonly Candidate[], strengthKg: number, rir: number, minReps: number, maxIndex = candidates.length - 1): number {
  for (let i = Math.min(maxIndex, candidates.length - 1); i >= 0; i--) {
    if (expectedReps(strengthKg, candidates[i].loadKg, rir) >= minReps) return i;
  }
  return -1;
}
