// Never hard next to hard when the key session is caught up (2026-11-11-key-training.md).
// Shared by catching up (engine/today/adviceWeek.ts) and REST-BACK (engine/week/restDayBack.ts). Pure.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import { validateWeeks, type CheckInput, type CheckRule } from '../week/weekValidator';
import { isHardRun } from '../planning/scheduler';
import { isTestOrRace } from '../planning/templateRoles';

export interface HardApartInputs {
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  asOf: string;
}

/** A hard run is never caught up the day before, the day of or the day after another one, and a test or
 * race keeps the two days before it free. A long run is not hard (scheduler.ts#isHardRun). Missed sessions
 * carry no load, logged ones do. Opt-in, so the morning and load rules keep their own checks. */
export function hardRunApart(date: string, session: Pick<PlannedSession, 'id'>, template: SessionTemplate, inputs: HardApartInputs, templateById: ReadonlyMap<string, SessionTemplate>, ignore: readonly string[] = []): boolean {
  if (!isHardRun(template)) return true;
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const near = new Set([addDays(date, -1), date, addDays(date, 1)]);
  const testAhead = new Set([addDays(date, 1), addDays(date, 2)]);
  const testSoon = inputs.plannedSessions.some((o) => o.id !== session.id && !ignore.includes(o.id) && o.status !== 'skipped' && testAhead.has(o.scheduledDate) && !loggedIds.has(o.id)
    && (() => { const t = templateById.get(o.templateId); return !!t && isTestOrRace(t); })());
  if (testSoon) return false;
  const plannedHard = inputs.plannedSessions.some((o) => o.id !== session.id && !ignore.includes(o.id) && o.status !== 'skipped' && near.has(o.scheduledDate)
    && (o.scheduledDate >= inputs.asOf || loggedIds.has(o.id)) && (() => { const t = templateById.get(o.templateId); return !!t && isHardRun(t); })());
  const loggedHard = inputs.logs.some((l) => near.has(l.completedDate) && l.plannedSessionId !== session.id && (() => { const t = templateById.get(l.templateId); return !!t && isHardRun(t); })());
  return !plannedHard && !loggedHard;
}

// The week checks that "Let op" reads in Week (engine/week/weekConcerns.ts): after the move the week may
// give no new concern about this training, across the week border too, so no proposal is rejected by
// Week afterwards (2026-11-15-week-counting-without-gym.md). The rest day the proposal removes does
// not count.
const CATCH_UP_CHECK_RULES: readonly CheckRule[] = ['LEG-SPACING', 'TWO-HARD-RUNS', 'TEST-DAY', 'AFTER-TEST', 'ONE-LONG', 'LONG-APART', 'TEST-FRESH', 'TEST-REST'];

export interface WeekAcceptInputs extends HardApartInputs {
  templates: readonly SessionTemplate[];
  program?: Program | null;
  restDay?: number;
  leave?: LeavePeriod[];
  slotDays?: Map<string, number>;
  dailyTimeBudget?: CheckInput['dailyTimeBudget'];
  sameDayPairingPreference?: CheckInput['sameDayPairingPreference'];
}

export function weekAccepts(date: string, session: PlannedSession, inputs: WeekAcceptInputs, change: { plannedMinutes?: number; removeIds?: readonly string[] } = {}): boolean {
  const remove = new Set(change.removeIds ?? []);
  // After "Akkoord" the moved training is yours (a lock), like every move from a proposal.
  const moved: PlannedSession = { ...session, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'moved', plannedMinutes: change.plannedMinutes ?? session.plannedMinutes };
  const sessions = inputs.plannedSessions.filter((s) => !remove.has(s.id)).map((s) => (s.id === session.id ? moved : s));
  const weeks = new Set([addDays(date, -1), date, addDays(date, 1)].map(mondayOfWeek));
  const findings = validateWeeks({
    sessions, logs: [...inputs.logs], templates: [...inputs.templates], today: inputs.asOf, restDay: inputs.restDay, program: inputs.program,
    dailyTimeBudget: inputs.dailyTimeBudget, sameDayPairingPreference: inputs.sameDayPairingPreference, leave: inputs.leave, slotDays: inputs.slotDays,
    reportYours: true, until: addDays(date, 3),
  }, weeks);
  return !findings.some((f) => CATCH_UP_CHECK_RULES.includes(f.rule) && f.sessionIds.includes(session.id));
}
