import { isTrekKind } from '../../engine/journeyAccess';
import type { GoalView } from './useGoalViews';
import { GOAL_CLOSING_TEXT } from '../../engine/goalClosing';
import type { TrainingGoal } from '../../models/goals';
import { WISH_LINE, isWish, resolveGoalWithoutDate } from '../../engine/wishGoal';

// Een tocht (hutten of tent) heeft de tochtmodule; de andere soorten niet.
export const isTrekGoal = isTrekKind;

// Het aantal weken tot het doel, of waar je onderweg bent, of "doorlopend" zonder datum. Een voorbij doel staat
// alleen in de lijst als het op afsluiten wacht (engine/goalList.ts, withOpenClosing).
export function whenText(view: GoalView): { text: string; tone: 'status' | 'dim' } {
  const t = view.timing;
  if (t.state === 'ahead') return { text: `${t.weeksLeft} ${t.weeksLeft === 1 ? 'week' : 'weken'}`, tone: 'status' };
  if (t.state === 'underway') return { text: `onderweg, dag ${t.day} van ${t.days}`, tone: 'status' };
  if (t.state === 'past') return { text: GOAL_CLOSING_TEXT.cardState, tone: 'dim' };
  return { text: 'doorlopend', tone: 'dim' };
}

// De zin onder de naam van een wens (engine/wishGoal.ts): hij stuurt je planning niet, tot hij een datum heeft. Met de
// instelling Doel zonder datum op Stuurt je plan al staat hij er niet.
export function wishLine(goal: Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>, settings: { goalWithoutDate?: unknown }): string | undefined {
  return isWish(goal) && resolveGoalWithoutDate(settings.goalWithoutDate) === 'wait' ? WISH_LINE : undefined;
}
