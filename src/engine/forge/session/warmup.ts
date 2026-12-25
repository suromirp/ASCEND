// Which muscles are warm in this training, and so what warm-up an exercise needs. The warm-up protects the first
// heavy set of a body part, so the full build-up belongs to the first heavy exercise of the legs and of the upper
// body. After that one set is enough, and an isolation exercise on warm muscles needs none.

import type { Exercise, MovementPattern, MuscleGroup } from '../../../models/exercise';
import { loadMusclesOf } from '../../../data/loadMuscles';

// Movements that load several joints; the rest is isolation, calves and core.
export const COMPOUND_PATTERNS: ReadonlySet<MovementPattern> = new Set(['squat', 'hinge', 'lunge_step', 'push_horizontal', 'push_vertical', 'pull_horizontal', 'pull_vertical']);

export type WarmKind =
  // The whole build-up, for the first heavy exercise of a body part.
  | 'full'
  // One set on the same movement as an exercise before it.
  | 'ramp'
  // One set on a new movement, with muscles that are already warm.
  | 'feel'
  // One light set before an isolation exercise on cold muscles.
  | 'light'
  | 'none';

type Region = 'lower' | 'upper';

export interface WarmState {
  // A compound exercise of this body part has been done in this training.
  regions: Set<Region>;
  // How warm a muscle is: 1 worked as a main muscle, 0.5 as a helper.
  muscles: Map<MuscleGroup, number>;
  // The compound movements done so far.
  patterns: Set<MovementPattern>;
  // Per movement the last exercise that warmed it, with its name as on the screen, for the sentence "Je benen zijn
  // warm van de Back Squat."
  by: Map<MovementPattern, WarmSource>;
}

export interface WarmSource {
  name: string;
  // The slot in the training; absent outside a training.
  slot?: string;
}

export const newWarmState = (): WarmState => ({ regions: new Set(), muscles: new Map(), patterns: new Set(), by: new Map() });

export const isCompound = (exercise: Pick<Exercise, 'pattern'>): boolean => COMPOUND_PATTERNS.has(exercise.pattern);

const regionOf = (exercise: Pick<Exercise, 'loadsLegs'>): Region => (exercise.loadsLegs ? 'lower' : 'upper');

/**
 * The average warmth of the main muscles, 0 to 1. Warm is about load and not growth, so this reads the fixed division
 * of `loadMuscles.ts` and not the growth weights.
 */
export function warmthOf(exercise: Pick<Exercise, 'primary'> & Partial<Pick<Exercise, 'id' | 'secondary'>>, state: WarmState): number {
  const { primary } = loadMusclesOf(exercise);
  if (primary.length === 0) return 0;
  return primary.reduce((n, m) => n + (state.muscles.get(m) ?? 0), 0) / primary.length;
}

export function warmupKind(exercise: Exercise | undefined, state: WarmState): WarmKind {
  if (!exercise) return 'full';
  if (isCompound(exercise)) {
    if (!state.regions.has(regionOf(exercise))) return 'full';
    return state.patterns.has(exercise.pattern) ? 'ramp' : 'feel';
  }
  return warmthOf(exercise, state) >= 0.5 ? 'none' : 'light';
}

/**
 * Marks the muscles of an exercise as warm for the next one. `warmed` says that the exercise itself got warm-up sets.
 * A compound exercise that did not does not make the body part count as warm: a heavy squat after a glute bridge
 * still gets its build-up.
 */
export function noteWorked(state: WarmState, exercise: Exercise | undefined, warmed = true, source?: WarmSource): void {
  if (!exercise) return;
  const muscles = loadMusclesOf(exercise);
  for (const m of muscles.primary) state.muscles.set(m, 1);
  if (isCompound(exercise) && warmed) {
    for (const m of muscles.secondary) state.muscles.set(m, Math.max(state.muscles.get(m) ?? 0, 0.5));
    state.regions.add(regionOf(exercise));
    state.patterns.add(exercise.pattern);
    state.by.set(exercise.pattern, source ?? { name: exercise.name });
  }
}
