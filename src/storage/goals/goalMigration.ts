// Runs once per device, guarded by the meta flag 'goalEngineMigrated': an Objective becomes a TrainingGoal with its
// milestones, and the marathon settings become a second goal. The old stores are emptied but not deleted, so that a
// backup from before this migration still imports (backupNormalize.ts uses the same transform). The transform itself
// is in engine/goals/goalMigration.ts.

import { migrateTrainingGoals } from '../core/migrations';
import { RoutePlanRepo } from '../route/routePlan';
import { migrateGr5ObjectiveData, buildMarathonGoal, buildDefaultStrengthProgramStrategy, convertLegacyRouteGoal } from '../../engine/goals/goalMigration';
import {
  ObjectivesRepo,
  MilestoneProgressRepo,
  TrainingGoalsRepo,
  GoalMilestonesRepo,
  GoalMilestoneProgressRepo,
  StrengthProgramStrategiesRepo,
  MetaRepo,
  ProgramsRepo,
  SettingsRepo,
  clearLegacyObjectiveStores,
} from '../core/database';
import { todayISO } from '../../utils/dates';
import { isMarathonGoal } from '../../engine/goals/mainGoal';

export async function migrateToGoalEngine(): Promise<void> {
  const migrated = await MetaRepo.get<boolean>('goalEngineMigrated');
  if (migrated) return;

  const [objectives, legacyProgress, settings] = await Promise.all([
    ObjectivesRepo.getAll(),
    MilestoneProgressRepo.getAll(),
    SettingsRepo.get(),
  ]);

  // Only the first one: the app from before this migration always had exactly one objective.
  const gr5 = objectives[0];
  if (gr5) {
    const { goal, milestones, progress } = migrateGr5ObjectiveData(gr5, legacyProgress);
    await TrainingGoalsRepo.put(goal);
    for (const m of milestones) await GoalMilestonesRepo.put(m);
    for (const p of progress) await GoalMilestoneProgressRepo.put(p);
  }

  // An earlier run that stopped before the flag was set may already have written one. Never make a second marathon
  // goal.
  const marathonGoal = buildMarathonGoal(settings.marathonRaceType, settings.marathonTargetDate, settings.marathonTargetTimeMinutes);
  const hasMarathon = (await TrainingGoalsRepo.getAll()).some((g) => isMarathonGoal(g));
  if (marathonGoal && !hasMarathon) await TrainingGoalsRepo.put(marathonGoal);

  // Only now, after the new rows are written.
  await clearLegacyObjectiveStores();

  await MetaRepo.set('goalEngineMigrated', true);
}

// Has a flag of its own: where 'goalEngineMigrated' is already true, the default would otherwise never be made.
export async function migrateStrengthProgramDefault(): Promise<void> {
  const migrated = await MetaRepo.get<boolean>('strengthProgramDefaultSeeded');
  if (migrated) return;

  // A device that has not been asked anything yet has no strength block either. The first plan makes it, or not when
  // you train without strength, and sets the flag itself. So no flag is set here.
  if ((await ProgramsRepo.getAll()).length === 0) return;

  const existing = await StrengthProgramStrategiesRepo.getAll();
  if (existing.length === 0) {
    await StrengthProgramStrategiesRepo.put(buildDefaultStrengthProgramStrategy(todayISO()));
  }

  await MetaRepo.set('strengthProgramDefaultSeeded', true);
}

// Gives goals from before TrainingGoal.execution their route shape. Runs at every start without a flag: the
// conversion is idempotent, and so it also reaches goals that arrive later through an old backup.
export async function migrateGoalRouteProfiles(): Promise<void> {
  const goals = await TrainingGoalsRepo.getAll();
  for (const goal of goals) {
    const converted = convertLegacyRouteGoal(goal);
    if (converted) await TrainingGoalsRepo.put(converted);
  }
}

// Gives goals that miss them a kind, details and a priority (migrations.ts#migrateTrainingGoals). Idempotent, writes
// only what changes, and leaves the planning as it is. The main goal is the goal with milestones. A chosen night in a
// tent or bivouac in the stage plan makes the trek one with a tent.
export async function migrateGoalKinds(): Promise<void> {
  const [goals, milestones, plan] = await Promise.all([TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(), RoutePlanRepo.get()]);
  const migrated = migrateTrainingGoals(goals, new Set(milestones.map((m) => m.goalId)), plan);
  for (let i = 0; i < goals.length; i++) {
    if (JSON.stringify(goals[i]) === JSON.stringify(migrated[i])) continue;
    // Read the goal again just before the write. When the user edited it in the meantime it is skipped, and the next
    // start tries again.
    const fresh = (await TrainingGoalsRepo.getAll()).find((g) => g.id === goals[i].id);
    if (!fresh || JSON.stringify(fresh) !== JSON.stringify(goals[i])) continue;
    await TrainingGoalsRepo.put(migrated[i]);
  }
}
