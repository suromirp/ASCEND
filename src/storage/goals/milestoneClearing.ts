// Records the moment a log clears the current milestone of a goal. The rows are append-only. Progress and logs are
// read from the database at the moment of writing and never taken from React state: when several sessions are saved
// in a row, an older copy would call the same milestone the current one and write it twice.

import { GoalMilestoneProgressRepo, GoalMilestonesRepo, SessionLogsRepo, TrainingGoalsRepo, milestoneProgressId } from '../core/database';
import { computeGoalProgress, requirementAutoSatisfied } from '../../engine/forge/program/progression';
import type { SessionLog } from '../../models/training';

export interface ClearedMilestones {
  /**
   * The title of the milestone this log cleared, the last one when several goals had one. Undefined when it cleared
   * none.
   */
  title?: string;
  /** The GoalMilestoneProgress rows written for it. */
  progressIds: string[];
}

/** Returns the title of the cleared milestone, as in ClearedMilestones. */
export async function recordClearedMilestones(log: SessionLog): Promise<string | undefined> {
  return (await recordClearedMilestonesDetailed(log)).title;
}

/**
 * Also returns which rows it wrote, so that putting the hand-made numbers back can take exactly those away again
 * (watchAlign.ts). `previous` is the log before the numbers of the watch took over: what it already met is no new
 * clearing.
 */
export async function recordClearedMilestonesDetailed(log: SessionLog, previous?: SessionLog): Promise<ClearedMilestones> {
  const [goals, milestones, progress, logs] = await Promise.all([
    TrainingGoalsRepo.getAll(),
    GoalMilestonesRepo.getAll(),
    GoalMilestoneProgressRepo.getAll(),
    SessionLogsRepo.getAll(),
  ]);
  // The log itself is already stored, but the ladder is judged on what came before it.
  const before = logs.filter((l) => l.id !== log.id);
  const written = new Set(progress.map((p) => p.milestoneId));
  let clearedTitle: string | undefined;
  const progressIds: string[] = [];
  for (const goal of goals) {
    const forGoal = milestones.filter((m) => m.goalId === goal.id);
    if (forGoal.length === 0) continue;
    const current = computeGoalProgress(goal.id, goal.name, forGoal, progress, before).currentMilestone;
    if (!current || written.has(current.definition.id)) continue;
    if (!requirementAutoSatisfied(current.definition.requirement, [log])) continue;
    if (previous && requirementAutoSatisfied(current.definition.requirement, [previous])) continue;
    // A fixed id and a check in the same transaction: a second writer that read the ladder before this row was there
    // writes nothing.
    const id = milestoneProgressId(goal.id, current.definition.id);
    written.add(current.definition.id);
    const added = await GoalMilestoneProgressRepo.addOnce({
      id,
      goalId: goal.id,
      milestoneId: current.definition.id,
      clearedDate: log.completedDate,
      sourceSessionLogId: log.id,
    });
    if (!added) continue;
    progressIds.push(id);
    clearedTitle = current.definition.title;
  }
  return { title: clearedTitle, progressIds };
}
