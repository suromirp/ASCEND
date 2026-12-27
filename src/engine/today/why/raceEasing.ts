import type { TrainingGoal } from '../../../models/goals';
import { addDays } from '../../../utils/dates';
import { effectivePriority, goalKindOf, goalTaperDays } from '../../goals/goalLabels';
import { mainGoal } from '../../goals/mainGoal';
import { topTaper } from '../../running/raceBuildUp';

/** The race whose last, shorter days this day lies in. A race run as a training has none. */
export function raceEasingOn(date: string, goals: readonly TrainingGoal[], milestones: readonly { goalId: string }[]): string | undefined {
  const mainId = mainGoal(goals, milestones)?.id;
  const races = goals.filter((g): g is TrainingGoal & { targetDate: string } => g.status === 'active' && goalKindOf(g) === 'run_race' && !!g.targetDate && g.targetDate > date);
  return races.map((g) => {
    const priority = effectivePriority(g, mainId);
    const days = goalTaperDays(g, priority);
    const from = priority === 'top' ? topTaper(g).easeFrom : addDays(g.targetDate, -days);
    return { race: g.targetDate, easing: days > 0 && from <= date };
  }).filter((r) => r.easing).map((r) => r.race).sort()[0];
}
