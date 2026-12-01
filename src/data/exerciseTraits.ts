// ASCEND: kenmerken per oefening naast de spiergewichten, op oefening-id. De spiergewichten zelf staan in de
// lijsten van data/exercises.ts (primary 1, secondary 0,5, light 0,25); hier staat alleen wat de hele oefening
// raakt. Elke oefening heeft een regel, ook als die leeg is (een test bewaakt het), zodat een nieuwe oefening
// niet stil zonder kenmerken blijft. Stap 1 van docs/visie/Forge zonder vast schema.md; de keuzes per regel
// (code achter de regel) staan in docs/onderzoek/Forge spierkaart open keuzes 2026-12.md. Lengte, beenklasse,
// bewijssterkte en regio komen later (AL-6).

export interface ExerciseTraits {
  // Hoe een harde set van deze oefening meetelt in het weekvolume per spier (engine/muscleVolume.ts#weightOf).
  // 'none': een houding of vaardigheid, telt niet (AL-1); 'half': een lichte houding, telt de helft (RO-1).
  // Ontbreekt hij, dan telt de set volgens de lijsten.
  volume?: 'none' | 'half';
  // Een houding telt pas als volume vanaf zoveel seconden; een kortere poging is oefenen (RO-9). Een set zonder
  // seconden (uit een andere app) telt gewoon.
  holdFromSeconds?: number;
}

// RO-9: de bijlage noemt 10 tot 30 seconden en laat de grens open; de onderkant, zodat er zo min mogelijk wegvalt.
const HOLD_FROM_SECONDS = 10;

export const EXERCISE_TRAITS: Record<string, ExerciseTraits> = {
  'back-squat': {},
  'front-squat': {},
  'goblet-squat': {},
  'leg-press': {},
  'leg-press-plates': {},
  'hack-squat': {},
  'leg-extension': {},
  'spanish-squat': {},
  'eccentric-squat': {},
  'bulgarian-split-squat': {},
  'split-squat': {},
  'walking-lunge': {},
  'reverse-lunge': {},
  'step-up': {},
  'step-up-pack': {},
  'step-down': {},
  'step-down-pack': {},
  'deadlift': {},
  'romanian-deadlift': {},
  'trap-bar-deadlift': {},
  'dumbbell-rdl': {},
  'single-leg-rdl': {},
  'hip-thrust': {},
  'glute-bridge': {},
  'back-extension': {},
  'nordic-curl': {},
  'lying-leg-curl': {},
  'seated-leg-curl': {},
  'standing-calf-raise': {},
  'bodyweight-calf-raise': {},
  'single-leg-calf-raise': {},
  'seated-calf-raise': {},
  'tibialis-raise': {},
  'tibialis-raise-loaded': {},
  'single-leg-stance': { volume: 'none' }, // KU-4
  'single-leg-stance-eyes-closed': { volume: 'none' }, // KU-4
  'single-leg-stance-cushion': { volume: 'none' }, // KU-4
  'star-excursion-reach': { volume: 'none' }, // KU-5
  'hip-abduction-machine': {},
  'hip-abduction-band': {},
  'lateral-band-walk': {},
  'side-lying-hip-abduction': {},
  'cable-hip-abduction': {},
  'hip-adduction-machine': {},
  'copenhagen-plank': {},
  'plank': { volume: 'half' }, // RO-1
  'side-plank': {},
  'dead-bug': { volume: 'half' }, // RO-1
  'hanging-leg-raise': {},
  'cable-crunch': {},
  'machine-torso-rotation': {},
  'pallof-press': { volume: 'half' }, // RO-1
  'farmers-carry': {},
  'bench-press': {},
  'incline-bench-press': {},
  'dumbbell-bench-press': {},
  'incline-dumbbell-press': {},
  'push-up': {},
  'incline-push-up': {},
  'decline-push-up': {},
  'knee-push-up': {},
  'incline-push-up-high': {},
  'diamond-push-up': {},
  'archer-push-up': {},
  'machine-chest-press': {},
  'machine-chest-press-plates': {},
  'vertical-chest-press-plates': {},
  'cable-fly': {},
  'dip': {},
  'negative-dip': {},
  'weighted-dip': {},
  'support-hold': { volume: 'none' }, // BO-16
  'overhead-press': {},
  'dumbbell-shoulder-press': {},
  'lateral-raise': {},
  'rear-delt-fly': {},
  'face-pull': {},
  'pull-up': {},
  'chin-up': {},
  'assisted-pull-up': {},
  'lat-pulldown': {},
  'straight-arm-pulldown': {},
  'barbell-row': {},
  'dumbbell-row': {},
  'chest-supported-row': {},
  'seated-cable-row': {},
  'cable-high-row': {},
  'inverted-row': {},
  'shrug': {},
  'barbell-curl': {},
  'dumbbell-curl': {},
  'hammer-curl': {},
  'triceps-pushdown': {},
  'overhead-triceps-extension': {},
  'low-incline-barbell-press': {},
  'low-incline-dumbbell-press': {},
  'low-incline-dumbbell-fly': {},
  'pause-dumbbell-bench-press': {},
  'wide-grip-bench-press': {},
  'close-grip-bench-press': {},
  'pec-deck-fly': {},
  'low-to-high-cable-fly': {},
  'machine-shoulder-press': {},
  'push-press': {},
  'single-arm-cable-lateral-raise': {},
  'chest-supported-dumbbell-y-raise': {},
  'chest-supported-dumbbell-high-row': {},
  'bent-over-barbell-high-row': {},
  'machine-row': {},
  'machine-row-plates': {},
  'kelso-shrug': {},
  'single-arm-cable-lat-pulldown': {},
  'dumbbell-pullover': {},
  'negative-chin-up': {},
  'weighted-pull-up': {},
  'scapular-pull-up': { volume: 'none' }, // TR-6
  'dead-hang': { volume: 'none' }, // TR-7
  'assisted-pistol-squat': {},
  'skater-squat': {},
  'box-pistol-squat': {},
  'pistol-squat': {},
  'wall-plank-hold': {},
  'pike-hold': {},
  'wall-handstand-hold': {},
  'free-handstand-hold': { volume: 'none' }, // SC-14
  'pike-push-up': {},
  'elevated-pike-push-up': {},
  'wall-hspu-negative': {},
  'wall-hspu': {},
  'tuck-l-sit': { holdFromSeconds: HOLD_FROM_SECONDS }, // RO-9
  'one-leg-l-sit': { holdFromSeconds: HOLD_FROM_SECONDS }, // RO-9
  'l-sit': { holdFromSeconds: HOLD_FROM_SECONDS }, // RO-9
  'tuck-front-lever': { holdFromSeconds: HOLD_FROM_SECONDS }, // RO-9
  'advanced-tuck-front-lever': { holdFromSeconds: HOLD_FROM_SECONDS }, // RO-9
  'one-leg-front-lever': { holdFromSeconds: HOLD_FROM_SECONDS }, // RO-9
  'straddle-front-lever': { holdFromSeconds: HOLD_FROM_SECONDS }, // RO-9
  'chest-to-bar-pull-up': {},
  'straight-bar-dip': {},
  'negative-muscle-up': {},
  'muscle-up': {},
  'dumbbell-preacher-curl': {},
  'machine-preacher-curl': {},
  'incline-hammer-curl': {},
  'sumo-deadlift': {},
  'pause-back-squat': {},
  'leg-press-quad-biased': {},
  'leg-press-calf-raise': {},
  'seated-single-leg-curl': {},
  'weighted-roman-chair-back-extension': {},
  'weighted-ghd-hip-hinge': {},
  'glute-ham-raise': {},
  'reverse-nordic-curl': {},
  'dumbbell-glute-bridge': {},
  'dumbbell-frog-pump': {},
  'barbell-glute-bridge': {},
  'superman': {},
  'snatch-grip-shrug': {},
  'decline-weighted-sit-up': {},
  'horizontal-cable-chop': {},
  'ab-wheel-rollout': {},
  'barbell-rollout': {},
};

const NO_TRAITS: ExerciseTraits = {};

export const traitsOf = (id: string): ExerciseTraits => EXERCISE_TRAITS[id] ?? NO_TRAITS;
