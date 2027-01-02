// What becomes of your training when you report a fever or stomach flu. It may move to a day on which you can have
// built back up, and the proposal shows that first. Close before the day on which your plan holds the same training
// again it does not move: twice the same training right after an illness helps nobody, so the sheet names that day.

import type { IllnessKind } from '../../models/illness';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween } from '../../utils/dates';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import type { MoveSuggestion } from '../week/moveSuggestions';
import { isTrekWalk } from '../week/leave';
import { dayTakes } from '../week/openDays';
import { isHeavySession } from './illness';

// Ill for a day or two and then the calm start of building back (`rampDays`). A choice of the app: nobody can say how
// long you stay ill, and the sheet says that you pick another day when you are.
const EASY_AFTER_DAYS = 3;
const HEAVY_AFTER_DAYS = 5;
// Within the seven days that the picture in the sheet shows.
const LOOK_AHEAD_DAYS = 6;
// Between the moved training and the next one of the same kind.
const APART_DAYS = 3;
// A race this soon keeps its calm week as it is.
const RACE_WEEK_DAYS = 7;

export type FeverTraining = { name: string; date: string; sessionId: string; to: string; kind: 'move' } | { name: string; date: string; to: string; kind: 'again' };

export interface FeverFacts {
  kind: IllnessKind;
  sessions: readonly PlannedSession[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  logs: readonly Pick<SessionLog, 'plannedSessionId'>[];
  today: string;
  // Every day the training could go to (`suggestMoveDates`).
  suggest: (sessionId: string) => readonly MoveSuggestion[];
}

/** The first training of today or tomorrow. Nothing with a cold, and nothing for a test or race: you pick that day. */
export function feverTraining({ kind, sessions, templateById, logs, today, suggest }: FeverFacts): FeverTraining | undefined {
  if (kind === 'above_neck') return undefined;
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const open = sessions
    .filter((s) => s.status !== 'skipped' && !logged.has(s.id))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
  const session = open.find((s) => s.scheduledDate >= today && s.scheduledDate <= addDays(today, 1) && (templateById.get(s.templateId)?.type ?? 'recovery') !== 'recovery');
  const template = session && templateById.get(session.templateId);
  if (!session || !template || session.fixed || session.leave || isTrekWalk(session) || isTestOrRace(template)) return undefined;
  const about = { name: template.name, date: session.scheduledDate };
  const first = addDays(today, isHeavySession(template) ? HEAVY_AFTER_DAYS : EASY_AFTER_DAYS);
  const last = addDays(today, LOOK_AHEAD_DAYS);
  // One that stands earlier may leave the plan too when you report better, so it is no promise.
  const again = open.find((s) => s.id !== session.id && s.templateId === session.templateId && s.scheduledDate > addDays(today, 1) && s.scheduledDate <= addDays(last, APART_DAYS));
  const before = again ? addDays(again.scheduledDate, -APART_DAYS) : last;
  const until = before < last ? before : last;
  const has = (s: PlannedSession, test: (t: SessionTemplate) => boolean) => { const t = templateById.get(s.templateId); return !!t && test(t); };
  const tests = open.filter((s) => has(s, isTestOrRace));
  const race = tests.some((s) => has(s, (t) => hasRole(t, 'race')) && s.scheduledDate >= today && s.scheduledDate <= addDays(today, RACE_WEEK_DAYS));
  const besideTest = (date: string) => tests.some((s) => Math.abs(daysBetween(date, s.scheduledDate)) <= 1);
  const day = race ? undefined : [...suggest(session.id)]
    .sort((a, b) => a.date.localeCompare(b.date))
    .find((s) => s.date >= first && s.date <= until && dayTakes(s.date, template) && !besideTest(s.date) && s.free && !s.twice && s.proposal.resolved && s.proposal.changes.length === 1);
  if (day) return { ...about, sessionId: session.id, to: day.date, kind: 'move' };
  return again && again.scheduledDate >= first ? { ...about, to: again.scheduledDate, kind: 'again' } : undefined;
}

/** The plan with the proposal in it, for the picture only. */
export function afterReport(sessions: readonly PlannedSession[], changes: readonly PlanChangeItem[]): PlannedSession[] {
  const by = new Map(changes.map((c) => [c.plannedSessionId, c]));
  return sessions.flatMap((s) => {
    const c = by.get(s.id);
    if (!c) return [s];
    return c.action === 'move' && c.toDate ? [{ ...s, scheduledDate: c.toDate }] : [];
  });
}
