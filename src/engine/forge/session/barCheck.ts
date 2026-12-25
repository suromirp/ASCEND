// A weight below the empty bar is not possible on a barbell exercise. Forge blocks nothing: a soft line asks whether
// it is right and the weight is stored as typed. Forge does not use such a set as your strength of today
// (`forgeReckon.ts#strengthFor`).

import { exerciseOf, type WorkoutExercise } from './forgeWorkout/workoutRow';
import type { GymProfile } from '../program/strengthSettings/gymProfile';
import { barFor } from '../program/strengthWeights';
import { formatNumberNL } from '../../../utils/number';

/**
 * The bar of this exercise when the weight of this row is below it. It is the bar of the work weight (the heaviest
 * one that is not above it), as with the plates.
 */
export function underBar(ex: WorkoutExercise, rowId: string, profile: GymProfile): number | undefined {
  if (exerciseOf(ex)?.resistance !== 'barbell') return undefined;
  const row = ex.rows.find((r) => r.id === rowId);
  const kg = row?.weightKg;
  if (kg === undefined || !(kg > 0)) return undefined;
  const top = Math.max(0, ...ex.rows.filter((r) => r.kind === 'work').map((r) => r.target.weightKg ?? r.weightKg ?? 0));
  const bar = barFor(profile, top > 0 ? top : undefined);
  return kg < bar - 1e-9 ? bar : undefined;
}

export function barNote(ex: WorkoutExercise, rowId: string, profile: GymProfile): string | undefined {
  const bar = underBar(ex, rowId, profile);
  const kg = ex.rows.find((r) => r.id === rowId)?.weightKg;
  if (bar === undefined || kg === undefined) return undefined;
  return `Lege stang is ${formatNumberNL(bar, 2)} kg. Klopt ${formatNumberNL(kg, 2)}?`;
}
