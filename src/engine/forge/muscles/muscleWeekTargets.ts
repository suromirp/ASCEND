// The weekly target per muscle in one place, for the wizard, Forge and Week per spier. A new rule for the weekly
// target belongs here and nowhere else. A block with levels goes through focusPlan; any other through the target of
// your goal with the old focus muscles. The build-up of a new block then caps the target, also below the minimum of
// 4.

import type { MuscleGroup } from '../../../models/exercise';
import { slimMaxima, slimTargets } from '../program/aimBudget';
import { focusPlan, type FocusPlan, type FocusPlanInput } from '../program/focusPlan';
import { focusTargets, legsForRunLoad, type Budget } from './muscleBudget';
import type { StrengthAim } from '../program/strengthSettings/strengthChoices';

export interface MuscleWeekTargetsInput {
  aim: StrengthAim;
  /** The heavy leg days of running or mountains in the week. */
  legHeavyDays: number;
  /** A block with levels: the input of focusPlan, with the kinds of day in the week. */
  plan?: FocusPlanInput;
  /** Without levels: the old focus muscles. */
  focus?: readonly MuscleGroup[];
  /** Does this target fit in the week? Without it everything fits. */
  fits?: (targets: Budget) => boolean;
  /**
   * The build-up of this week: a ceiling per muscle of the block. A muscle at 0 or without a value keeps its target.
   */
  ramp?: { targets: Budget; ratio: Budget };
}

export interface MuscleWeekTargets {
  targets: Budget;
  /** Only for a block with levels. */
  plan?: FocusPlan;
}

export function muscleWeekTargets(input: MuscleWeekTargetsInput): MuscleWeekTargets {
  const out = weekTargets(input);
  return input.ramp ? { ...out, targets: withRamp(out.targets, input.ramp) } : out;
}

// Only for muscles that the build-up knows (a ratio below 1).
function withRamp(targets: Budget, ramp: { targets: Budget; ratio: Budget }): Budget {
  const next = { ...targets };
  for (const m of Object.keys(next) as MuscleGroup[]) {
    if (ramp.ratio[m] < 1) next[m] = Math.min(next[m], ramp.targets[m]);
  }
  return next;
}

function weekTargets(input: MuscleWeekTargetsInput): MuscleWeekTargets {
  if (input.plan) {
    const plan = focusPlan(input.plan);
    return { targets: plan.targets, plan };
  }
  const r = input.legHeavyDays;
  const base = slimTargets(input.aim, { legHeavyDays: r });
  const focus = input.focus ?? [];
  if (focus.length === 0) return { targets: base };
  const max = slimMaxima(input.aim);
  const fits = input.fits ?? (() => true);
  // The focus muscles stay within their maximum; a helper muscle without a maximum keeps what the focus gave. The
  // rule for heavy leg days comes last, so focus cannot raise the legs in a heavy running week.
  const capFocus = (t: Budget): Budget => {
    const c = { ...t };
    for (const m of focus) if (max[m] > 0) c[m] = Math.min(c[m], max[m]);
    return legsForRunLoad(c, r);
  };
  return { targets: capFocus(focusTargets(base, focus, (t) => fits(capFocus(t)))) };
}
