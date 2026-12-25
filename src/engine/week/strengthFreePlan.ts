// A week without strength that you take yourself. It is a period without a gym in which strength lapses and running
// stays as planned (`models/leave.ts`), so the planner, the count of missed trainings, undo and Week already know it.
// What differs from being away: a strength training you put on a day yourself lapses too, because you asked for it.

import type { LeavePeriod } from '../../models/leave';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { lightWeekText } from '../../text/lightWeek';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { describePeriodCompact } from './leave';
import type { LeavePlan } from './leaveProposal';

/** From today in this week, or the whole of a later week. */
export function freeWeekPeriod(weekStart: string, today: string, id: string): LeavePeriod {
  const monday = mondayOfWeek(weekStart);
  return {
    id,
    kind: 'no_gym',
    startDate: monday > today ? monday : today,
    endDate: addDays(monday, 6),
    noGym: { amount: 'normal', strength: 'drop', hills: false },
  };
}

/**
 * A period without a gym that already runs in these days. A second one over it would leave the trainings with the mark
 * of only one of the two, so strength is dropped in that period and not beside it.
 */
export function noGymIn(period: Pick<LeavePeriod, 'startDate' | 'endDate'>, periods: readonly LeavePeriod[]): LeavePeriod | undefined {
  return periods.find((p) => p.kind === 'no_gym' && p.startDate <= period.endDate && p.endDate >= period.startDate);
}

interface FreeWeekData {
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
}

/** The strength trainings of the period that are still open. */
export function openStrengthIn(period: Pick<LeavePeriod, 'startDate' | 'endDate'>, { sessions, logs, templates }: FreeWeekData): PlannedSession[] {
  const strength = new Set(templates.filter((t) => t.type === 'strength').map((t) => t.id));
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  return sessions.filter((s) => s.status !== 'skipped' && !logged.has(s.id) && strength.has(s.templateId) && s.scheduledDate >= period.startDate && s.scheduledDate <= period.endDate);
}

/** The proposal of the period in the words of a chosen week, and with every open strength training of it let go. */
export function asFreeWeek(plan: LeavePlan, data: FreeWeekData): LeavePlan {
  const { period, proposal } = plan;
  const nameOf = new Map(data.templates.map((t) => [t.id, t.name]));
  const open = openStrengthIn(period, data);
  const drops: PlanChangeItem[] = open.map((s) => ({
    ...(proposal.changes.find((c) => c.action === 'remove' && c.plannedSessionId === s.id) ?? { action: 'remove', plannedSessionId: s.id, fromDate: s.scheduledDate, generatedBy: ['engine/strengthFreePlan.ts'] }),
    // The mark brings the training back on its own day, also with your lock, when the period goes.
    leave: { periodId: period.id, role: 'dropped', from: s.scheduledDate },
    reason: lightWeekText.own.dropped(nameOf.get(s.templateId) ?? ''),
  }));
  const ids = new Set(open.map((s) => s.id));
  return {
    ...plan,
    proposal: {
      ...proposal,
      issue: `${lightWeekText.own.period}, ${describePeriodCompact(period)}`,
      changes: [...drops, ...proposal.changes.filter((c) => !c.plannedSessionId || !ids.has(c.plannedSessionId))],
      consequences: lightWeekText.own.consequences,
      explanation: lightWeekText.own.explanation,
    },
    // The notes are about a gym session that stays although it needs a gym; here nothing stays.
    notes: [],
  };
}
