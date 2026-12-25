// The race the settings name when there is no main goal: a race has no milestones, so mainGoal() never finds it.
// Only for what a screen says; the planner reads the goals itself.

import type { TrainingGoal } from '../../models/goals';
import { isRaceGoal } from './goalLabels';

/** The first active running race still to come. A Verkenning only when there is no other. */
export function upcomingRaceGoal(goals: readonly TrainingGoal[], today: string): { name: string; date: string } | null {
  const ahead = goals
    .filter((g): g is TrainingGoal & { targetDate: string } => g.status === 'active' && !!g.targetDate && g.targetDate >= today && isRaceGoal(g))
    .sort((a, b) => Number(a.priority === 'verkenning') - Number(b.priority === 'verkenning') || a.targetDate.localeCompare(b.targetDate));
  return ahead[0] ? { name: ahead[0].name, date: ahead[0].targetDate } : null;
}
