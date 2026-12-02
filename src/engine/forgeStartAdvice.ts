// ASCEND: een voorzichtig startadvies bij een oefening met een gewicht waar Forge nog niets van weet (I-254).
// Geen verzonnen gewicht (docs/visie/Ontwerp beginner heel licht.md, deel 3): wel een regel die zegt hoe je er zelf een kiest.
// Puur: geen React, geen IndexedDB.

import type { Exercise } from '../models/exercise';
import type { WorkoutExercise } from './forgeWorkout';

export const START_BAR_LINE = 'Nog geen gewicht bekend. Begin met de lege stang en voeg pas iets toe als 12 herhalingen makkelijk gaan.';
export const START_FREE_LINE = 'Nog geen gewicht bekend. Kies een gewicht waarmee je 12 herhalingen makkelijk haalt, liever te licht dan te zwaar.';

// Alleen bij een oefening met extern gewicht, zonder gewicht in een werkset, zonder eerdere training en zonder zelf ingetikt gewicht.
export function startAdvice(ex: Pick<WorkoutExercise, 'rows' | 'previous' | 'trainings' | 'timed' | 'hold'>, exercise: Exercise | undefined): string | undefined {
  if (!exercise || ex.timed || ex.hold) return undefined;
  if (exercise.resistance === 'bodyweight' || exercise.resistance === 'assisted_bodyweight') return undefined;
  if ((ex.previous?.length ?? 0) > 0 || (ex.trainings ?? 0) > 0) return undefined;
  const work = ex.rows.filter((r) => r.kind === 'work');
  if (work.length === 0 || work.some((r) => r.weightKg !== undefined || r.done)) return undefined;
  return exercise.resistance === 'barbell' ? START_BAR_LINE : START_FREE_LINE;
}
