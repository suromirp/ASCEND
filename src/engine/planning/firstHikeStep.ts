// The first mountain hike that a trek brings into the plan of somebody who already trains. It is the ordinary hike of the
// plan and it can be much longer than what they did in the month before, so the proposal says so. A beginner has a
// ladder and no such step (beginnerHikes.ts). Pure.

import { goalsText } from '../../text/goals';
import { inDutch } from '../../text/language';
import { addDays, formatHoursMinutesNL } from '../../utils/dates';

export interface EnduranceDay {
  date: string;
  minutes: number;
  hike: boolean;
}

const WINDOW_DAYS = 30;
// From here on it is more than one step of 110 percent on any training.
const BIG_STEP = 1.25;

export interface FirstHikeStep {
  /** The hike that is the big step. Not always the first one. */
  date: string;
  minutes: number;
  /** The longest training in the month before it. */
  was: number;
  /** The same as a line of the plan, which is kept in Dutch. */
  line: string;
}

export const firstHikeStepText = ({ was, minutes }: Pick<FirstHikeStep, 'was' | 'minutes'>): string => goalsText.trek.bigStep(formatHoursMinutesNL(was), formatHoursMinutesNL(minutes));

/** `was` and `now` are the endurance trainings of the plan and the logs, before and after the change. */
export function firstHikeStep(was: readonly EnduranceDay[], now: readonly EnduranceDay[], today: string): FirstHikeStep | undefined {
  for (const first of now.filter((d) => d.hike && d.date >= today).sort((a, b) => a.date.localeCompare(b.date))) {
    const before = now.filter((d) => d.date < first.date && d.date >= addDays(first.date, -WINDOW_DAYS)).map((d) => d.minutes);
    if (before.length === 0 || first.minutes <= Math.max(...before) * BIG_STEP) continue;
    // Only what this change brings.
    if (was.some((d) => d.hike && d.date === first.date && d.minutes >= first.minutes)) continue;
    const step = { was: Math.max(...before), minutes: first.minutes };
    return { ...step, date: first.date, line: inDutch(() => firstHikeStepText(step)) };
  }
  return undefined;
}
