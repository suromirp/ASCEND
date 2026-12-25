// The one place for the sentences you read about a change to the sets. The engine gives a reason code and the
// numbers, and the text is made here: one sentence per change, at most 3, and the rest as "Nog N wijzigingen".

import type { MuscleGroup } from '../../../models/exercise';

// The muscle as you would say it, singular where possible. `many` asks for a plural verb.
const SPOKEN: Record<MuscleGroup, { name: string; many?: true }> = {
  quadriceps: { name: 'bovenbeen' },
  hamstrings: { name: 'hamstrings', many: true },
  glutes: { name: 'bil' },
  calves: { name: 'kuit' },
  tibialis: { name: 'scheen' },
  hip_abductors: { name: 'heup' },
  hip_adductors: { name: 'binnenkant dij' },
  lower_back: { name: 'onderrug' },
  core: { name: 'romp' },
  chest: { name: 'borst' },
  lats: { name: 'brede rugspier' },
  upper_back: { name: 'rug' },
  front_delts: { name: 'voorkant schouder' },
  side_delts: { name: 'schouder' },
  rear_delts: { name: 'achterkant schouder' },
  biceps: { name: 'biceps' },
  triceps: { name: 'triceps' },
  forearms: { name: 'onderarm' },
  traps: { name: 'nek' },
};

export const spokenMuscle = (m: MuscleGroup): string => SPOKEN[m].name;
export const verb = (m: MuscleGroup, one: string, many: string): string => (SPOKEN[m].many ? many : one);

/** Whole sets without a decimal, otherwise one decimal with a comma. */
export function setsText(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : String(r).replace('.', ',');
}

export type FocusGroupId = 'rug' | 'borst' | 'schouders' | 'armen' | 'benen' | 'bil' | 'kuit';
