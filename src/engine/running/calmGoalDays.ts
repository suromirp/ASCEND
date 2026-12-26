// Your Akkoord on the calm days around a race or a trek, and the longest run toward a race of up to 10 km. A plan from
// before these rules keeps its trainings until then (AppSettings.calmGoalDays): on a goal proposal, or on the offer of
// calmGoalDaysOffer.ts. The days themselves: easeGoalDays.ts.
// Decision: ascend-admin/docs/decisions/2026-12-25-calm-days-around-a-goal.md. Pure.

import type { TrainingGoal } from '../../models/goals';
import { addDays } from '../../utils/dates';
import { effectivePriority, eventDays, goalDetailsOf, goalKindOf } from '../goals/goalLabels';

export const calmGoalDaysConsent = { calmGoalDays: 'agreed' as const };
export const calmGoalDaysOn = (settings: { calmGoalDays?: unknown } | undefined): boolean => settings?.calmGoalDays === 'agreed';

/** The long run toward a race of up to 10 km serves the easy base and not the distance. */
export const SHORT_RACE_KM = 10;
export const LONG_CAP_SHORT_RACE = 90;

/** The days on which the long run has that limit: up to your last race of up to 10 km ahead, and only after a longer race
 * or a trek in between. It counts from the day of the training and never from today, or the plan changes by itself on the
 * day after that longer goal. */
export function shortRaceDays(goals: readonly TrainingGoal[], mainGoalId: string | undefined, today: string): { after?: string; until: string } | undefined {
  const dated = goals.filter((g): g is TrainingGoal & { targetDate: string } => g.status === 'active' && !!g.targetDate && effectivePriority(g, mainGoalId) !== 'verkenning');
  const short = (g: TrainingGoal) => goalKindOf(g) === 'run_race' && (goalDetailsOf(g).distanceKm ?? Infinity) <= SHORT_RACE_KM;
  const until = dated.filter((g) => short(g) && g.targetDate >= today).map((g) => g.targetDate).sort().at(-1);
  const after = dated.filter((g) => !short(g)).map((g) => addDays(g.targetDate, eventDays(g) - 1)).sort().at(-1);
  if (!until || (after && after >= until)) return undefined;
  return { ...(after ? { after } : {}), until };
}
