import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { TENT_PACK_KG, packMilestoneUpdate, packWeightOf, programPackGoal } from '../../engine/goals/gr5Profile';
import { GoalMilestoneProgressRepo, GoalMilestonesRepo } from './databaseRepos';

// The milestone of the full pack hike asks for the pack target of the goal, so a new target moves the requirement
// along. What was reached stays reached: this only adds a row or updates the milestone itself, and never touches a
// row that is there.
export async function syncPackMilestone(goals: TrainingGoal[], milestones: GoalMilestone[], logs: SessionLog[]): Promise<void> {
  const goal = programPackGoal(goals, milestones);
  if (!goal) return;
  const update = packMilestoneUpdate(milestones, await GoalMilestoneProgressRepo.byGoal(goal.id), logs, goal.id, packWeightOf(goal.requirements) ?? TENT_PACK_KG);
  if (!update) return;
  for (const row of update.keep) await GoalMilestoneProgressRepo.addOnce(row);
  await GoalMilestonesRepo.put(update.milestone);
}
