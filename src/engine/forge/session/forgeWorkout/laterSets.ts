// Without a program the first work set gets the reps the prescription works out, with everything that counts today.
// A later set starts at the middle of the range, and may never ask more than that first set promises at its weight.

import type { Exercise } from '../../../../models/exercise';
import { EPLEY_DIVISOR, expectedReps } from '../../program/strengthModel/setEstimate';
import { loadFromExternal } from '../../program/strengthWeights';
import type { RowTarget } from './workoutRow';

export interface AskedSet {
  weightKg?: number;
  reps: number;
  target: RowTarget;
}

/**
 * The reps a later set asks beside `first`: the same weight asks no more, a heavier one fewer, a lighter one may ask
 * more. Never below the range because of this, unless the first set already is. A set to failure keeps its number.
 */
export function laterReps(first: AskedSet, later: AskedSet, exercise: Exercise | undefined, bodyKg: number | undefined, dumbbellTotal: boolean | undefined, baseRir: number): number {
  if (later.target.failure || first.weightKg === undefined || later.weightKg === undefined) return later.reps;
  const firstLoad = loadFromExternal(exercise, first.weightKg, bodyKg, dumbbellTotal);
  const load = loadFromExternal(exercise, later.weightKg, bodyKg, dumbbellTotal);
  if (firstLoad === undefined || load === undefined || firstLoad <= 0 || load <= 0) return later.reps;
  const promised = firstLoad * (1 + (first.reps + (first.target.rir ?? baseRir)) / EPLEY_DIVISOR);
  const allowed = expectedReps(promised, load, later.target.rir ?? baseRir);
  return Math.min(later.reps, Math.max(Math.min(later.target.repsLow, first.reps), allowed));
}
