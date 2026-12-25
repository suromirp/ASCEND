// The day a training counts on: the day it began, not the day it ended. Decision:
// 2026-12-24-a-training-counts-on-the-day-it-began.md. The way a log is shown is for `logDay`, and changing the day of
// a log that exists is for `dayCorrection`.

import { addDays } from '../../utils/dates';

/** Until this hour a training belongs to the evening before, but only when it was planned there. */
const NIGHT_ENDS_HOUR = 4;

export const isNightHour = (hour: number): boolean => hour < NIGHT_ENDS_HOUR;

// A longer silence between two sets is another sitting: a draft you go on with later begins again.
const SITTING_GAP_MS = 3 * 3_600_000;

/**
 * The start of the last unbroken sitting. `startedAt` is the start of the clock and counts only when it belongs to that
 * sitting. Undefined without a moment of work.
 */
export function sittingStart(moments: readonly number[], startedAt?: number): number | undefined {
  const sorted = moments.filter(Number.isFinite).sort((a, b) => b - a);
  if (sorted.length === 0) return undefined;
  let start = sorted[0];
  for (const t of sorted) {
    if (start - t > SITTING_GAP_MS) break;
    start = t;
  }
  return startedAt !== undefined && startedAt < start && start - startedAt <= SITTING_GAP_MS ? startedAt : start;
}

export interface TrainingSpan {
  start: number;
  end: number;
  scheduledDate?: string;
  dayOf: (ms: number) => string;
  // The hour on the clock of the phone, so that summer time is right. Only tests pass their own.
  hourOf?: (ms: number) => number;
}

/**
 * The planned day when the training touched it, else the day it began. Touched means begun or ended on it, or begun
 * before NIGHT_ENDS_HOUR in the night after it.
 */
export function trainingDay({ start, end, scheduledDate, dayOf, hourOf = (ms) => new Date(ms).getHours() }: TrainingSpan): string {
  const began = dayOf(start);
  const first = isNightHour(hourOf(start)) ? addDays(began, -1) : began;
  return scheduledDate && scheduledDate >= first && scheduledDate <= dayOf(end) ? scheduledDate : began;
}

/** The last minute of a day, for a training of the night after it. */
export const endOfDay = (day: string): number => new Date(`${day}T23:59:00`).getTime();

/**
 * Whether a training from a watch, with its local start such as "2026-10-18T00:12:03", belongs to a training planned
 * for the evening before.
 */
export function isNightAfter(start: string, scheduledDate: string): boolean {
  return start.length >= 13 && isNightHour(Number(start.slice(11, 13))) && addDays(scheduledDate, 1) === start.slice(0, 10);
}
