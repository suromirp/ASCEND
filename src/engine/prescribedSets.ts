// ASCEND: werksets van een voorschrift tellen en er één afhalen. Los van forgeTimeCap.ts en muscleBudget.ts, zodat
// die twee elkaar niet meer in een kring importeren (Warden ronde 8). Puur.

import type { ExercisePrescription } from '../models/training';

// De werksets van een voorschrift. Een voorschrift kent alleen werksets: de opwarmsets maakt Forge er
// zelf bij, en wat er gelogd wordt telt via isWorkSet.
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
