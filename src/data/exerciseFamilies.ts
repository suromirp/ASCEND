// Which exercises are the same movement: the same joints, direction and angle. Within a family one exercise is a real
// replacement of another; a nuance is a trait that makes it slightly different.

export type Nuance =
  | 'pause' | 'wide' | 'close' | 'low' | 'front' | 'light' | 'single' | 'underhand' | 'preacher' | 'floor' | 'step'
  | 'walking' | 'elevated' | 'feet' | 'trap' | 'sumo' | 'quad' | 'hinged' | 'legs' | 'negative' | 'lying' | 'frog' | 'y' | 'added';

// One line per family: an id, or [id, ...nuances].
const FAMILIES: Record<string, (string | [string, ...Nuance[]])[]> = {
  squat: ['back-squat', ['front-squat', 'front'], ['goblet-squat', 'front', 'light'], 'hack-squat', ['pause-back-squat', 'pause']],
  leg_press: ['leg-press', 'leg-press-plates', ['leg-press-quad-biased', 'quad']],
  knee_extension: ['leg-extension', 'reverse-nordic-curl'],
  quad_bodyweight: ['spanish-squat', 'eccentric-squat'],
  split_squat: ['split-squat', ['bulgarian-split-squat', 'elevated'], ['reverse-lunge', 'step'], ['walking-lunge', 'step', 'walking']],
  step_up: ['step-up', 'step-up-pack'],
  step_down: ['step-down', 'step-down-pack'],
  deadlift: ['deadlift', ['trap-bar-deadlift', 'trap'], ['sumo-deadlift', 'sumo']],
  hip_hinge: ['romanian-deadlift', 'dumbbell-rdl', ['single-leg-rdl', 'single']],
  back_extension: ['back-extension', 'weighted-roman-chair-back-extension', 'weighted-ghd-hip-hinge', ['superman', 'light']],
  hip_thrust: ['hip-thrust', ['barbell-glute-bridge', 'floor'], ['dumbbell-glute-bridge', 'floor'], ['glute-bridge', 'floor'], ['dumbbell-frog-pump', 'floor', 'frog']],
  knee_flexion: ['seated-leg-curl', ['lying-leg-curl', 'lying'], ['seated-single-leg-curl', 'single'], ['nordic-curl', 'negative'], 'glute-ham-raise'],
  calf_straight: ['standing-calf-raise', 'leg-press-calf-raise', 'calf-raise-plates', 'bodyweight-calf-raise', ['single-leg-calf-raise', 'single']],
  calf_bent: ['seated-calf-raise'],
  tibialis: ['tibialis-raise', 'tibialis-raise-loaded'],
  balance: ['single-leg-stance', 'single-leg-stance-eyes-closed', 'single-leg-stance-cushion', 'star-excursion-reach'],
  hip_abduction: ['hip-abduction-machine', 'cable-hip-abduction', 'hip-abduction-band', ['lateral-band-walk', 'walking'], 'side-lying-hip-abduction'],
  hip_adduction: ['hip-adduction-machine', 'copenhagen-plank'],
  anti_extension: ['plank', 'dead-bug', 'ab-wheel-rollout', 'barbell-rollout'],
  trunk_flexion: ['hanging-leg-raise', 'cable-crunch', 'decline-weighted-sit-up'],
  anti_rotation: ['pallof-press', 'horizontal-cable-chop', 'machine-torso-rotation'],
  side_plank: ['side-plank'],
  carry: ['farmers-carry'],
  flat_press: ['bench-press', 'dumbbell-bench-press', 'machine-chest-press', 'machine-chest-press-plates', 'vertical-chest-press-plates', ['wide-grip-bench-press', 'wide'], ['pause-dumbbell-bench-press', 'pause'], ['close-grip-bench-press', 'close']],
  incline_press: ['incline-bench-press', 'incline-dumbbell-press', ['low-incline-barbell-press', 'low'], ['low-incline-dumbbell-press', 'low']],
  dip: ['dip', ['negative-dip', 'negative'], ['weighted-dip', 'added']],
  support_hold: ['support-hold'],
  push_up: ['push-up', ['incline-push-up', 'light'], ['decline-push-up', 'feet'], ['knee-push-up', 'light'], ['incline-push-up-high', 'light'], ['archer-push-up', 'single']],
  close_push_up: ['diamond-push-up'],
  chest_fly: ['cable-fly', 'pec-deck-fly', ['low-incline-dumbbell-fly', 'low'], ['low-to-high-cable-fly', 'low']],
  overhead_press: ['overhead-press', 'dumbbell-shoulder-press', 'machine-shoulder-press', ['push-press', 'legs']],
  lateral_raise: ['lateral-raise', ['single-arm-cable-lateral-raise', 'single']],
  rear_delt: ['rear-delt-fly', 'face-pull', ['chest-supported-dumbbell-y-raise', 'y']],
  shrug: ['shrug', ['snatch-grip-shrug', 'wide']],
  kelso: ['kelso-shrug'],
  vertical_pull: ['pull-up', ['chin-up', 'underhand'], 'assisted-pull-up', 'lat-pulldown', ['single-arm-cable-lat-pulldown', 'single'], ['negative-chin-up', 'underhand', 'negative'], ['weighted-pull-up', 'added']],
  scapular_pull: ['scapular-pull-up'],
  hang: ['dead-hang'],
  single_leg_squat: ['assisted-pistol-squat', 'skater-squat', 'box-pistol-squat', 'pistol-squat'],
  handstand_hold: ['wall-plank-hold', 'pike-hold', 'wall-handstand-hold', 'free-handstand-hold'],
  vertical_push_up: ['pike-push-up', 'elevated-pike-push-up', 'wall-hspu-negative', 'wall-hspu'],
  l_sit: ['tuck-l-sit', 'one-leg-l-sit', 'l-sit'],
  front_lever: ['tuck-front-lever', 'advanced-tuck-front-lever', 'one-leg-front-lever', 'straddle-front-lever'],
  high_pull_up: ['chest-to-bar-pull-up'],
  straight_bar_dip: ['straight-bar-dip'],
  muscle_up: ['negative-muscle-up', 'muscle-up'],
  row: [['barbell-row', 'hinged'], ['dumbbell-row', 'single'], 'chest-supported-row', 'seated-cable-row', 'machine-row', 'machine-row-plates', 'inverted-row'],
  high_row: ['cable-high-row', 'chest-supported-dumbbell-high-row', ['bent-over-barbell-high-row', 'hinged']],
  lat_isolation: ['straight-arm-pulldown', 'dumbbell-pullover'],
  curl: ['barbell-curl', 'dumbbell-curl', ['dumbbell-preacher-curl', 'preacher'], ['machine-preacher-curl', 'preacher']],
  hammer_curl: ['hammer-curl', 'incline-hammer-curl'],
  triceps_pushdown: ['triceps-pushdown'],
  triceps_overhead: ['overhead-triceps-extension'],
};

/**
 * Steps of a ladder (data/skillLadders.ts) that Ruilen offers only within their own family and never under "Zelfde
 * spier, anders". Otherwise six push-up variants push Dips and Push-Up off the list of the bench press.
 */
export const FAMILY_ONLY: ReadonlySet<string> = new Set([
  // Balance exercises only replace each other, never a calf raise.
  'single-leg-stance', 'single-leg-stance-eyes-closed', 'single-leg-stance-cushion', 'star-excursion-reach',
  'incline-push-up', 'decline-push-up', 'knee-push-up', 'incline-push-up-high', 'diamond-push-up', 'archer-push-up',
  'negative-dip', 'weighted-dip', 'support-hold', 'weighted-pull-up', 'scapular-pull-up', 'dead-hang',
  'assisted-pistol-squat', 'skater-squat', 'box-pistol-squat', 'pistol-squat',
  'wall-plank-hold', 'pike-hold', 'wall-handstand-hold', 'free-handstand-hold',
  'pike-push-up', 'elevated-pike-push-up', 'wall-hspu-negative', 'wall-hspu',
  'tuck-l-sit', 'one-leg-l-sit', 'l-sit',
  'tuck-front-lever', 'advanced-tuck-front-lever', 'one-leg-front-lever', 'straddle-front-lever',
  'chest-to-bar-pull-up', 'straight-bar-dip', 'negative-muscle-up', 'muscle-up',
]);

/**
 * Exercises only you choose, with Ruilen or "Oefening erbij": it takes a machine that is not made for them, so no
 * proposal and no topping up brings them. Once you did one it may come back in "Andere oefeningen".
 */
export const ONLY_BY_CHOICE: ReadonlySet<string> = new Set(['calf-raise-plates']);

export const FAMILY = new Map<string, string>();
export const NUANCE = new Map<string, readonly Nuance[]>();
for (const [family, members] of Object.entries(FAMILIES)) {
  for (const m of members) {
    const [id, ...nuances] = typeof m === 'string' ? [m] : m;
    FAMILY.set(id, family);
    if (nuances.length > 0) NUANCE.set(id, nuances as Nuance[]);
  }
}
