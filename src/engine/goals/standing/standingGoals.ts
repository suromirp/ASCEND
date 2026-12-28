import type { TrainingGoal } from '../../../models/goals';
import { listedGoals, type ListedGoal } from '../goalList';
import { steeringGoals } from '../wishGoal';

/** The goals of Ascend that steer the plan, in its order. "Je stand" and the coach on Ritme speak about the first. */
export function standingGoals(goals: readonly TrainingGoal[], ladder: ReadonlySet<string>, today: string, settings: { goalWithoutDate?: unknown }): ListedGoal[] {
  const rows = listedGoals(goals, ladder, today);
  const steering = new Set(steeringGoals(rows.map((r) => r.goal), settings).map((g) => g.id));
  return rows.filter((r) => steering.has(r.goal.id));
}
