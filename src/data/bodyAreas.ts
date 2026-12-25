// The default choices for muscle groups and painful spots. The stored fields are plain text, so a value outside these
// lists is allowed and needs no change of the model.

export const MUSCLE_GROUP_OPTIONS = [
  'Borst', 'Rug', 'Schouders', 'Armen', 'Benen', 'Romp', 'Onderrug', 'Nek',
] as const;

export const BODY_PART_OPTIONS = [
  'Knie', 'Enkel', 'Heup', 'Onderrug', 'Bovenrug', 'Schouder', 'Elleboog', 'Pols',
  'Nek', 'Hamstring', 'Kuit', 'Voet', 'Achillespees', 'Quadriceps', 'Scheen',
  // These complete the figure on Lichaam: every spot of data/bodySpots.ts has its name in this list.
  'Borst', 'Buik', 'Bil', 'Onderarm',
] as const;

/** After a run or a hike: the spots that usually speak up first. */
export const PAIN_AREA_OPTIONS = [
  'Knie', 'Scheen', 'Kuit', 'Achillespees', 'Enkel', 'Voet', 'Heup of lies', 'Hamstring', 'Onderrug',
  // For after strength training.
  'Schouder', 'Elleboog', 'Pols', 'Nek', 'Bovenrug',
] as const;

/**
 * "Core" is now called "Romp". An older backup can still hold "Core", so readers go through here and the stored list
 * stays as it is.
 */
export function readMuscleGroupLabel(value: string): string {
  return value.trim().toLowerCase() === 'core' ? 'Romp' : value;
}
