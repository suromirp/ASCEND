// What a kind of goal cannot promise (text/goals), for the three places that show it.

import { GOAL_KINDS } from '../../data/goalKinds';
import type { GoalKindId, TrainingGoal } from '../../models/goals';
import { goalsText } from '../../text/goals';
import { kindForShelter, shelterOfGoal } from '../route/trekShelter';
import type { GoalTiming } from './goalRoute';
import { effectiveGoalKind, isTrekKind } from './journeyAccess';

export interface GoalCautionText {
  text: string;
  /** Safety asks for attention; the other cautions are only about how thin the evidence is. */
  safety: boolean;
}

export function goalCautionFor(kind: GoalKindId | undefined): GoalCautionText | undefined {
  const text = kind ? goalsText.caution[kind] : undefined;
  return kind && text ? { text, safety: GOAL_KINDS[kind].cautionSafety === true } : undefined;
}

/** The kind whose caution the goal page shows. A goal that is over needs none; a trek follows where you sleep. */
export function goalPageCautionKind(goal: TrainingGoal, isMain: boolean, timing: GoalTiming): GoalKindId | undefined {
  if (goal.status === 'completed' || goal.status === 'archived' || timing.state === 'past') return undefined;
  const kind = effectiveGoalKind(goal, isMain);
  return kind && isTrekKind(kind) ? kindForShelter(shelterOfGoal(goal, isMain)) : kind;
}
