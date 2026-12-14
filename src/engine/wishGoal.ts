// ASCEND: een wens is een doel zonder datum, en een wens stuurt de planning niet
// (docs/beslissingen/2026-12-14-wens-zonder-datum-stuurt-niets.md, I-427). Dit is de enige plek waar die zoekregel
// staat; de planning leest `steeringGoals` en toetst nergens zelf op status `paused` om te sturen. Fit blijven en
// Sterker worden zijn geen wens: zij kennen geen datum en zijn zelf de richting (docs/visie/Zonder doel.md).
// Het doel zelf verandert niet: een wens blijft in de lijst, met zijn naam en zijn tekst.
// Puur: geen React, geen IndexedDB.

import type { TrainingGoal } from '../models/goals';

// Instelling Doel zonder datum: `wait` (advies) laat een wens de planning niet sturen, `steer` is het oude gedrag.
export type GoalWithoutDate = 'wait' | 'steer';
export const GOAL_WITHOUT_DATE_ADVICE: GoalWithoutDate = 'wait';

export function resolveGoalWithoutDate(raw: unknown): GoalWithoutDate {
  return raw === 'steer' ? 'steer' : GOAL_WITHOUT_DATE_ADVICE;
}

// Een wens: status gepauzeerd, geen doeldatum, soort niet Fit blijven of Sterker worden (een doel zonder soort is
// de oude tocht en dus wel een wens).
export function isWish(goal: Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>): boolean {
  return goal.status === 'paused' && !goal.targetDate && goal.kind !== 'fit' && goal.kind !== 'stronger';
}

// De doelen die de planning mogen sturen: alles behalve een wens, tenzij de instelling Stuurt je plan al zegt dat
// een wens meetelt. Een lijst met alleen wensen komt hier leeg uit en telt dus als zonder doel.
export function steeringGoals<G extends Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>>(
  goals: readonly G[],
  settings?: { goalWithoutDate?: unknown },
): G[] {
  if (resolveGoalWithoutDate(settings?.goalWithoutDate) === 'steer') return [...goals];
  return goals.filter((g) => !isWish(g));
}
