// Separate from forgeTimeCap.ts and muscleBudget.ts, so those two do not import each other in a circle.

import type { ExercisePrescription } from '../../../models/training';

/**
 * A prescription holds only working sets: Forge adds the warm-up sets itself, and what is logged counts through
 * isWorkSet.
 */
export const prescribedSets = (slot: Pick<ExercisePrescription, 'sets' | 'setTargets'>): number =>
  Math.max(0, slot.setTargets && slot.setTargets.length > 0 ? slot.setTargets.length : slot.sets);

export const setsOf = (list: readonly ExercisePrescription[]) => list.reduce((n, s) => n + prescribedSets(s), 0);

export function withoutLastSet(slot: ExercisePrescription): ExercisePrescription {
  if (slot.setTargets && slot.setTargets.length > 0) {
    const setTargets = slot.setTargets.slice(0, -1);
    return { ...slot, setTargets, sets: setTargets.length };
  }
  return { ...slot, sets: Math.max(0, slot.sets - 1) };
}
