// The periods in the week list: one band per period per week, and the trainings on those days stay plain rows.
// `leaveDays` decides which period a day belongs to. The light days around a trek keep a label per day.

import type { LeaveKind, LeavePeriod } from '../../models/leave';
import { leaveDays, leaveName, type LeaveDay } from './leave';
import { noGymLine } from '../forge/exercises/noGymDetails';
import { formatDayMonthNL, formatWeekdayDayMonthNL, weekdayInTextNL } from '../../utils/dates';

const LEAVE_BAND_TITLE: Record<LeaveKind, string> = {
  no_training: 'Vakantie',
  no_gym: 'Zonder sportschool',
  trek: 'Tocht',
  free_days: 'Vrije dagen',
};

/** What the period means for its days, in one short line. */
export function leavePeriodLine(period: LeavePeriod): string {
  if (period.kind === 'no_training') return 'Geen training';
  if (period.kind === 'trek') return 'Wandelen met je rugzak';
  if (period.kind === 'no_gym') return noGymLine(period);
  return 'Extra tijd';
}

const QUIET_WORD: Record<LeaveKind, string> = { no_training: 'vakantie', trek: 'tochtdag', no_gym: 'vrij', free_days: 'vrij' };

export interface WeekLeaveBand {
  // Unique inside the week: the period and its first day.
  key: string;
  period: LeavePeriod;
  // The days of this week on which this period counts, unbroken and in order.
  dates: string[];
  title: string;
  // For example "Za 14 t/m wo 18", or "Za 14" for one day.
  range: string;
  // For example "sinds za 7 nov" and "loopt door tot ma 24 nov", when the period runs on outside this week.
  extent?: string;
  line: string;
  note?: string;
}

// A capital at the start, like the rows ("Ma 9"); the second day after "t/m" stays lower case.
const dayShort = (date: string, capital = false) => {
  const w = weekdayInTextNL(date);
  return `${capital ? w.charAt(0).toUpperCase() + w.slice(1) : w} ${Number(date.slice(8, 10))}`;
};

export function describeBandRange(dates: string[]): string {
  return dates.length === 1 ? dayShort(dates[0], true) : `${dayShort(dates[0], true)} t/m ${dayShort(dates[dates.length - 1])}`;
}

function bandOf(period: LeavePeriod, dates: string[]): WeekLeaveBand {
  const first = dates[0];
  const last = dates[dates.length - 1];
  const since = period.startDate < first ? `sinds ${formatWeekdayDayMonthNL(period.startDate)}` : undefined;
  const until = period.endDate > last ? `loopt door tot ${formatWeekdayDayMonthNL(period.endDate)}` : undefined;
  return {
    key: `${period.id}:${first}`,
    period,
    dates,
    // A trek has a name of its own; the other kinds are called after the kind.
    title: period.kind === 'trek' ? (period.trek?.name.trim() || LEAVE_BAND_TITLE.trek) : period.kind === 'no_gym' ? leaveName(period) : LEAVE_BAND_TITLE[period.kind],
    range: describeBandRange(dates),
    extent: [since, until].filter(Boolean).join(' · ') || undefined,
    line: leavePeriodLine(period),
    note: period.note?.trim() || undefined,
  };
}

export interface WeekLeave {
  bands: WeekLeaveBand[];
  // The band per first day.
  bandAbove: Map<string, WeekLeaveBand>;
  // Every day that falls below a band.
  inBand: Set<string>;
  // What a day without a training is called: "vakantie", "tochtdag" or "vrij".
  quietWord: Map<string, string>;
}

/**
 * `weekDates` holds the seven days of the week. Overlapping periods share the days according to `leaveDays`. When
 * that breaks a period into pieces, each piece gets a band.
 */
export function leaveWeek(weekDates: string[], periods: LeavePeriod[] | undefined): WeekLeave {
  const days = leaveDays(periods);
  const runs: { period: LeavePeriod; dates: string[] }[] = [];
  let previous: LeaveDay | undefined;
  for (const date of weekDates) {
    const day = days.get(date);
    if (day && previous && previous.period.id === day.period.id) runs[runs.length - 1].dates.push(date);
    else if (day) runs.push({ period: day.period, dates: [date] });
    previous = day;
  }
  const bands = runs.map((r) => bandOf(r.period, r.dates));
  return {
    bands,
    bandAbove: new Map(bands.map((b) => [b.dates[0], b])),
    inBand: new Set(bands.flatMap((b) => b.dates)),
    quietWord: new Map(bands.flatMap((b) => b.dates.map((d): [string, string] => [d, QUIET_WORD[b.period.kind]]))),
  };
}

/** The days of the week in groups: a period is one panel with all its days, and any other day stands alone. */
export function groupDaysByBand(days: string[], bands: WeekLeaveBand[]): { band?: WeekLeaveBand; dates: string[] }[] {
  const out: { band?: WeekLeaveBand; dates: string[] }[] = [];
  for (const d of days) {
    const band = bands.find((b) => b.dates.includes(d));
    if (band && out.length && out[out.length - 1].band === band) out[out.length - 1].dates.push(d);
    else out.push({ band, dates: [d] });
  }
  return out;
}

/**
 * A day in the panel of a period without a training or loose log is a quiet line, for example "Za 14 · vakantie".
 * Outside a period this gives nothing.
 */
export function quietWordOn(week: WeekLeave, date: string, items: number): string | undefined {
  if (!week.inBand.has(date) || items > 0) return undefined;
  return week.quietWord.get(date) ?? 'vrij';
}

/** For example "14 t/m 18 nov", "28 nov t/m 2 dec" or "14 nov". */
export function periodSpan(start: string, end: string): string {
  if (start === end) return formatDayMonthNL(start);
  const from = start.slice(5, 7) === end.slice(5, 7) ? String(Number(start.slice(8, 10))) : formatDayMonthNL(start);
  return `${from} t/m ${formatDayMonthNL(end)}`;
}
