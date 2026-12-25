// Which goals give the settings of "Klaar voor je doel" something to do. A row that changes no number is not there.

import type { TrainingGoal } from '../../models/goals';
import { listedGoals } from './goalList';
import { goalDetailsOf, goalKindOf } from './goalLabels';
import { timeLimitOf } from './limitReadiness';

export interface GoalSettingUse {
  /** A running race with a target time: speed weighting, growth and the target time proposal. */
  timedRace: boolean;
  /** A strength goal: weighting and growth. */
  strength: boolean;
  /** A day hike with a time limit or an ultra with a cutoff: margin and growth. */
  limit: boolean;
}

// The goal form also reads the growth and the gap sentence before a goal is saved, so the gap sentence stays settable
// (no condition on its row) and the growth takes its advice until the first goal that uses it.
export function goalSettingUse(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string): GoalSettingUse {
  // With the goals that wait for closing: their card still shows the meters.
  const ahead = listedGoals(goals, ladderGoalIds, today, { withOpenClosing: true }).map((l) => l.goal);
  return {
    timedRace: ahead.some((g) => goalKindOf(g) === 'run_race' && !!goalDetailsOf(g).targetMinutes),
    strength: ahead.some((g) => goalKindOf(g) === 'stronger'),
    limit: ahead.some((g) => timeLimitOf(g) !== undefined),
  };
}
