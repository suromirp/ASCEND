// The same training twice in one week, because you moved one to it from another week. The plan gives each training its
// own place in every week, so the moved one comes on top. The app asks before the move, and Week offers to take the
// moved one out again.

import { validCatchUp } from '../history/sessionMerge';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { weekText } from '../../text/week';
import { mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { joinNL } from '../../utils/joinNL';
import { isTestOrRace } from '../planning/templateRoles';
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

// The day a row counts on: a training done on another day than planned counts on the day you did it.
const dayOf = (s: PlannedSession, logs: readonly SessionLog[]) => logs.find((l) => l.plannedSessionId === s.id)?.completedDate ?? s.scheduledDate;

/** One turn of the training in a week. `done` when there is a log for it. */
export interface Turn { session: PlannedSession; day: string; done: boolean }

/** The other turns of this training in the week of `date`, still to come or done. Never for a test or race. */
function turnsIn(session: PlannedSession, date: string, { sessions, logs, templateById, today }: TwiceFacts): Turn[] {
  const t = templateById.get(session.templateId);
  if (!t || t.type === 'recovery' || isTestOrRace(t) || session.fixed || session.leave) return [];
  return sessions
    .filter((o) => o.id !== session.id && o.status !== 'skipped' && !o.fixed && sameTraining(o.templateId, session.templateId, templateById))
    .map((o) => ({ session: o, day: dayOf(o, logs), done: logs.some((l) => l.plannedSessionId === o.id) }))
    .filter((o) => mondayOfWeek(o.day) === mondayOfWeek(date) && (o.done || o.day >= today))
    .sort((a, b) => a.day.localeCompare(b.day));
}

const dayText = (iso: string) => `${weekdayLongNL(iso)} ${Number(iso.slice(8, 10))}`;

/**
 * For a move to `date`: what stands in that week already, as the question before Akkoord and as the short line under a
 * suggested day. Nothing within one week, or for a training that goes back to its own day.
 */
export function twiceAfterMove(session: PlannedSession | undefined, date: string, facts: TwiceFacts): { ask: string; short: string } | undefined {
  if (!session || date === session.movedFromDate || mondayOfWeek(session.scheduledDate) === mondayOfWeek(date)) return undefined;
  const turn = turnsIn(session, date, facts)[0];
  if (!turn) return undefined;
  const name = facts.templateById.get(session.templateId)?.name ?? '';
  const text = weekText.twice;
  return turn.done ? { ask: text.askDone(name, dayText(turn.day)), short: text.suggestionDone(dayText(turn.day)) } : { ask: text.ask(name, dayText(turn.day)), short: text.suggestion(dayText(turn.day)) };
}

/**
 * For a missed training that you put in another week: the turn that week has of its own, and all other turns. Only a
 * catch-up row (`catchUp.ts`) says for sure that you chose the week: a drag inside the week puts your lock on a move of
 * ASCEND too, and `movedFromDate` stays.
 */
export function ownTurnBeside(session: PlannedSession, facts: TwiceFacts): { own: Turn; others: Turn[] } | undefined {
  if (session.lock?.by !== 'user' || session.scheduledDate < facts.today || !validCatchUp(session.catchUp)) return undefined;
  if (mondayOfWeek(session.catchUp.fromDate) === mondayOfWeek(session.scheduledDate)) return undefined;
  const others = turnsIn(session, session.scheduledDate, facts);
  const own = others.find((o) => !validCatchUp(o.session.catchUp));
  return own && { own, others };
}

/** What Week says about it. */
export function twiceWords(session: PlannedSession, { own, others }: { own: Turn; others: Turn[] }, name: string): { headline: string; fact: string; title: string; why: string; note: string } {
  const text = weekText.twice;
  const done = others.filter((o) => o.done).map((o) => dayText(o.day));
  const ahead = [session.scheduledDate, ...others.filter((o) => !o.done).map((o) => o.day)].sort();
  const days = [...new Set(ahead)].map(dayText);
  const fact = done.length > 0 ? text.factDone(joinNL(done), joinNL(days)) : days.length === 1 ? text.factOneDay(days[0]) : text.fact(joinNL(days));
  return { headline: text.headline(name), fact, title: text.title(name), why: text.why, note: own.done ? text.noteDone(dayText(own.day)) : text.note(dayText(own.day)) };
}
