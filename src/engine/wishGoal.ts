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

// De zin onder de naam van een wens op de Ascend-tab (components/ascend/goalText.ts#wishLine).
export const WISH_LINE = 'Nog geen datum. Je planning volgt hem pas met een datum.';

// Het voorstel bij een doel zonder datum in het toevoegblad.
export const WISH_ADD_LINE = 'Zonder datum verandert je planning niet.';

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

// Staat er een wens in de lijst die de planning niet stuurt? Dan noemt het voorstel op de golven dat in een zin.
export function hasIdleWish(goals: readonly Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>[], settings?: { goalWithoutDate?: unknown }): boolean {
  return steeringGoals(goals, settings).length < goals.length;
}

// Een bestaand profiel houdt zijn plan: de eerste keer dat de planning een plan leest zonder gekozen instelling, wordt
// die vastgelegd. Staat er al een wens in de lijst, dan blijft het oude gedrag (`steer`), zodat niets stil omslaat;
// anders geldt het advies (`wait`). Een wens van later valt dus onder Wacht op een datum. `undefined`: niets te doen.
export function pinGoalWithoutDate(goals: readonly Pick<TrainingGoal, 'status' | 'kind' | 'targetDate'>[], settings: { goalWithoutDate?: unknown }, hasPlan: boolean): GoalWithoutDate | undefined {
  if (!hasPlan || settings.goalWithoutDate !== undefined) return undefined;
  return goals.some(isWish) ? 'steer' : GOAL_WITHOUT_DATE_ADVICE;
}
