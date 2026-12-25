// Divides the weeks by who may change them. This week and the next are committed: they change through a proposal,
// never silently. From two weeks ahead is the forecast, where the planning may adjust by itself with a notice. This
// file only draws the border; it does not decide which change belongs where.

import { addDays, mondayOfWeek } from '../../utils/dates';

export type HorizonZone = 'locked' | 'committed' | 'forecast';

/** `weekStartDate` must be a Monday. */
export function resolveHorizonZone(weekStartDate: string, asOf: string): HorizonZone {
  const currentWeekStart = mondayOfWeek(asOf);
  if (weekStartDate < currentWeekStart) return 'locked';
  const nextWeekStart = addDays(currentWeekStart, 7);
  if (weekStartDate === currentWeekStart || weekStartDate === nextWeekStart) return 'committed';
  return 'forecast';
}

/** The Mondays of this week and the next. */
export function committedWeekStartDates(asOf: string): string[] {
  const currentWeekStart = mondayOfWeek(asOf);
  return [currentWeekStart, addDays(currentWeekStart, 7)];
}

/** Which of those two weeks an offer covers. */
export type CommittedWeeks = 'both' | 'this' | 'next';

export function committedWeeksOf(mondays: readonly string[], asOf: string): CommittedWeeks {
  const [current, next] = committedWeekStartDates(asOf).map((w) => mondays.includes(w));
  return current === next ? 'both' : current ? 'this' : 'next';
}

export function isDateInCommittedRange(dateIso: string, asOf: string): boolean {
  return resolveHorizonZone(mondayOfWeek(dateIso), asOf) === 'committed';
}

export function isDateInForecastRange(dateIso: string, asOf: string): boolean {
  return resolveHorizonZone(mondayOfWeek(dateIso), asOf) === 'forecast';
}
