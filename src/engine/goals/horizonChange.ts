// Turns the difference between the plan as it is and as it would be after a planning pass into the lines of a
// proposal, because the planning never changes silently. After Akkoord the same pass runs for real, so you get what
// you saw. Only open sessions from today on count, and history never changes. What you fixed yourself stays, and the
// proposal names it when it falls after the new goal day.

import { inDutch } from '../../text/language';
import { weekText } from '../../text/week';
import { marksOf } from '../planning/rowMarks';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { formatDateNL, mondayOfWeek, weekdayInTextNL } from '../../utils/dates';
import { isRestTemplate } from '../history/sports';
import { lockLevel } from '../week/weekValidator';

const SOURCE = ['engine/horizonChange.ts'];

export interface HorizonDiffInput {
  /** The plan as it is now, and as it would be after the planning pass. */
  before: PlannedSession[];
  after: PlannedSession[];
  logs: Pick<SessionLog, 'plannedSessionId'>[];
  templates: SessionTemplate[];
  today: string;
  /** The day the plan ends after the change: that of the main goal. */
  goalDay?: string;
  /** Why, in plain words, for a change that is not about the goal day. */
  reason: string;
  /**
   * Without an end day: the first day after the rolling plan (rollingEnd.ts). A session that goes on or after it gets
   * that reason.
   */
  rollEnd?: string;
}

export interface HorizonDiff {
  items: PlanChangeItem[];
  /** Those of `items` that are about a training. Stored rest rows are empty days: written along, never counted. */
  trainings: PlanChangeItem[];
  /** What stays although it falls on or after the goal day, because you fixed it yourself. */
  notes: string[];
  counts: { moved: number; changed: number; added: number; removed: number };
  /** One sentence for the proposal. */
  consequences: string;
}

const day = (iso: string) => `${weekdayInTextNL(iso)} ${formatDateNL(iso)}`;

export function diffHorizon(input: HorizonDiffInput): HorizonDiff {
  const { before, after, today, goalDay, reason } = input;
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const nameById = new Map(input.templates.map((t) => [t.id, t.name]));
  const nameOf = (id: string) => nameById.get(id) ?? 'Training';
  const restIds = new Set(input.templates.filter(isRestTemplate).map((t) => t.id));
  const isRest = (s: PlannedSession) => restIds.has(s.templateId);
  const afterById = new Map(after.map((s) => [s.id, s]));
  const beforeIds = new Set(before.map((s) => s.id));
  const open = (s: PlannedSession) => s.scheduledDate >= today && !logged.has(s.id);
  const pastGoal = (date: string) => !!goalDay && date >= goalDay;
  const items: PlanChangeItem[] = [];
  const trainings: PlanChangeItem[] = [];
  // Counts the last item, unless it is about a rest row only.
  const count = (kind: keyof HorizonDiff['counts'], was: PlannedSession | undefined, now: PlannedSession | undefined) => {
    const [from, to] = [was && !isRest(was), now && !isRest(now)];
    if (!from && !to) return;
    trainings.push(items[items.length - 1]);
    counts[was && now ? (from && to ? kind : from ? 'removed' : 'added') : kind]++;
  };
  const counts = { moved: 0, changed: 0, added: 0, removed: 0 };

  for (const b of before) {
    const a = afterById.get(b.id);
    // A missed session that the proposal moves to today or later is a change too.
    const fetched = !!a && !logged.has(b.id) && b.status !== 'skipped' && a.status !== 'skipped' && b.scheduledDate < today && a.scheduledDate >= today;
    if (!open(b) && !fetched) continue;
    if (b.status === 'skipped') {
      if (a && a.status !== 'skipped') {
        items.push({ plannedSessionId: b.id, action: 'add', restore: true, newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, ...(a.plannedMinutes !== undefined ? { plannedMinutes: a.plannedMinutes } : {}), ...(a.madeShort ? { madeShort: a.madeShort } : {}), marks: marksOf(a), ...(b.leave && (a.leave?.role ?? 'dropped') === 'dropped' ? { leave: null } : {}), reason, generatedBy: SOURCE });
        count('added', undefined, a);
      }
      continue;
    }
    if (!a || a.status === 'skipped') {
      const why = pastGoal(b.scheduledDate) ? 'Na de dag van je hoofddoel staat er niets meer.'
        : input.rollEnd && b.scheduledDate >= input.rollEnd ? 'Hoort niet meer bij je plan. Je plan vult zich week voor week aan.' : reason;
      // Off the plan entirely, as the planning pass does it. Undo puts it back.
      items.push({ plannedSessionId: b.id, action: 'remove', restore: true, ...(a ? {} : { discard: true }), fromDate: b.scheduledDate, reason: why, generatedBy: SOURCE });
      count('removed', b, undefined);
      continue;
    }
    const otherTemplate = a.templateId !== b.templateId;
    const otherDay = a.scheduledDate !== b.scheduledDate;
    const otherLength = a.plannedMinutes !== b.plannedMinutes;
    if (!otherTemplate && !otherDay && !otherLength) continue;
    items.push({
      plannedSessionId: b.id, action: 'move', fromDate: b.scheduledDate, toDate: a.scheduledDate, restore: true,
      ...(otherTemplate ? { templateId: a.templateId } : {}),
      ...(a.plannedMinutes !== undefined ? { plannedMinutes: a.plannedMinutes } : {}),
      reason: otherTemplate ? `${nameOf(b.templateId)} wordt ${nameOf(a.templateId)}. ${reason}`.trim() : reason,
      generatedBy: SOURCE,
    });
    count(otherTemplate ? 'changed' : 'moved', b, a);
  }
  for (const a of after) {
    if (beforeIds.has(a.id) || a.status === 'skipped' || a.scheduledDate < today) continue;
    // A race has the length of its distance, and not the one of its template.
    items.push({ action: 'add', restore: true, newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, ...(a.plannedMinutes !== undefined ? { plannedMinutes: a.plannedMinutes } : {}), reason, generatedBy: SOURCE });
    count('added', undefined, a);
  }

  const notes: string[] = [];
  for (const a of after) {
    if (!open(a) || a.status === 'skipped' || isRest(a) || !pastGoal(a.scheduledDate) || lockLevel(a, logged, today) !== 1) continue;
    notes.push(`${nameOf(a.templateId)} op ${day(a.scheduledDate)} blijft staan, ook al valt hij na je doeldag: die zette je zelf vast. Haal hem zelf weg als hij niet meer past.`);
  }

  return { items, trainings, notes, counts, consequences: describeCounts(counts) };
}

const n = (count: number, one: string, many: string) => (count === 1 ? `1 ${one}` : `${count} ${many}`);

/**
 * The heading when no session changes. The proposal sheet compares with it, so that it never says the same in a
 * second sentence.
 */
export const NO_PLAN_CHANGE = 'Je planning hoeft niet te veranderen.';

/** Closes the sentence with the counts. */
export const WHAT_STAYS = 'Wat je al deed en wat je zelf vastzette blijft staan.';

/**
 * `lengths`: the trainings that stay on their day and only get another length, so not among the counts. `loads`: the ones
 * that only get another climb or pack.
 */
export function describeCounts(c: HorizonDiff['counts'], lengths = 0, loads = 0): string {
  const parts: string[] = [];
  if (c.removed) parts.push(n(c.removed, 'training vervalt', 'trainingen vervallen'));
  if (c.changed) parts.push(n(c.changed, 'training wordt een andere training', 'trainingen worden een andere training'));
  if (c.moved) parts.push(inDutch(() => weekText.lengths.movedOrLength(c.moved + lengths)));
  else if (lengths) parts.push(inDutch(() => weekText.lengths.otherLength(lengths)));
  if (loads) parts.push(inDutch(() => weekText.lengths.otherLoad(loads)));
  if (c.added) parts.push(n(c.added, 'training komt erbij', 'trainingen komen erbij'));
  if (parts.length === 0) return NO_PLAN_CHANGE;
  const text = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} en ${parts[parts.length - 1]}`;
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}. ${WHAT_STAYS}`;
}
