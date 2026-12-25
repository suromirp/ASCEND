// Normally only the recent days are fetched, for the average on the morning card. A recorded morning is compared with
// the days before it, so notes on older mornings need a longer stretch. That stretch is fetched only while those
// mornings are not covered yet (a new note, a backup that was put back), not on every round.

import { addDays } from '../../utils/dates';
import { BASELINE_DAYS } from '../body/wellnessCheck';

/** How long records of intervals.icu are kept, and how far back a fetch goes at most. */
export const KEEP_DAYS = 400;
/** A long stretch goes in parts, so that every request stays small and has a time limit of its own. */
export const CHUNK_DAYS = 120;

export interface DateSpan {
  from: string;
  to: string;
}

export interface WellnessPlan {
  // This must succeed, and only this counts for the outcome of the sync.
  normal: DateSpan;
  // Best effort, newest part first, so that a part that succeeds always joins what is there already. After each such
  // part its `from` is the new start of what is covered.
  long: DateSpan[];
}

/** The oldest day needed: the baseline days before the oldest morning, within the limit. */
export function neededFrom(today: string, mornings: string[]): string | undefined {
  const floor = addDays(today, -KEEP_DAYS);
  const usable = mornings.filter((m) => m <= today && m >= floor).sort();
  if (usable.length === 0) return undefined;
  const from = addDays(usable[0], -BASELINE_DAYS);
  return from < floor ? floor : from;
}

export function wellnessPlan(input: { today: string; mornings: string[]; coveredFrom?: string }): WellnessPlan {
  const { today } = input;
  const normal = { from: addDays(today, -BASELINE_DAYS), to: today };
  const need = neededFrom(today, input.mornings);
  // What is missing runs up to just before what is covered, or before the normal stretch.
  const upper = addDays(input.coveredFrom !== undefined && input.coveredFrom < normal.from ? input.coveredFrom : normal.from, -1);
  if (!need || need > upper) return { normal, long: [] };
  const long: DateSpan[] = [];
  let to = upper;
  while (to >= need) {
    const from = addDays(to, -(CHUNK_DAYS - 1));
    long.push({ from: from < need ? need : from, to });
    to = addDays(from, -1);
  }
  return { normal, long };
}
