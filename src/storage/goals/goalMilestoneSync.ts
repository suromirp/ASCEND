// Rewrites the milestones of the GR5 goal on a device that was migrated earlier. Without this a change in
// data/defaultProgram.ts would never reach it. Every id of the earlier ladder is used again, so that no stored
// progress loses its milestone. GoalMilestoneProgress is append-only: this can add rows but never changes one.

import { migrateGr5ObjectiveData } from '../../engine/goals/goalMigration';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { PACK_MILESTONE_ID, TENT_PACK_KG, keepClearedMilestones, packMilestone, packWeightOf } from '../../engine/goals/gr5Profile';
import { GoalMilestoneProgressRepo, GoalMilestonesRepo, SessionLogsRepo, TrainingGoalsRepo, MetaRepo } from '../core/database';

/**
 * Raise this when the milestones in data/defaultProgram.ts#buildObjective() change: on the same version nothing is
 * written. goalMilestoneSync.test.ts fails when the content changed and this did not.
 */
export const GR5_MILESTONE_CONTENT_VERSION = 4;

export async function syncGr5MilestoneDefinitions(): Promise<void> {
  const version = await MetaRepo.get<number>('gr5MilestoneContentVersion');
  if (version === GR5_MILESTONE_CONTENT_VERSION) return;

  const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.id === 'obj_gr5');
  if (!goal) {
    // There is no such goal to update. goalMigration.ts writes the current milestones itself when it makes one.
    await MetaRepo.set('gr5MilestoneContentVersion', GR5_MILESTONE_CONTENT_VERSION);
    return;
  }

  const freshObjective = buildDefaultProgramData().objectives.find((o) => o.id === 'obj_gr5');
  if (!freshObjective) {
    await MetaRepo.set('gr5MilestoneContentVersion', GR5_MILESTONE_CONTENT_VERSION);
    return;
  }

  // Only the milestones are used. The goal and the progress in this output come from the example data, not from the
  // user.
  const migrated = migrateGr5ObjectiveData(freshObjective, []).milestones;
  // The pack milestone follows the pack weight of this goal, not the default.
  const packKg = packWeightOf(goal.requirements) ?? TENT_PACK_KG;
  const milestones = migrated.map((m) => (m.id === PACK_MILESTONE_ID ? { ...m, ...packMilestone(packKg) } : m));
  // First record what was reached under the old requirements, and only then overwrite them.
  const [before, progress, logs] = await Promise.all([GoalMilestonesRepo.byGoal(goal.id), GoalMilestoneProgressRepo.byGoal(goal.id), SessionLogsRepo.getAll()]);
  for (const row of keepClearedMilestones(before, milestones, progress, logs)) await GoalMilestoneProgressRepo.addOnce(row);
  for (const m of milestones) await GoalMilestonesRepo.put(m);
  // Only the old default English name becomes Dutch. A name you chose yourself stays.
  if (goal.name === 'GR5 / ALPINE READINESS') await TrainingGoalsRepo.put({ ...goal, name: freshObjective.name });

  await MetaRepo.set('gr5MilestoneContentVersion', GR5_MILESTONE_CONTENT_VERSION);
}
