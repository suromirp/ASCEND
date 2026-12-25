import type { TrainingGoal } from '../../models/goals';

/**
 * Which goals count when looking for the main goal, the one with the milestones. 'active': only an active one
 * (planning, phases). 'live': every goal that is not archived (screens). 'activeFirst': an active one, and otherwise
 * one that is not archived (the pack weight). A goal the plan goes on past only counts for the screens.
 */
export type MainGoalScope = 'active' | 'live' | 'activeFirst';

/** Whether the plan goes on past this goal, after your Akkoord. It is still yours to close. */
export const planPassed = (g: { targetDate?: string; passedDate?: unknown }): boolean => !!g.targetDate && g.passedDate === g.targetDate;

export type Ladder = ReadonlySet<string> | readonly { goalId: string }[];

function ladderIds(milestones: Ladder): ReadonlySet<string> {
  if (Array.isArray(milestones)) return new Set((milestones as readonly { goalId: string }[]).map((m) => m.goalId));
  return milestones as ReadonlySet<string>;
}

export function mainGoal<G extends Pick<TrainingGoal, 'id' | 'status'> & Partial<Pick<TrainingGoal, 'targetDate' | 'passedDate'>>>(
  goals: readonly G[],
  milestones: Ladder,
  scope: MainGoalScope = 'active',
): G | undefined {
  const ids = ladderIds(milestones);
  const active = () => goals.find((g) => g.status === 'active' && ids.has(g.id) && !planPassed(g));
  const live = (from = goals) => from.find((g) => g.status !== 'archived' && ids.has(g.id));
  if (scope === 'active') return active();
  if (scope === 'live') return live();
  return active() ?? live(goals.filter((g) => !planPassed(g)));
}

// The oldest marathon goals carry no slot, so they are recognised by their name. Only this function compares it.
export const MARATHON_GOAL_NAME = 'Marathon';
export function isMarathonGoal(goal: Pick<TrainingGoal, 'name'> & { marathonSlot?: boolean }): boolean {
  return goal.marathonSlot === true || goal.name === MARATHON_GOAL_NAME;
}
