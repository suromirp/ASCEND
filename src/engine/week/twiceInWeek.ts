// The same training twice in one week, because you moved one to it from another week. The plan gives each training its
// own place in every week, so the moved one comes on top. The app asks before the move, and Week offers to take the
// moved one out again.

import { validCatchUp } from '../history/sessionMerge';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { weekText } from '../../text/week';
import { mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { baseName } from './trainingName';

export interface TwiceFacts {
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  today: string;
}

const sameTraining = (a: string, b: string, byId: ReadonlyMap<string, SessionTemplate>) => {
  if (a === b) return true;
  const [one, two] = [byId.get(a), byId.get(b)];
  return one?.type === 'strength' && two?.type === 'strength' && baseName(one.name) === baseName(two.name);
};

/** The other row of the same training in the week of `date`, still to come or done. */
function twinIn(session: PlannedSession, date: string, { sessions, logs, templateById, today }: TwiceFacts): PlannedSession | undefined {
  const t = templateById.get(session.templateId);
  if (!t || t.type === 'recovery' || session.fixed || session.leave) return undefined;
  const monday = mondayOfWeek(date);
  return sessions
    .filter((o) => o.id !== session.id && o.status !== 'skipped' && !o.fixed && mondayOfWeek(o.scheduledDate) === monday && sameTraining(o.templateId, session.templateId, templateById)
      && (o.scheduledDate >= today || logs.some((l) => l.plannedSessionId === o.id)))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
}

/** For a move to `date`: the training that already stands in that week, when the moved one comes from another week. */
export const twiceAfterMove = (session: PlannedSession | undefined, date: string, facts: TwiceFacts): PlannedSession | undefined =>
  (session && mondayOfWeek(session.scheduledDate) !== mondayOfWeek(date) ? twinIn(session, date, facts) : undefined);

/** The question before Akkoord, or nothing. */
export function twiceAsk(session: PlannedSession | undefined, date: string, facts: TwiceFacts): string | undefined {
  const twin = twiceAfterMove(session, date, facts);
  if (!twin) return undefined;
  return weekText.twice.ask(facts.templateById.get(twin.templateId)?.name ?? '', `${weekdayLongNL(twin.scheduledDate)} ${Number(twin.scheduledDate.slice(8, 10))}`);
}

/**
 * For a planned row: its twin, when you moved the row here from another week yourself. A move that ASCEND proposed is
 * no surprise, because its text said so.
 */
export function twinOfMoved(session: PlannedSession, facts: TwiceFacts): PlannedSession | undefined {
  if (session.lock?.by !== 'user' || session.scheduledDate < facts.today) return undefined;
  const from = validCatchUp(session.catchUp) ? session.catchUp.fromDate : session.movedFromDate;
  if (!from || mondayOfWeek(from) === mondayOfWeek(session.scheduledDate)) return undefined;
  return twinIn(session, session.scheduledDate, facts);
}
