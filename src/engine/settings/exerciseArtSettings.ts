// The setting "Plaatjes bij oefeningen". 'beide' is the muscle map and, where there is one, the drawing of the
// movement. 'spierkaart' is the map alone, and the drawings are not loaded. 'uit' has no pictures: the card in Forge
// and the sheet of an exercise are gone. A missing or damaged value means the advice.
export type ExerciseArtMode = 'beide' | 'spierkaart' | 'uit';
const EXERCISE_ART_MODES: ExerciseArtMode[] = ['beide', 'spierkaart', 'uit'];
const DEFAULT_EXERCISE_ART: ExerciseArtMode = 'beide';

export function resolveExerciseArt(raw: { exerciseArt?: unknown } | undefined | null): ExerciseArtMode {
  return EXERCISE_ART_MODES.find((m) => m === raw?.exerciseArt) ?? DEFAULT_EXERCISE_ART;
}

// Whether the drawing may be shown, and so loaded.
export const showsDrawing = (mode: ExerciseArtMode) => mode === 'beide';
export const showsExerciseArt = (mode: ExerciseArtMode) => mode !== 'uit';

// Whether "Lees verder" is already open when the sheet opens. A missing or damaged value means no.
export function resolveGuideOpen(raw: { guideOpen?: unknown } | undefined | null): boolean {
  return raw?.guideOpen === true;
}
