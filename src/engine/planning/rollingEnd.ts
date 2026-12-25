// A plan without an end day rolls: the program runs a fixed number of weeks ahead and the planning run fills them.
// That run never makes rows past the end, so rows there are left over from a goal that is gone. They leave only
// through a proposal with "Akkoord", never silently. What you locked stays, and so do the tests and races up to the
// last race goal that still exists. A test or race without such a goal does not (2026-12-22-what-stays-past-the-rolling-end.md).

import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';

/**
 * The first day where rows of the system no longer belong. A race with a block of its own keeps its weeks, so the
 * end moves to the day after the last race.
 */
export function rollingCutoff(programEnd: string, raceDates: readonly string[]): string {
  const lastRace = [...raceDates].sort().pop();
  const afterRace = lastRace ? addDays(lastRace, 1) : undefined;
  return afterRace && afterRace > programEnd ? afterRace : programEnd;
}

/** `mayGo` says which rows the system may remove. A row with `leave` belongs to that period and stays. */
export function rowsPastRollingEnd(
  sessions: readonly PlannedSession[],
  cutoff: string,
  opts: { open: (s: PlannedSession) => boolean; mayGo: (s: PlannedSession) => boolean },
): PlannedSession[] {
  return sessions.filter((s) => s.scheduledDate >= cutoff && opts.open(s) && !s.leave && opts.mayGo(s));
}
