// Days and weeks without strength that you chose, or that a holiday or trek gives. Such a week is rest for strength, so
// no light week has to follow it soon.

import type { LeavePeriod } from '../../models/leave';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { resolveNoGym } from '../forge/exercises/noGymDetails';
import { dayRules } from './dayRules';

// Most of the week, so that a period from Thursday on still counts.
const MOST_OF_THE_WEEK = 4;

/** Whether strength is off on a day: a holiday, a trek, or a period in which strength lapses. */
function strengthOffOn(periods: readonly LeavePeriod[] | undefined): (date: string) => boolean {
  if (!periods?.length) return () => false;
  // The periods do not read today.
  const rules = dayRules({ today: periods[0].startDate, leave: [...periods] });
  return (date) => {
    const noGym = rules.noGymPeriod(date);
    return rules.holds(date, 'off', 'trek') || (!!noGym && resolveNoGym(noGym).strength === 'drop');
  };
}

/** The same for a training in the gym: every day without a gym is closed, also with strength at home. */
export function gymOffOn(periods: readonly LeavePeriod[] | undefined): (date: string) => boolean {
  if (!periods?.length) return () => false;
  const rules = dayRules({ today: periods[0].startDate, leave: [...periods] });
  return (date) => rules.holds(date, 'off', 'trek') || !!rules.noGymPeriod(date);
}

const weekDays = (date: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(mondayOfWeek(date), i));

/** On most days of the week of `date` strength is off. */
export function strengthFreeWeek(periods: readonly LeavePeriod[] | undefined, date: string): boolean {
  return weekDays(date).filter(strengthOffOn(periods)).length >= MOST_OF_THE_WEEK;
}

/** From `today` on no day of the week of `date` is left for strength, by the given rule. */
export function noStrengthDayLeft(periods: readonly LeavePeriod[] | undefined, date: string, today: string, offOn = strengthOffOn): boolean {
  return weekDays(date).filter((d) => d >= today).every(offOn(periods));
}
