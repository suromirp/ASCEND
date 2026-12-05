// ASCEND — shared body-area vocabularies for chip/dropdown pickers.
//
// Both lists back plain string[]/string fields that are deliberately NOT
// closed union types (StrengthProgramStrategy.musclePriorities/
// muscleMaintenance, models/injury.ts's InjuryNote.bodyPart) — the model
// never needs a change to record a value outside this list. This file only
// gives the UI a fast, typo-proof default menu; every picker built on it
// still allows free text for anything not listed here.

export const MUSCLE_GROUP_OPTIONS = [
  'Borst', 'Rug', 'Schouders', 'Armen', 'Benen', 'Romp', 'Onderrug', 'Nek',
] as const;

export const BODY_PART_OPTIONS = [
  'Knie', 'Enkel', 'Heup', 'Onderrug', 'Bovenrug', 'Schouder', 'Elleboog', 'Pols',
  'Nek', 'Hamstring', 'Kuit', 'Voet', 'Achillespees', 'Quadriceps', 'Scheen',
  // Erbij voor het figuur op Lichaam (data/bodySpots.ts): elke plek op het figuur heeft hier een naam.
  'Borst', 'Buik', 'Bil', 'Onderarm',
] as const;

// After a run or a hike: the spots that usually speak up first.
export const PAIN_AREA_OPTIONS = [
  'Knie', 'Scheen', 'Kuit', 'Achillespees', 'Enkel', 'Voet', 'Heup of lies', 'Hamstring', 'Onderrug',
  // Bovenlichaam (I-243): een schouder of pols na kracht.
  'Schouder', 'Elleboog', 'Pols', 'Nek', 'Bovenrug',
] as const;

// I-317: het label "Core" heet nu "Romp". Een opgeslagen keuze uit een oudere back-up kan nog "Core" zeggen;
// lezers gaan hierdoor, zodat die waarde blijft werken zonder de opgeslagen lijst om te schrijven.
export function readMuscleGroupLabel(value: string): string {
  return value.trim().toLowerCase() === 'core' ? 'Romp' : value;
}
