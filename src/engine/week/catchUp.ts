// Catching up a missed training. The old row is history and never moves: it becomes skipped with your lock, and a new
// row with the same template and length appears on the chosen day.

import { mergedGuestIds, toppedUpIds, validCatchUp } from '../history/sessionMerge';
import type { PlanLock, PlannedSession, SessionTemplate } from '../../models/training';
import type { ScheduleChange } from '../planning/scheduleProposals';
import { hasRole } from '../planning/templateRoles';
import { isBeforeStart, isPausedFor, type PauseContext } from '../history/sessionStatus';
import { raceDatesOf } from '../goals/raceWindow';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { addDays, mondayOfWeek, weekdayInTextNL } from '../../utils/dates';

type CatchUpRefusal = 'logged' | 'future' | 'old' | 'skipped' | 'rest' | 'race' | 'test' | 'leave' | 'done' | 'fixed' | 'paused' | 'before' | 'merged' | 'topup';
export type CatchUpEligibility = { ok: true } | { ok: false; reason: CatchUpRefusal };

/**
 * A missed training can be caught up until the end of the week after it. What lapsed through illness, a period or a
 * taper cannot be caught up: `pause` holds that rule.
 */
export function catchUpEligibility(session: PlannedSession, template: SessionTemplate, args: { logged: boolean; today: string; caughtUp: boolean; pause?: PauseContext }): CatchUpEligibility {
  if (args.logged) return { ok: false, reason: 'logged' };
  if (session.scheduledDate >= args.today) return { ok: false, reason: 'future' };
  if (session.status === 'skipped') return { ok: false, reason: 'skipped' };
  if (args.caughtUp) return { ok: false, reason: 'done' };
  if (session.scheduledDate < addDays(mondayOfWeek(args.today), -7)) return { ok: false, reason: 'old' };
  if (template.type === 'recovery') return { ok: false, reason: 'rest' };
  if (hasRole(template, 'race')) return { ok: false, reason: 'race' };
  if (hasRole(template, 'test')) return { ok: false, reason: 'test' };
  if (session.leave) return { ok: false, reason: 'leave' };
  // A fixed appointment of a sport is yours, so ASCEND never catches it up.
  if (session.fixed) return { ok: false, reason: 'fixed' };
  if (isBeforeStart(session, args.pause?.programStart)) return { ok: false, reason: 'before' };
  if (args.pause && isPausedFor(session, args.pause, args.today)) return { ok: false, reason: 'paused' };
  // Merged into another training of the week, so catching it up would count it twice. When the merge lapses, it leaves
  // the set and may be caught up again.
  if (args.pause?.merged?.has(session.id)) return { ok: false, reason: 'merged' };
  // Topped up in a later training of the week, so catching it up as well would count it twice.
  if (args.pause?.toppedUp?.has(session.id)) return { ok: false, reason: 'topup' };
  return { ok: true };
}

/**
 * The pause for a catch-up inside a proposal. It takes the same fields as Week and the action sheet, so that
 * something that lapsed is not caught up through this road either.
 */
export function catchUpPause(args: {
  leave: LeavePeriod[] | undefined;
  illness: IllnessEpisode[] | undefined;
  sessions: readonly PlannedSession[];
  templates: ReadonlyMap<string, SessionTemplate>;
  programStart: string | undefined;
  // With the logged rows and today it also knows the merged guests and the topped-up trainings.
  merge?: { loggedIds: ReadonlySet<string | undefined>; today: string };
}): PauseContext {
  const merged = args.merge ? mergedGuestIds(args.sessions, args.merge.loggedIds, args.merge.today) : undefined;
  const toppedUp = args.merge ? toppedUpIds(args.sessions, args.merge.loggedIds, args.merge.today) : undefined;
  return { leave: args.leave, templates: args.templates, illness: args.illness, races: raceDatesOf(args.sessions, args.templates), programStart: args.programStart, ...(merged ? { merged } : {}), ...(toppedUp ? { toppedUp } : {}) };
}

/** Whether a change in a proposal is a catch-up: a missed row that goes to today or later. */
export function qualifiesForCatchUp(session: PlannedSession, template: SessionTemplate, change: ScheduleChange, args: { logged: boolean; today: string; caughtUp: boolean; pause?: PauseContext }): boolean {
  if (change.restore || change.toDate < args.today || change.toDate === change.fromDate) return false;
  return catchUpEligibility(session, template, args).ok;
}

/** The two rows a catch-up writes. `session` itself is not changed. */
export function catchUpRows(session: PlannedSession, toDate: string, lock: PlanLock, newId: string): { skipped: PlannedSession; added: PlannedSession } {
  const skipped: PlannedSession = { ...session, status: 'skipped', lock };
  const added: PlannedSession = {
    id: newId,
    templateId: session.templateId,
    scheduledDate: toDate,
    weekStartDate: mondayOfWeek(toDate),
    status: 'planned',
    order: session.order,
    ...(session.plannedMinutes !== undefined ? { plannedMinutes: session.plannedMinutes } : {}),
    ...(session.poles !== undefined ? { poles: session.poles } : {}),
    // The kind you chose goes along, and so does "Terug naar het plan".
    ...(session.kindFrom ? { kindFrom: session.kindFrom } : {}),
    lock,
    catchUp: { fromId: session.id, fromDate: session.scheduledDate },
  };
  return { skipped, added };
}

// An edited file can hold an invalid catch-up; that is ignored.
export { validCatchUp };

/**
 * The rows that are already caught up: the id of the old row with the new row. A new row that was skipped itself
 * does not count.
 */
export function caughtUpMap(sessions: readonly PlannedSession[]): Map<string, PlannedSession> {
  const map = new Map<string, PlannedSession>();
  for (const s of sessions) if (validCatchUp(s.catchUp) && s.status !== 'skipped') map.set(s.catchUp.fromId, s);
  return map;
}

/**
 * A catch-up row that was skipped itself or lapsed. The old row is then the missed training again, so the week
 * leaves out the new rows in `hidden`, and the old rows in `olds` say it in their line. Display only: both rows are
 * kept. When the old row is missing, the new one stays visible.
 */
export function droppedCatchUps(sessions: readonly PlannedSession[]): { hidden: Set<string>; olds: Set<string> } {
  const ids = new Set(sessions.map((s) => s.id));
  const hidden = new Set<string>();
  const olds = new Set<string>();
  for (const s of sessions) {
    if (s.status === 'skipped' && validCatchUp(s.catchUp) && ids.has(s.catchUp.fromId)) { hidden.add(s.id); olds.add(s.catchUp.fromId); }
  }
  return { hidden, olds };
}

const dayShort = (iso: string) => `${weekdayInTextNL(iso)} ${Number(iso.slice(8, 10))}`;

/** On the new row, for example "verplaatst van wo 28". */
export function catchUpNoteFor(session: PlannedSession): string | undefined {
  return validCatchUp(session.catchUp) ? `verplaatst van ${dayShort(session.catchUp.fromDate)}` : undefined;
}

/** On the old row, for example "verplaatst naar do 29". */
export function caughtUpNoteFor(added: PlannedSession): string {
  return `verplaatst naar ${dayShort(added.scheduledDate)}`;
}
