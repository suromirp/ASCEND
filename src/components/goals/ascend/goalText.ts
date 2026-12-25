import { isTrekKind } from '../../../engine/goals/journeyAccess';
import type { GoalView } from './useGoalViews';
import { GOAL_CLOSING_TEXT } from '../../../engine/goals/goalClosing';
import type { TrainingGoal } from '../../../models/goals';
import { WISH_LINE, isWish, resolveGoalWithoutDate } from '../../../engine/goals/wishGoal';

export const isTrekGoal = isTrekKind;

/**
 * The weeks to the goal, where you are on the way, or "doorlopend" without a date. A past goal is only in the list
 * while it waits for closing (goalList.ts#withOpenClosing).
 */
export function whenText(view: GoalView): { text: string; tone: 'status' | 'dim' } {
  const t = view.timing;
  if (t.state === 'ahead') return { text: `${t.weeksLeft} ${t.weeksLeft === 1 ? 'week' : 'weken'}`, tone: 'status' };
  if (t.state === 'underway') return { text: `onderweg, dag ${t.day} van ${t.days}`, tone: 'status' };
  if (t.state === 'past') return { text: GOAL_CLOSING_TEXT.cardState, tone: 'dim' };
  return { text: 'doorlopend', tone: 'dim' };
}

/**
 * The sentence under a wish: it does not steer your planning until it has a date. Absent when the setting for a goal
 * without a date lets it steer already.
 */
export function wishLine(goal: Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>, settings: { goalWithoutDate?: unknown }): string | undefined {
  return isWish(goal) && resolveGoalWithoutDate(settings.goalWithoutDate) === 'wait' ? WISH_LINE : undefined;
}
