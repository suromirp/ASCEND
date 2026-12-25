// The card at the top of the logbook. The logbook is what you did: no planned total and no "Gemist". It compares with
// the same days of last month, and a finished month with the whole month before. A difference is never red.

import type { SessionLog } from '../../models/training';
import { logsInRange, type PlannedById } from './logDay';
import { isRestLog } from './savedMoments';
import { addDays, formatHoursMinutesNL, monthBounds, parseISODate, shiftMonthAnchor, toISODate } from '../../utils/dates';

// From this day of the current month a comparison means something.
const COMPARE_FROM_DAY = 7;

export interface MonthTotals { minutes: number; count: number }

export interface MonthCompare {
  // The days compared with, and the difference. Absent when that says nothing.
  vs?: { from: string; to: string; whole: boolean; minutes: number; count: number; diffMinutes: number; diffCount: number };
  // True early in the current month with no log in it at all. A recovery walk is no training but it is something, so
  // then it is false.
  nothingYet: boolean;
  totals: MonthTotals;
  // Real recovery logs. They are not in `totals.count` nor in the comparison, but their minutes are in
  // `totals.minutes`.
  recovery: MonthTotals;
  // Plain walks: no recovery and no training, under the same rules as `recovery`.
  walks: MonthTotals;
}

const totalsOf = (logs: SessionLog[]): MonthTotals => {
  const trainings = logs.filter((l) => l.type !== 'recovery');
  return { minutes: Math.round(logs.reduce((n, l) => n + l.durationMinutes, 0)), count: trainings.length };
};

const sumOf = (logs: SessionLog[]): MonthTotals => ({ minutes: Math.round(logs.reduce((n, l) => n + l.durationMinutes, 0)), count: logs.length });
const recoveryOf = (logs: SessionLog[]): MonthTotals => sumOf(logs.filter((l) => isRestLog(l)));
const walksOf = (logs: SessionLog[]): MonthTotals => sumOf(logs.filter((l) => l.type === 'recovery' && !isRestLog(l)));

export function monthCompare(input: { anchor: string; today: string; logs: SessionLog[]; plannedById: PlannedById }): MonthCompare {
  const { anchor, today, logs, plannedById } = input;
  const { start, end } = monthBounds(anchor);
  const inMonth = logsInRange(logs, plannedById, start, end);
  const totals = totalsOf(inMonth);
  const recovery = recoveryOf(inMonth);
  const walks = walksOf(inMonth);
  const prev = monthBounds(shiftMonthAnchor(anchor, -1));
  const current = today >= start && today <= end;
  const future = start > today;

  if (future) return { nothingYet: false, totals, recovery, walks };
  if (current) {
    const dayOfMonth = parseISODate(today).getDate();
    const nothingYet = dayOfMonth < COMPARE_FROM_DAY && inMonth.length === 0;
    if (dayOfMonth < COMPARE_FROM_DAY) return { nothingYet, totals, recovery, walks };
    // The same days of last month; a shorter month runs to its last day.
    const lastDay = parseISODate(prev.end).getDate();
    const to = toISODate(new Date(parseISODate(prev.start).getFullYear(), parseISODate(prev.start).getMonth(), Math.min(dayOfMonth, lastDay)));
    const before = totalsOf(logsInRange(logs, plannedById, prev.start, to));
    if (before.count === 0) return { nothingYet: false, totals, recovery, walks };
    return { nothingYet: false, totals, recovery, walks, vs: { from: prev.start, to, whole: false, ...before, diffMinutes: totals.minutes - before.minutes, diffCount: totals.count - before.count } };
  }
  const before = totalsOf(logsInRange(logs, plannedById, prev.start, prev.end));
  if (before.count === 0) return { nothingYet: false, totals, recovery, walks };
  return { nothingYet: false, totals, recovery, walks, vs: { from: prev.start, to: prev.end, whole: true, ...before, diffMinutes: totals.minutes - before.minutes, diffCount: totals.count - before.count } };
}

// The heading of a month without trainings. It never says "niets" or "geen trainingen" while the list below has a log
// (`listLogs`, by the date of the file). Recovery and plain walks are named apart with their minutes; a walk is never
// called recovery. A log in the list that counts in the month of its planned training gets a line of its own.
export function emptyMonthTitle(input: { beforeFirst: boolean; weighings: number; recovery: MonthTotals; walks?: MonthTotals; listLogs: number }): string {
  const walks = input.walks ?? { minutes: 0, count: 0 };
  if (input.recovery.count > 0 && walks.count > 0) return `Alleen herstel en wandelen in deze maand: ${formatHoursMinutesNL(input.recovery.minutes + walks.minutes)}.`;
  if (walks.count > 0) return `Alleen wandelen in deze maand: ${formatHoursMinutesNL(walks.minutes)}.`;
  if (input.recovery.count > 0) return `Alleen herstel in deze maand: ${formatHoursMinutesNL(input.recovery.minutes)}.`;
  if (input.listLogs > 0) return 'Wat hier staat telt bij de maand van de geplande training.';
  if (input.beforeFirst) return 'Hier begon je nog niet.';
  return input.weighings > 0 ? 'Geen trainingen in deze maand.' : 'Nog niets in deze maand.';
}

// The Monday of the week a day falls in, for grouping the list.
export function mondayKey(iso: string): string {
  const day = (parseISODate(iso).getDay() + 6) % 7;
  return addDays(iso, -day);
}

// Newest week first, and within a week the newest training first.
export function groupByWeek(logs: SessionLog[]): { weekStart: string; logs: SessionLog[] }[] {
  const map = new Map<string, SessionLog[]>();
  for (const l of logs) {
    const key = mondayKey(l.completedDate);
    map.set(key, [...(map.get(key) ?? []), l]);
  }
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([weekStart, list]) => ({ weekStart, logs: [...list].sort((a, b) => (a.completedDate === b.completedDate ? b.completedAt.localeCompare(a.completedAt) : b.completedDate.localeCompare(a.completedDate))) }));
}
