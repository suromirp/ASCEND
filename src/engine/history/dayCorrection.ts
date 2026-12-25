// "Dag wijzigen": the owner puts a finished training on another day. The day and the time of the log are replaced, so
// that everything that reads them follows, and the old ones stay in `dayCorrection` for the way back, as `trim` does
// for a cut activity. Decision: 2026-12-24-a-training-counts-on-the-day-it-began.md.

import type { SessionLog } from '../../models/training';
import { addDays, daysBetween, toISODate } from '../../utils/dates';
import { endOfDay, isNightHour } from './trainingDay';

type Dated = Pick<SessionLog, 'completedDate' | 'completedAt' | 'dayCorrection'>;

/** The day and the time the log got when it was made. */
export function madeOn(log: Dated): { date: string; at: string } {
  const c = log.dayCorrection;
  return c ? { date: c.wasDate, at: c.wasAt } : { date: log.completedDate, at: log.completedAt };
}

/**
 * For recognising a training from another source: the day it stands on now, or the one it was made with. The old day is
 * a fallback: the chosen day goes first, the length must be close, and one log takes one training.
 */
export function isOnDay(log: Pick<SessionLog, 'completedDate' | 'dayCorrection'>, day: string): boolean {
  return log.completedDate === day || log.dayCorrection?.wasDate === day;
}

const dayOf = (ms: number) => toISODate(new Date(ms));

function setMoments(log: Pick<SessionLog, 'strengthData'>): number[] {
  return (log.strengthData ?? []).flatMap((e) => e.sets.map((s) => Date.parse(s.at ?? ''))).filter(Number.isFinite).sort((a, b) => a - b);
}

/** The first ticked set, when the log knows it. */
function firstSetOf(log: Pick<SessionLog, 'strengthData'>): number | undefined {
  return setMoments(log)[0];
}

/** The day of the two that lies nearest to `date`. */
export function dayNearest(log: Dated, date: string): string {
  const was = madeOn(log).date;
  return Math.abs(daysBetween(was, date)) < Math.abs(daysBetween(log.completedDate, date)) ? was : log.completedDate;
}

// The time must lie on the chosen day, so that the order of trainings stays right: the last set of that day; for the
// evening before a training of the night the end of that day; else the same time of day, because the usual start and
// "morning or later" are read from it. Never ahead of the moment of choosing.
function momentOn(log: SessionLog, day: string, now: number): number {
  const sets = setMoments(log).filter((t) => dayOf(t) === day);
  if (sets.length > 0) return sets[sets.length - 1];
  const { at } = madeOn(log);
  const end = new Date(at);
  const start = firstSetOf(log) ?? end.getTime() - log.durationMinutes * 60_000;
  if (dayOf(start) === day || (dayOf(start) === addDays(day, 1) && isNightHour(new Date(start).getHours()))) return endOfDay(day);
  const [y, m, d] = day.split('-').map(Number);
  const same = new Date(y, m - 1, d, end.getHours(), end.getMinutes(), end.getSeconds()).getTime();
  return dayOf(now) === day ? Math.min(same, now) : same;
}

/**
 * Undefined when nothing changes or the day lies ahead. The day the log was made with is an undo, never a second
 * correction.
 */
export function correctDay(log: SessionLog, day: string, at: string, today: string): SessionLog | undefined {
  const was = madeOn(log);
  if (day === log.completedDate || day > today) return undefined;
  if (day === was.date) return undoDayCorrection(log);
  const moment = momentOn(log, day, Date.parse(at));
  if (!Number.isFinite(moment)) return undefined;
  return { ...log, completedDate: day, completedAt: new Date(moment).toISOString(), dayCorrection: { wasDate: was.date, wasAt: was.at, at } };
}

export function undoDayCorrection(log: SessionLog): SessionLog | undefined {
  const c = log.dayCorrection;
  if (!c) return undefined;
  const next: SessionLog = { ...log, completedDate: c.wasDate, completedAt: c.wasAt };
  delete next.dayCorrection;
  return next;
}

export interface DayChoice {
  date: string;
  planned: boolean;
  /** The first set was ticked on this day, at this moment. */
  beganAt?: number;
}

/** The days to choose from, oldest first: around the day it was made with, the planned day and the day it began. */
export function dayChoices(log: SessionLog, scheduledDate: string | undefined, today: string): DayChoice[] {
  const { date } = madeOn(log);
  const first = firstSetOf(log);
  const began = first === undefined ? undefined : dayOf(first);
  const days = [addDays(date, -1), date, addDays(date, 1), log.completedDate, scheduledDate, began].filter((d): d is string => !!d && d <= today);
  return [...new Set(days)].sort().map((d) => ({ date: d, planned: d === scheduledDate, ...(first !== undefined && d === began ? { beganAt: first } : {}) }));
}
