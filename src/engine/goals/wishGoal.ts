// A wish is a goal without a date, and a wish does not steer the planning. This is the only place with that rule: the
// planning reads `steeringGoals` and never tests for the status `paused` itself. "Fit blijven" and "Sterker worden"
// are no wish, because they have no date by nature. The goal itself does not change: a wish stays in the list with
// its name and its text.

import type { TrainingGoal } from '../../models/goals';

/** `wait` (the advice): a wish does not steer the planning. `steer`: it does. */
export type GoalWithoutDate = 'wait' | 'steer';
const GOAL_WITHOUT_DATE_ADVICE: GoalWithoutDate = 'wait';

export function resolveGoalWithoutDate(raw: unknown): GoalWithoutDate {
  return raw === 'steer' ? 'steer' : GOAL_WITHOUT_DATE_ADVICE;
}

export const WISH_LINE = 'Nog geen datum. Je planning volgt hem pas met een datum.';

export const WISH_ADD_LINE = 'Zonder datum verandert je planning niet.';

/** A goal without a kind is an old trek, so it can be a wish. */
export function isWish(goal: Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>): boolean {
  return goal.status === 'paused' && !goal.targetDate && goal.kind !== 'fit' && goal.kind !== 'stronger';
}

/**
 * Every goal except a wish, unless the setting says that a wish counts too. A list with only wishes comes out empty
 * and so counts as having no goal.
 */
export function steeringGoals<G extends Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>>(
  goals: readonly G[],
  settings?: { goalWithoutDate?: unknown },
): G[] {
  if (resolveGoalWithoutDate(settings?.goalWithoutDate) === 'steer') return [...goals];
  return goals.filter((g) => !isWish(g));
}

/** The proposal for the waves then says so in one sentence. */
export function hasIdleWish(goals: readonly Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>[], settings?: { goalWithoutDate?: unknown }): boolean {
  return steeringGoals(goals, settings).length < goals.length;
}

/**
 * An existing profile keeps its plan: the first time the planning reads a plan without this setting, the setting is
 * fixed. With a wish in the list it becomes `steer`, so that nothing changes silently; otherwise the advice.
 * `undefined` means there is nothing to do.
 */
export function pinGoalWithoutDate(goals: readonly Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>[], settings: { goalWithoutDate?: unknown }, hasPlan: boolean): GoalWithoutDate | undefined {
  if (!hasPlan || settings.goalWithoutDate !== undefined) return undefined;
  return goals.some(isWish) ? 'steer' : GOAL_WITHOUT_DATE_ADVICE;
}
