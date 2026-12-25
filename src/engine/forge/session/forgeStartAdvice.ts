// For an exercise with a weight Forge knows nothing about yet: no made-up weight, but a line that says how to choose
// one yourself.

import type { Exercise } from '../../../models/exercise';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';

export const START_BAR_LINE = 'Nog geen gewicht bekend. Begin met de lege stang en voeg pas iets toe als 12 herhalingen makkelijk gaan.';
export const START_FREE_LINE = 'Nog geen gewicht bekend. Kies een gewicht waarmee je 12 herhalingen makkelijk haalt, liever te licht dan te zwaar.';

/** Only without an earlier training and without a weight in any work set. */
export function startAdvice(ex: Pick<WorkoutExercise, 'rows' | 'previous' | 'trainings' | 'timed' | 'hold'>, exercise: Exercise | undefined): string | undefined {
  if (!exercise || ex.timed || ex.hold) return undefined;
  if (exercise.resistance === 'bodyweight' || exercise.resistance === 'assisted_bodyweight') return undefined;
  if ((ex.previous?.length ?? 0) > 0 || (ex.trainings ?? 0) > 0) return undefined;
  const work = ex.rows.filter((r) => r.kind === 'work');
  if (work.length === 0 || work.some((r) => r.weightKg !== undefined || r.done)) return undefined;
  return exercise.resistance === 'barbell' ? START_BAR_LINE : START_FREE_LINE;
}
