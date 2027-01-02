// Which week a day lies in, in words: this week, next week, or the week of its Monday.

import { weekText } from '../../text/week';
import { addDays, formatWeekdayDayMonthNL, mondayOfWeek } from '../../utils/dates';

/** `group` stands above a list of days, `in` inside a sentence. */
export function weekName(date: string, today: string, form: 'group' | 'in'): string {
  const text = weekText.moved[form];
  const monday = mondayOfWeek(date);
  if (monday === mondayOfWeek(today)) return text.now;
  return monday === addDays(mondayOfWeek(today), 7) ? text.next : text.of(formatWeekdayDayMonthNL(monday));
}

/** The name of the new week, only when the training changes week. */
export function newWeekName(from: string, to: string, today: string): string | undefined {
  return mondayOfWeek(from) === mondayOfWeek(to) ? undefined : weekName(to, today, 'in');
}
