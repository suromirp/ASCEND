// The goal with the milestones goes through the calculation for a trek in huts, with two days in a row as the cap.
// The calculation itself, and why it is an average capped at 100%, stands in goalReadiness.ts.

import type { GoalRequirement } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { changeLabel, computeGoalReadiness, COMPARE_DAYS, type GoalReadiness, type MeterPart } from './goalReadiness';

/** How many days in a row you practise at home for a trek in huts. */
export const HOME_DAYS_IN_ROW = 2;
export { changeLabel, COMPARE_DAYS };

/** What the card shows: the result of a goal with meters of any kind. */
export interface ShownReadiness {
  percent: number;
  meters: { key: string; label: string; parts: MeterPart[]; share: number; text: string; why: string }[];
  weakest?: { key: string; label: string };
  sentence: string;
  weakestSentence?: string;
  change?: number;
}

const GR5_NAMING = { the: 'de tocht', your: 'je tocht' };

/** The one calculation for the goal with the milestones. */
export function computeMainGoalReadiness(requirements: GoalRequirement[], logs: SessionLog[], today: string): GoalReadiness {
  return computeGoalReadiness({ kind: 'trek_hut', requirements }, logs, today, { naming: GR5_NAMING, homeDays: HOME_DAYS_IN_ROW });
}
