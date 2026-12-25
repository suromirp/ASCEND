// The target and the ceiling per muscle for your strength goal, for both Slim and Vast. Apart from forgeSlim.ts so
// focusPlan.ts can read them without a circular import.

import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import { BUDGET_ADVICE, TARGET_MUSCLES, focusTargets, legsForRunLoad, referenceTargets, type Budget, type MuscleMode } from '../muscles/muscleBudget';
import type { StrengthAim } from './strengthSettings/strengthChoices';

// "Sterk voor de berg", in sets per week. The glutes also work in the leg exercises. The rear delts, biceps and triceps
// get half of the sets of rowing and pressing on top. The upper back stays at 6 for posture under the backpack. Lower
// back and hip flexors have no target of their own.
const RUN_HILLS: Partial<Record<MuscleGroup, number>> = {
  quadriceps: BUDGET_ADVICE.kracht, hamstrings: BUDGET_ADVICE.kracht, glutes: BUDGET_ADVICE.kracht, calves: 6,
  chest: 6, lats: 6, upper_back: 6, side_delts: 6,
  rear_delts: BUDGET_ADVICE.onderhoud, biceps: BUDGET_ADVICE.onderhoud, triceps: BUDGET_ADVICE.onderhoud,
  tibialis: 2, core: 2,
};

// The ceiling per muscle for "Sterk voor de berg". The back goes to 15 because it carries the backpack; only a block
// with levels gets there. Shoulders stop at 9, the most that Meer gives them. A muscle that is not listed has no
// target and gets 0. Focus may raise a target but never above this ceiling.
const RUN_HILLS_MAX: Partial<Record<MuscleGroup, number>> = {
  quadriceps: 10, hamstrings: 10, glutes: 10, calves: 10,
  lats: 15, upper_back: 15, side_delts: 9, rear_delts: 9, chest: 6, biceps: 6, triceps: 6,
  tibialis: 4, core: 4,
};
export function slimMaxima(aim: StrengthAim): Budget {
  const out = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
  for (const m of MUSCLE_GROUPS) {
    if (aim === 'lopen_bergen') out[m] = RUN_HILLS_MAX[m] ?? 0;
    else if (TARGET_MUSCLES.includes(m)) out[m] = aim === 'hypertrofie' ? BUDGET_ADVICE.groeiMax : 10;
  }
  return out;
}

export interface SlimTargetOptions {
  /** This many running or hiking days that are heavy for the legs this week (legHeavyEnduranceDays in legLoad.ts). */
  legHeavyDays?: number;
  /** The focus muscles of the active strategy, when the focus already holds. */
  focus?: readonly MuscleGroup[];
}

/**
 * The target per muscle for your goal, then in this order:
 * - focus: the chosen muscles times 1.5, limited by slimMaxima;
 * - heavy leg days: from three of them quadriceps, hamstrings and glutes go to at most 6, also when they are in
 *   focus, because recovery of the legs goes first.
 */
export function slimTargets(aim: StrengthAim, opts: SlimTargetOptions = {}): Budget {
  let base: Budget;
  if (aim === 'hypertrofie') base = referenceTargets();
  else if (aim === 'lopen_bergen') base = referenceTargets(RUN_HILLS);
  else if (aim === 'fitheid') base = referenceTargets(Object.fromEntries(TARGET_MUSCLES.map((m) => [m, BUDGET_ADVICE.groeiMin])));
  else {
    const modes: Partial<Record<MuscleGroup, MuscleMode>> = {};
    for (const m of TARGET_MUSCLES) modes[m] = 'kracht';
    base = referenceTargets(modes);
  }
  if (opts.focus && opts.focus.length > 0) {
    const max = slimMaxima(aim);
    // There is no week time to test against here, so `fits` is always true. The time limit per training shortens
    // later, and weekFromRules.ts does test against the week.
    const focused = focusTargets(base, opts.focus, () => true);
    for (const m of opts.focus) focused[m] = Math.max(base[m], Math.min(focused[m], max[m] > 0 ? max[m] : focused[m]));
    base = focused;
  }
  return legsForRunLoad(base, opts.legHeavyDays ?? 0);
}
