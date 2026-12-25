// The step without a gym only converts sessions of the system. A training that you or a proposal fixed stays, so
// every way to move a training to another day has to ask here (decision 2026-11-15-gym-training-moved-into-no-gym-period.md).

import type { LeavePeriod } from '../../../models/leave';
import type { PlanChangeItem } from '../../../models/planChange';
import type { PlannedSession, SessionTemplate } from '../../../models/training';
import { mondayOfWeek } from '../../../utils/dates';
import { DAY_CAUSE_TEXT } from '../../week/dayRules';
import { leaveDays, type LeaveDay } from '../../week/leave';
import { applyNoGymDays, BODYWEIGHT_TEMPLATE_ID } from './noGym';
import { isGymStrengthTemplate } from '../../planning/templateRoles';
import type { CheckInput } from '../../week/weekValidator';

export const NO_GYM_ASK = DAY_CAUSE_TEXT.nogym.ask!;

const SOURCE = ['engine/noGymGuard.ts'];

// A vacation or trek goes first: such a day does not count as a day without a gym.
function noGymPeriodFor(date: string, template: Pick<SessionTemplate, 'id' | 'type'> | undefined, periods: LeavePeriod[] | undefined, days: Map<string, LeaveDay> = leaveDays(periods)): LeavePeriod | undefined {
  if (!template || !periods?.length || !isGymStrengthTemplate(template)) return undefined;
  const day = days.get(date);
  return day?.kind === 'nogym' ? day.period : undefined;
}

export function needsGymOn(date: string, template: Pick<SessionTemplate, 'id' | 'type'> | undefined, periods: LeavePeriod[] | undefined, days?: Map<string, LeaveDay>): boolean {
  return !!noGymPeriodFor(date, template, periods, days);
}

export function landsGymOnNoGym(changes: readonly PlanChangeItem[], sessions: readonly PlannedSession[], templates: ReadonlyMap<string, SessionTemplate>, periods: LeavePeriod[] | undefined): boolean {
  if (!periods?.length) return false;
  const days = leaveDays(periods);
  const byId = new Map(sessions.map((s) => [s.id, s]));
  return changes.some((c) => {
    if (c.action === 'move' && c.toDate) {
      const s = c.plannedSessionId ? byId.get(c.plannedSessionId) : undefined;
      return needsGymOn(c.toDate, templates.get(c.templateId ?? s?.templateId ?? ''), periods, days);
    }
    if (c.action === 'add' && c.newSessionDraft) return needsGymOn(c.newSessionDraft.scheduledDate, templates.get(c.newSessionDraft.templateId), periods, days);
    return false;
  });
}

/**
 * The safety net over the proposals of ASCEND: a choice that puts a gym training on a day without a gym goes, and
 * without any choice left so does the proposal. Advice in words only stays.
 */
export function withoutGymOnNoGym<A extends { proposal?: { changes: PlanChangeItem[] }; options?: { proposal: { changes: PlanChangeItem[] }; effect?: string }[]; effect?: string; firstOptionNote?: string }>(
  advice: A[], sessions: readonly PlannedSession[], templates: ReadonlyMap<string, SessionTemplate>, periods: LeavePeriod[] | undefined,
): A[] {
  if (!periods?.some((p) => p.kind === 'no_gym')) return advice;
  const bad = (changes: readonly PlanChangeItem[]) => landsGymOnNoGym(changes, sessions, templates, periods);
  return advice.flatMap((a) => {
    if (!a.proposal) return [a];
    if (!a.options) return bad(a.proposal.changes) ? [] : [a];
    const options = a.options.filter((o) => !bad(o.proposal.changes));
    if (options.length === a.options.length) return [a];
    if (options.length === 0) return [];
    // The first choice may be gone: the effect follows the new first one, and the note belonged to the old one.
    const next = { ...a, proposal: options[0].proposal, options: options.length > 1 ? options : undefined };
    if (options[0].effect !== undefined) next.effect = options[0].effect;
    delete next.firstOptionNote;
    return [next];
  });
}

export interface NoGymFix {
  // The training goes, with own weight added when that is needed.
  items: PlanChangeItem[];
  // The same sentence as the step without a gym uses.
  effect: string;
  bodyweight: boolean;
}

/**
 * What the period itself would do if this training belonged to the system: runs the step over the week with only this
 * row unlocked. The rows get the mark of the period, so that removing or shortening the period puts the training
 * back.
 */
export function planNoGymFix(input: CheckInput, sessionId: string): NoGymFix | undefined {
  const session = input.sessions.find((s) => s.id === sessionId);
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const template = session ? byId.get(session.templateId) : undefined;
  const days = leaveDays(input.leave);
  const period = session ? noGymPeriodFor(session.scheduledDate, template, input.leave, days) : undefined;
  if (!session || !template || !period || session.status === 'skipped') return undefined;
  const logged = new Set<string | undefined>(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  if (logged.has(session.id) || session.scheduledDate < input.today) return undefined;
  let n = 0;
  const run = (sessions: PlannedSession[]) => applyNoGymDays({
    sessions, days, today: input.today, goalDay: input.goalDay, templates: input.templates, logged, restDay: input.restDay, newId: () => `nogym-fix-${n++}`,
  });
  const loose = input.sessions.map((s) => {
    if (s.id !== session.id) return s;
    const free: PlannedSession = { ...s, status: 'planned' };
    delete free.lock;
    // The mark of another period would stop the step.
    if (free.leave && free.leave.periodId !== period.id) delete free.leave;
    return free;
  });
  const base = run(input.sessions);
  const after = run(loose);
  const drop = after.repairs.find((r) => r.sessionId === session.id && r.removed);
  if (!drop) return undefined;
  const placedKey = (s: PlannedSession) => `${s.scheduledDate}|${s.templateId}`;
  const before = new Set(base.sessions.filter((s) => s.leave?.role === 'placed').map(placedKey));
  // The step may also place an easy hill run. That is not part of this proposal; it comes with the next planning run,
  // with its own reason.
  const added = after.repairs
    .filter((r) => r.added)
    .map((r) => ({ r, s: after.sessions.find((s) => s.id === r.sessionId)! }))
    .filter(({ s }) => !!s && s.templateId === BODYWEIGHT_TEMPLATE_ID && !before.has(placedKey(s)));
  const mark = { periodId: period.id, from: session.scheduledDate };
  const items: PlanChangeItem[] = [
    // `restore` keeps "Akkoord" from setting a new lock. Your own lock stays, and removing or shortening the period
    // puts the training back on your day.
    { plannedSessionId: session.id, action: 'remove', fromDate: session.scheduledDate, restore: true, leave: { ...mark, role: 'dropped' }, reason: drop.reason ?? NO_GYM_ASK, generatedBy: SOURCE },
    ...added.map(({ r, s }): PlanChangeItem => ({
      action: 'add', toDate: s.scheduledDate, restore: true,
      newSessionDraft: { templateId: s.templateId, scheduledDate: s.scheduledDate, weekStartDate: mondayOfWeek(s.scheduledDate) },
      ...(s.plannedMinutes ? { plannedMinutes: s.plannedMinutes } : {}),
      leave: { ...mark, role: 'placed' }, reason: r.reason ?? NO_GYM_ASK, generatedBy: SOURCE,
    })),
  ];
  return { items, effect: drop.reason ?? NO_GYM_ASK, bodyweight: added.length > 0 };
}
