// Making and undoing a superset in the open training. Every exercise you did not touch yet is planned again,
// because the warm-up depends on what comes before it.

import { hasCalibrationRow } from './calibration';
import { touchedInDraft } from './forgeInput';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { pairsOf, unpaired, withPairs, type SupersetPair } from './superset';

export type PlanInPairs = (pairs: readonly SupersetPair[]) => WorkoutExercise[];

// `before` is the plan of the old places: against the new one, another number of warm-up sets would look like your change.
function replanned(workout: WorkoutExercise[], before: readonly WorkoutExercise[], fresh: readonly WorkoutExercise[]): WorkoutExercise[] {
  return workout.map((e) => {
    const old = before.find((x) => x.slot === e.slot);
    const f = fresh.find((x) => x.slot === e.slot);
    if (!old || !f || f.exerciseId !== e.exerciseId || hasCalibrationRow([e]) || touchedInDraft(e, old)) return e;
    const { superset: _planned, ...plan } = f;
    void _planned;
    // The rest may be a choice from this training, which the plan does not know yet.
    return { ...plan, restSec: e.restSec, ...(e.superset ? { superset: e.superset } : {}) };
  });
}

export function startSuperset(workout: readonly WorkoutExercise[], pair: SupersetPair, plan: PlanInPairs): WorkoutExercise[] {
  const linked = withPairs(workout, [...pairsOf(workout), pair]);
  return replanned(linked, plan(pairsOf(workout)), plan(pairsOf(linked)));
}

export function stopSuperset(workout: readonly WorkoutExercise[], slot: string, planOrder: readonly string[], plan: PlanInPairs): WorkoutExercise[] {
  const loose = unpaired(workout, slot, planOrder);
  return replanned(loose, plan(pairsOf(workout)), plan(pairsOf(loose)));
}
