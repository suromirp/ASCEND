// Where the share of your body weight in an exercise comes from (`Exercise.bodyweightFraction`), as a short line for
// the sheet in Forge. Every number is an estimate or a measurement of others, never your own. Left out on purpose:
// holds and balance (the moment around the shoulder counts, not a weight), exercises without load, and the handstand
// and pike push-ups, for which no measurement was found.

const PUSH_UP = 'Gemeten bij push-ups (Wurm en Ebben, 2010)';
const WHOLE = 'Je hele lichaam beweegt mee';
const PARTS = 'Berekend uit het gewicht van je lichaamsdelen (de Leva, 1996)';

/** For exercises that have no share in data/exercises.ts. */
export const EXTRA_FRACTION: ReadonlyMap<string, number> = new Map([
  ['hanging-leg-raise', 0.5],
  ['chest-to-bar-pull-up', 1],
  ['straight-bar-dip', 1],
  ['negative-muscle-up', 1],
  ['muscle-up', 1],
  ['pistol-squat', 0.9],
  ['box-pistol-squat', 0.9],
  ['skater-squat', 0.9],
]);

const SOURCE = new Map<string, string>([
  ['push-up', PUSH_UP], ['incline-push-up', PUSH_UP], ['decline-push-up', PUSH_UP], ['knee-push-up', PUSH_UP], ['incline-push-up-high', PUSH_UP],
  ['diamond-push-up', 'Schatting: zoals een gewone push-up'], ['archer-push-up', 'Schatting: zoals een gewone push-up'],
  ['dip', WHOLE], ['negative-dip', WHOLE], ['weighted-dip', WHOLE], ['straight-bar-dip', WHOLE],
  ['pull-up', WHOLE], ['chin-up', WHOLE], ['assisted-pull-up', WHOLE], ['negative-chin-up', WHOLE], ['weighted-pull-up', WHOLE], ['scapular-pull-up', WHOLE],
  ['chest-to-bar-pull-up', WHOLE], ['negative-muscle-up', WHOLE], ['muscle-up', WHOLE],
  ['hanging-leg-raise', 'Schatting: je benen en heupen bewegen mee'],
  ['pistol-squat', PARTS], ['box-pistol-squat', PARTS], ['skater-squat', PARTS],
  ['glute-bridge', 'Schatting, de berekening uit je lichaamsdelen geeft minder'],
  ['inverted-row', 'Schatting uit de hoek van je lichaam'],
  ['barbell-row', 'Schatting: je romp hangt mee'], ['bent-over-barbell-high-row', 'Schatting: je romp hangt mee'],
]);

/** Everything not listed above is an estimate. */
export function shareSource(id: string): string {
  return SOURCE.get(id) ?? 'Schatting uit de lichaamsdelen die meebewegen';
}
