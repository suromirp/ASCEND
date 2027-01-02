// Moving a retry test (rule TEST-RETRY) brings back what was dropped for it
// (2026-11-02-replan-week.md). Moving a test needs Akkoord (weekDrag.ts#decideMove), so the training
// returns in the same proposal; "Ongedaan maken" puts both back. Only a row still skipped with the lock of
// that proposal, from today, that does not clash with the test on its new day. Pure.

import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { ScheduleChange, ScheduleProposal } from '../planning/scheduleProposals';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { validateWeeks, type CheckInput } from '../week/weekValidator';
import { findingKey } from '../week/weekRepair';
import { idHasRole } from '../planning/templateRoles';
import { isHeavySession } from '../body/illness';

/** The reason TEST-RETRY drops a training with (adviceCompute.ts). */
export const FRESH_FOR_TEST_REASON = 'Zodat je benen fris zijn voor de testloop.';

export interface TestMoveRestoreInput {
  testId: string;
  toDate: string;
  sessions: PlannedSession[];
  proposals: readonly PlanChangeProposal[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  // The week check without the rows: a row only returns when it gives no new finding. Without it only the fixed
  // distance to the test.
  check?: Omit<CheckInput, 'sessions'>;
}

export function restoresForTestMove(input: TestMoveRestoreInput): ScheduleChange[] {
  const { testId, toDate, sessions, templates, today } = input;
  const test = sessions.find((s) => s.id === testId);
  if (!test || test.scheduledDate === toDate || !idHasRole(test.templateId, 'test', templates)) return [];
  const reverted = new Set(input.proposals.map((p) => p.revertsProposalId).filter((x): x is string => !!x));
  const placedBy = input.proposals.filter((p) => p.resolution === 'accepted' && !reverted.has(p.id)
    && p.changes.some((c) => c.plannedSessionId === testId && c.templateId === test.templateId && c.generatedBy?.includes('TEST-RETRY')));
  if (placedBy.length === 0) return [];
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const byId = new Map(templates.map((t) => [t.id, t]));
  const rows = new Map(sessions.map((s) => [s.id, s]));
  const out: ScheduleChange[] = [];
  for (const p of placedBy) {
    for (const c of p.changes) {
      if (c.action !== 'remove' || !c.plannedSessionId || c.reason !== FRESH_FOR_TEST_REASON) continue;
      const row = rows.get(c.plannedSessionId);
      const template = row ? byId.get(row.templateId) : undefined;
      if (!row || !template || row.status !== 'skipped' || logged.has(row.id) || row.scheduledDate < today) continue;
      if (row.lock?.by !== 'proposal' || row.lock.proposalId !== p.id) continue;
      if (row.scheduledDate === toDate || row.scheduledDate === addDays(toDate, 1)) continue;
      if (isHeavySession(template) && Math.abs(daysBetween(row.scheduledDate, toDate)) < 2) continue;
      if (out.some((o) => o.sessionId === row.id)) continue;
      if (input.check && givesNewFinding(input.check, sessions, testId, toDate, row)) continue;
      out.push({ sessionId: row.id, templateId: row.templateId, templateName: template.name, fromDate: row.scheduledDate, toDate: row.scheduledDate, restore: true });
    }
  }
  return out;
}

// Judged as your row, over its week and the weeks next to it.
function givesNewFinding(check: Omit<CheckInput, 'sessions'>, sessions: PlannedSession[], testId: string, toDate: string, row: PlannedSession): boolean {
  const lock = { by: 'user' as const, at: 'check' };
  const base = sessions.map((s) => (s.id === testId ? { ...s, scheduledDate: toDate, weekStartDate: mondayOfWeek(toDate), lock } : s));
  const withRow = base.map((s) => (s.id === row.id ? { ...s, status: 'planned' as const, lock } : s));
  const monday = mondayOfWeek(row.scheduledDate);
  const weeks = new Set([addDays(monday, -7), monday, addDays(monday, 7)]);
  const keys = (list: PlannedSession[]) => new Set(validateWeeks({ ...check, sessions: list, reportYours: true }, weeks).map(findingKey));
  const before = keys(base);
  return [...keys(withRow)].some((k) => !before.has(k));
}

/** The move with what comes back, in the same proposal; unchanged when nothing comes back. */
export function withTestRestores(proposal: ScheduleProposal, sessionId: string, input: Omit<TestMoveRestoreInput, 'testId' | 'toDate'>): ScheduleProposal {
  const own = proposal.changes[0];
  if (!own || own.sessionId !== sessionId || own.toDate === own.fromDate || own.restore) return proposal;
  const back = restoresForTestMove({ ...input, testId: sessionId, toDate: own.toDate })
    .filter((c) => !proposal.changes.some((x) => x.sessionId === c.sessionId));
  if (back.length === 0) return proposal;
  return { ...proposal, changes: [...proposal.changes, ...back], reason: [proposal.reason, restoreSentence(back)].filter(Boolean).join(' ') };
}

/** A row that comes back (Toch doen, or after a moved test): on its day and yours. On its old day it is planned,
 * else moved. A row the plan first removed keeps that it is yours (PlanLock.wasYours), so
 * replacedRows.ts leaves it. */
export function restoredRow(session: PlannedSession, toDate: string, lock: PlannedSession['lock']): PlannedSession {
  return { ...session, scheduledDate: toDate, status: toDate === (session.movedFromDate ?? toDate) ? 'planned' : 'moved', lock: carryYours(session, lock) };
}

/** Only taking a change of the planning back locked it, so it was never fixed on this day. */
const takenBack = (s: PlannedSession) => !!s.lock?.undone && s.lock.by === 'proposal' && !s.lock.proposalId;

/** Your lock on a row that a proposal had fixed remembers that. */
export function carryYours(session: PlannedSession, lock: PlannedSession['lock']): PlannedSession['lock'] {
  if (!lock) return lock;
  return session.lock?.wasYours || (session.lock?.by === 'proposal' && !takenBack(session)) ? { ...lock, wasYours: true } : lock;
}

/** Whether a move has to remember the lock: `movedFromDate` is absent while a row stands on its own day. */
export function staysFixed(session: PlannedSession): boolean {
  return !!session.lock?.wasYours || (!!session.lock && !takenBack(session) && !session.movedFromDate);
}

/**
 * A row that was yours after a proposal stays so, and so does a row that was already fixed on its own day, by your Toch
 * doen or by a proposal you accepted: back on that day it is fixed again, or the planning moves or shortens it.
 */
export function movedRow(session: PlannedSession, toDate: string, lock: PlannedSession['lock'], fromDate = session.scheduledDate): PlannedSession {
  return { ...session, scheduledDate: toDate, status: 'moved', movedFromDate: session.movedFromDate ?? fromDate, lock: lock && staysFixed(session) ? { ...lock, wasYours: true } : lock };
}

/** Back to its own day: the plan's again, except a row that was fixed there (wasYours). `chosen` is your lock when the
 * planning keeps that day free by now, such as a holiday: without it the next planning run would take the row away. */
export function backOnOwnDayRow(session: PlannedSession, toDate: string, chosen?: PlannedSession['lock']): PlannedSession {
  return { ...session, scheduledDate: toDate, status: 'planned', movedFromDate: undefined, lock: session.lock?.wasYours ? session.lock : chosen };
}

/** The sentence in the proposal. */
export function restoreSentence(changes: ScheduleChange[]): string {
  if (changes.length === 0) return '';
  const names = changes.map((c) => c.templateName);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} en ${names.at(-1)}`;
  return `${list} ging alleen weg voor de test en ${changes.length === 1 ? 'komt' : 'komen'} terug op ${changes.length === 1 ? 'zijn' : 'hun'} eigen dag.`;
}
