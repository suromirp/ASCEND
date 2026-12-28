// Training time per day, on or off. The budget itself always stays stored. Off is only another reading for the
// planning: every training day gets a budget that does not count (MINUTES_OFF), so code that asks whether a day has a
// budget sees the same shape. Only `dayHasRoomFor` knows the mark, and then allows a second training only when the week
// has no other free training day.

import type { DailyTimeBudget, TrainingAvailability, Weekday } from '../../models/goalEngineConfig';

const MINUTES_OFF = 100_000;

const WEEKDAY_BY_ISO: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export function isMinutesOff(budget: DailyTimeBudget | undefined): boolean {
  return !!budget && budget.preferredMinutes >= MINUTES_OFF;
}

/** A missing field means on, so old data and backups do not change. */
export function timeBudgetOn(availability: Pick<TrainingAvailability, 'dailyTimeBudgetEnabled'>): boolean {
  return availability.dailyTimeBudgetEnabled !== false;
}

/**
 * The budget as the planning reads it. `restDay` runs from 1 (Monday) to 5. When the training time is off, that day
 * gets no mark, because it is not a free day to avoid a second training with.
 */
export function effectiveTimeBudget(
  availability: Pick<TrainingAvailability, 'dailyTimeBudget' | 'dailyTimeBudgetEnabled' | 'allowedDays'>,
  restDay: number | undefined = 1,
): Partial<Record<Weekday, DailyTimeBudget>> {
  if (timeBudgetOn(availability)) return availability.dailyTimeBudget;
  const off: Partial<Record<Weekday, DailyTimeBudget>> = {};
  for (const day of availability.allowedDays) {
    if (WEEKDAY_BY_ISO[restDay - 1] === day) continue;
    off[day] = { preferredMinutes: MINUTES_OFF, softFlexMinutes: 0 };
  }
  return off;
}

/** A budget that really counts minutes. Undefined when the training time is off or the day has none. */
export function countedBudget(map: Partial<Record<Weekday, DailyTimeBudget>> | undefined, weekday: Weekday): DailyTimeBudget | undefined {
  const b = map?.[weekday];
  return isMinutesOff(b) ? undefined : b;
}

/** Whether this many minutes is more than that day has. A day without a counted budget is never too short. */
export function tooLongFor(map: Partial<Record<Weekday, DailyTimeBudget>> | undefined, weekday: Weekday, minutes: number): boolean {
  const b = countedBudget(map, weekday);
  return !!b && minutes > (b.hardMaximumMinutes ?? b.preferredMinutes + b.softFlexMinutes);
}

/** Whether any day has a real budget, for texts that ask you to set the time. */
export function hasCountedBudget(map: Partial<Record<Weekday, DailyTimeBudget>> | undefined): boolean {
  return Object.values(map ?? {}).some((b) => !isMinutesOff(b));
}

/** The whole availability object as the planning reads it. */
export function planningAvailability(availability: TrainingAvailability, restDay?: number): TrainingAvailability {
  return timeBudgetOn(availability) ? availability : { ...availability, dailyTimeBudget: effectiveTimeBudget(availability, restDay) };
}
