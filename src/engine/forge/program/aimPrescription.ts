// Reps and sets per exercise from your goal, only for trainings that the rule puts together (weekFromRules.ts). Forge
// reads the text of the slot, and the plan wins over the derived range (prescribe.ts). With "Herhalingen volgen
// je doel" off the fixed texts hold and the goal only steers the number of sets; the maximum per exercise always
// holds.

import type { StrengthAim } from './strengthSettings/strengthChoices';

/** A big (compound) exercise, a small one, calves, shins, trunk, or a hold on time. */
export type RepsKind = 'groot' | 'klein' | 'kuit' | 'scheen' | 'romp' | 'houding';

export interface AimPrescription {
  /** The text of the slot: "6-10", or "45s" for a hold. */
  reps: string;
  /** At most this many sets per exercise per training. */
  maxSets: number;
}

// A hold runs on time (parseReps in workoutRow.ts reads "45s").
const HOLD = '45s';

/** At most this many sets per exercise per training. */
export const AIM_MAX_SETS: Record<StrengthAim, number> = { hypertrofie: 5, kracht: 5, lopen_bergen: 5, fitheid: 3 };

// The reps per goal and kind. For "Maximale kracht" the first big exercise of the day (the core) gets 3 to 6.
const REPS: Record<StrengthAim, Record<Exclude<RepsKind, 'houding'>, string>> = {
  hypertrofie: { groot: '6-10', klein: '10-15', kuit: '12-15', scheen: '12-15', romp: '10-15' },
  kracht: { groot: '5-8', klein: '8-12', kuit: '8-12', scheen: '12-15', romp: '8-12' },
  lopen_bergen: { groot: '8-12', klein: '8-12', kuit: '12-20', scheen: '12-15', romp: '10-15' },
  fitheid: { groot: '8-12', klein: '8-12', kuit: '8-12', scheen: '8-12', romp: '8-12' },
};
const FIRST_HEAVY = '3-6';

/** The first block of somebody who starts with strength: ACSM advises beginners 1 to 3 sets of 8 to 12 repetitions. */
export const STARTER_MAX_SETS = 3;
/** As an RPE: three repetitions in reserve, as in the light start (data/strengthStart.ts). */
export const STARTER_RPE = 7;
const STARTER_REPS = '8-12';

export function aimPrescription(aim: StrengthAim, kind: RepsKind, opts: { first?: boolean; starter?: boolean } = {}): AimPrescription {
  const maxSets = opts.starter ? Math.min(STARTER_MAX_SETS, AIM_MAX_SETS[aim]) : AIM_MAX_SETS[aim];
  if (kind === 'houding') return { reps: HOLD, maxSets };
  if (opts.starter && kind === 'groot') return { reps: STARTER_REPS, maxSets };
  if (aim === 'kracht' && kind === 'groot' && opts.first) return { reps: FIRST_HEAVY, maxSets };
  return { reps: REPS[aim][kind], maxSets };
}

/** The texts for when the setting is off. */
export function fixedReps(kind: RepsKind): string {
  if (kind === 'houding') return HOLD;
  if (kind === 'kuit' || kind === 'scheen') return '12-15';
  return kind === 'groot' ? '6-10' : '10-12';
}
