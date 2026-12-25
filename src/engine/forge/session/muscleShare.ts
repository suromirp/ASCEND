// How much two exercises load the same muscles. It reads the frozen list of muscles in `loadMuscles.ts`, not the
// growth weights, so that a change in those does not move the fatigue.

import { loadMusclesOf } from '../../../data/loadMuscles';
import type { Exercise } from '../../../models/exercise';

// How much a set counts when a main muscle of the earlier exercise is only a helper in this one.
const CROSS_SECONDARY_SHARE = 0.5;

export const hasMuscles = (e: Exercise | undefined): e is Exercise => !!e && loadMusclesOf(e).primary.length > 0;

/**
 * 1 for a shared main muscle, a half when a main muscle of the earlier one is only a helper of the later one, else 0.
 * Also 0 without muscle data.
 */
export function muscleShare(earlier: Exercise | undefined, later: Exercise | undefined): number {
  if (!hasMuscles(earlier) || !hasMuscles(later)) return 0;
  const a = loadMusclesOf(earlier);
  const b = loadMusclesOf(later);
  if (a.primary.some((m) => b.primary.includes(m))) return 1;
  if (a.primary.some((m) => b.secondary.includes(m))) return CROSS_SECONDARY_SHARE;
  return 0;
}

/** Whether a main muscle of one also works in the other, in either direction. */
export const shareMuscles = (a: Exercise | undefined, b: Exercise | undefined): boolean => muscleShare(a, b) > 0 || muscleShare(b, a) > 0;
