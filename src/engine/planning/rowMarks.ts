// The marks the planning leaves on a row: why it is what it is, so that a later run can put it back. A proposal that runs
// the planning carries them along. Without them "Akkoord" stores another row than the run gave, and the next opening
// makes up the difference on its own. Pure.

import type { PlannedSession, RowMarks } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';

const MARKS = ['blockQuiet', 'raceEase', 'raceBlock', 'afterGoal'] as const satisfies readonly (keyof RowMarks)[];

/** Empty when the row carries none, which also says that an earlier mark is gone. */
export function marksOf(s: PlannedSession): RowMarks {
  return Object.fromEntries(MARKS.flatMap((key) => (s[key] === undefined ? [] : [[key, s[key]]])));
}

/** The row with exactly these marks. Without `marks`, as in a proposal of before, it stays as it is. */
export function withMarks(s: PlannedSession, marks: RowMarks | undefined): PlannedSession {
  if (!marks) return s;
  const next = { ...s };
  for (const key of MARKS) delete next[key];
  return { ...next, ...marks };
}

/** Whether a holiday or free days brought this row here from another week. `movedFrom`: its old day in a proposal, which has no mark yet. */
export function cameWithPeriod(s: PlannedSession, movedFrom?: string): boolean {
  const from = movedFrom ?? (s.leave?.role === 'moved' ? s.leave.from : undefined);
  return !!from && mondayOfWeek(from) !== mondayOfWeek(s.scheduledDate);
}

/** Whether a proposal you accepted brought this row here from another week, as a missed training that comes back after a break. */
export const caughtUp = (s: PlannedSession): boolean =>
  s.lock?.by === 'proposal' && !!s.movedFromDate && mondayOfWeek(s.movedFromDate) !== mondayOfWeek(s.scheduledDate);
