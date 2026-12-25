// Done against planned per week, for the strength trainings of a block. What the plan itself took away is not a
// missed training; `leftOut` (leftOutOfCount in weekLogs.ts) decides that. A week in which the plan asked less
// (`quietWeek`) or without a strength log does not count at all, so vacation and illness never give a proposal. What
// you skipped yourself does count: planned and not done.

import type { PlannedSession, SessionLog } from '../../../models/training';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { workSetsOfLog } from '../muscles/muscleBudget';

interface StrengthWeekSession {
  id: string;
  templateId: string;
  scheduledDate: string;
  /** A log points at this planned training. */
  logged: boolean;
  /** The working sets Forge planned that day for this training. */
  plannedSets: number;
}

export interface StrengthDoneWeek {
  /** The Monday. */
  weekStart: string;
  /** The planned strength trainings of the block that count (not taken away by the plan). */
  sessions: StrengthWeekSession[];
  plannedSets: number;
  /** The working sets of all strength logs of that week, as you did them. */
  doneSets: number;
  /** Working sets per strength log that has any. */
  trainingSets: number[];
}

export function strengthDoneWeeks(args: {
  planned: readonly PlannedSession[];
  logs: readonly SessionLog[];
  /** The trainings of the block. */
  templateIds: ReadonlySet<string>;
  /** What the plan itself took away. */
  leftOut: (id: string) => boolean;
  plannedSetsOf: (session: PlannedSession) => number;
  quietWeek?: (monday: string) => boolean;
  /** From the week of `from`, up to but not including the week of `before`. */
  from: string;
  before: string;
}): StrengthDoneWeek[] {
  const end = mondayOfWeek(args.before);
  const loggedIds = new Set(args.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const out: StrengthDoneWeek[] = [];
  for (let monday = mondayOfWeek(args.from); monday < end; monday = addDays(monday, 7)) {
    const sunday = addDays(monday, 6);
    const logs = args.logs.filter((l) => l.type === 'strength' && l.completedDate >= monday && l.completedDate <= sunday);
    if (logs.length === 0 || args.quietWeek?.(monday)) continue;
    const sessions = args.planned
      .filter((s) => args.templateIds.has(s.templateId) && s.scheduledDate >= monday && s.scheduledDate <= sunday && !args.leftOut(s.id))
      .map((s) => ({ id: s.id, templateId: s.templateId, scheduledDate: s.scheduledDate, logged: loggedIds.has(s.id), plannedSets: args.plannedSetsOf(s) }));
    const plannedSets = sessions.reduce((n, s) => n + s.plannedSets, 0);
    if (plannedSets <= 0) continue;
    const trainingSets = logs.map(workSetsOfLog).filter((n) => n > 0);
    out.push({ weekStart: monday, sessions, plannedSets, doneSets: trainingSets.reduce((a, b) => a + b, 0), trainingSets });
  }
  return out;
}
