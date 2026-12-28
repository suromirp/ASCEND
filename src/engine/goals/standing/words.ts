// How "Je stand" writes a time, a distance and a day. Pure.

import { standingText } from '../../../text/standing';
import { addDays, formatWeekdayDayMonthNL, weekdayLongNL, daysBetween, formatDayMonthNL } from '../../../utils/dates';

export const clock = (minutes: number): string => `${Math.floor(Math.round(minutes) / 60)}:${String(Math.round(minutes) % 60).padStart(2, '0')}`;

/** "50 min", and "1:15 uur" from an hour on. */
export const timeText = (minutes: number): string => (minutes < 60 ? standingText.minutes(Math.round(minutes)) : standingText.hours(clock(minutes)));

/** "Gisteren", a weekday within the week, or only the date: for behind "Ziek sinds". */
export const sinceDay = (day: string, today: string): string => (daysBetween(day, today) < 7 ? pastDay(day, today) : formatDayMonthNL(day));

/** A day behind you: "gisteren", a weekday within the week, or "op" with the date. */
export function pastDay(day: string, today: string): string {
  const ago = daysBetween(day, today);
  if (ago <= 0) return standingText.day.today;
  if (ago === 1) return standingText.day.yesterday;
  return ago < 7 ? weekdayLongNL(day) : standingText.day.on(formatDayMonthNL(day));
}

export const comingDay = (day: string, today: string): string =>
  (day === today ? standingText.day.today : day === addDays(today, 1) ? standingText.day.tomorrow : formatWeekdayDayMonthNL(day));

/** The same, as the moment something happens: "morgen", or "op" with the date. */
export const onComingDay = (day: string, today: string): string => {
  const said = comingDay(day, today);
  return day <= addDays(today, 1) ? said : standingText.day.on(said);
};
