// Changing the rest day is a proposal with Akkoord. The sessions that the system planned get the day of their slot in
// the new spread, and then the planning run goes over them. They stay the system's own, without a lock or a fixed
// length, so a later week check may still move them. What you moved, skipped or accepted, logged sessions and past days
// stay.

import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, isoWeekday, mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { inDutch } from '../../text/language';
import { weekText } from '../../text/week';
import { makeId } from '../../utils/id';
import { patternSlotOf } from '../planning/programLayout';
import { settledPass, type PlanPassContext } from '../planning/planPass';
import { marksOf } from '../planning/rowMarks';
import { tooEarlyFor } from './openDays';
import type { Finding } from './weekValidator';

const SOURCE = ['engine/restDayProposal.ts'];

export interface RelayoutInput {
  today: string;
  // The day of the main goal: nothing is laid out on it or after it.
  anchor?: string;
  // The first day something new may go on (engine/today/eveningBefore.ts). Absent: today.
  placeFrom?: string;
  logged: Set<string | undefined>;
  // The weekday of each pattern slot for the new rest day.
  slotDays: Map<string, number>;
  templates: readonly SessionTemplate[];
}

/**
 * Every open session that the system planned, on the day its slot has for the new rest day, inside its own week.
 * Returns only the rows that change.
 */
export function relayoutForRestDay(sessions: PlannedSession[], input: RelayoutInput): PlannedSession[] {
  const out: PlannedSession[] = [];
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  for (const s of sessions) {
    if (s.scheduledDate < input.today || input.logged.has(s.id) || s.status === 'moved' || s.lock || s.leave) continue;
    const to = input.slotDays.get(patternSlotOf(s.templateId));
    if (!to || isoWeekday(s.scheduledDate) === to) continue;
    const date = addDays(mondayOfWeek(s.scheduledDate), to - 1);
    if (date < (input.placeFrom ?? input.today) || (input.anchor && date >= input.anchor)) continue;
    // Just after illness nothing heavy goes to a calm day: it stays where it is, and the planning run finds it a day if needed.
    if (tooEarlyFor(date, byId.get(s.templateId))) continue;
    // A leg swap of the race block starts over: no mark, and the full length again.
    const { raceBlock: mark, ...rest } = s;
    const fresh: PlannedSession = { ...rest, scheduledDate: date, weekStartDate: mondayOfWeek(date) };
    if (mark?.short) delete fresh.plannedMinutes;
    out.push(fresh);
  }
  return out;
}

export interface RestDayPlanInput {
  restDay: number;
  sessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  anchor?: string;
  // The planning run with the new rest day. Its `slotDays` are used for the layout.
  context: PlanPassContext;
}

export interface RestDayPlan {
  restDay: number;
  proposal: PlanChangeProposal;
  // How many of the changes fall in this week and the next.
  near: number;
  // What the week check still finds after the planning run.
  remaining: Finding[];
}

const upper = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

/**
 * The first sentence of the proposal: which training stood on the new rest day and where it goes. Each kind of
 * training is named once, by its next time. A training that stays on the new rest day is only in the list.
 */
export function movedFromRestDay(changes: PlanChangeItem[], restDay: number, templateOf: (plannedSessionId: string) => string | undefined): string[] {
  const seen = new Set<string>();
  const byTarget = new Map<number, string[]>();
  for (const c of changes) {
    if (c.action !== 'move' || !c.fromDate || !c.toDate || !c.plannedSessionId || isoWeekday(c.fromDate) !== restDay || isoWeekday(c.toDate) === restDay) continue;
    const name = templateOf(c.plannedSessionId);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const to = isoWeekday(c.toDate);
    byTarget.set(to, [...(byTarget.get(to) ?? []), name]);
  }
  const from = weekdayLongNL(addDays('2026-01-05', restDay - 1));
  return [...byTarget].map(([to, names]) => {
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}` : names[0];
    return `${upper(list)} ${names.length > 1 ? 'gaan' : 'gaat'} van ${from} naar ${weekdayLongNL(addDays('2026-01-05', to - 1))}.`;
  });
}

export function planRestDayChange(input: RestDayPlanInput): RestDayPlan {
  const { restDay, sessions, logs, today, anchor, context } = input;
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const relaid = new Map(relayoutForRestDay(sessions, { today, placeFrom: context.placeFrom, anchor, logged, slotDays: context.slotDays ?? new Map(), templates: input.templates }).map((s) => [s.id, s]));
  const start = sessions.map((s) => relaid.get(s.id) ?? s);
  let drafts = 0;
  const result = settledPass(start, { ...context, newId: () => `restday-draft-${++drafts}` });
  const after = new Map(result.sessions.map((s) => [s.id, s]));
  const stored = new Set(sessions.map((s) => s.id));
  const open = (s: PlannedSession) => s.scheduledDate >= today && !logged.has(s.id);
  const day = (iso: string) => `${weekdayLongNL(iso)} ${Number(iso.slice(8, 10))}`;
  const nameOf = new Map(input.templates.map((t) => [t.id, t.name]));
  const lengthOf = (a: PlannedSession) => ({ ...(a.plannedMinutes !== undefined ? { plannedMinutes: a.plannedMinutes } : {}), ...(a.madeShort ? { madeShort: a.madeShort } : {}) });
  const items: PlanChangeItem[] = [];

  for (const s of sessions) {
    if (!open(s)) continue;
    const a = after.get(s.id);
    if (s.status === 'skipped') {
      if (a && a.status !== 'skipped') items.push({ plannedSessionId: s.id, action: 'add', newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, ...lengthOf(a), marks: marksOf(a), reason: 'Past weer in de week met je nieuwe rustdag.', generatedBy: SOURCE });
      continue;
    }
    if (!a || a.status === 'skipped') {
      items.push({ plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, reason: 'Past niet meer in de week met je nieuwe rustdag.', generatedBy: SOURCE });
      continue;
    }
    if (a.scheduledDate === s.scheduledDate && a.plannedMinutes === s.plannedMinutes && a.templateId === s.templateId) continue;
    const otherKind = a.templateId !== s.templateId;
    items.push({
      plannedSessionId: s.id, action: 'move', fromDate: s.scheduledDate, toDate: a.scheduledDate,
      // Where the system plans it: not fixed in place, and a length of its own only when the run gives one.
      restore: true, ...(otherKind ? { templateId: a.templateId } : {}), ...lengthOf(a), marks: marksOf(a),
      reason: a.scheduledDate !== s.scheduledDate ? `Van ${day(s.scheduledDate)} naar ${day(a.scheduledDate)}: je nieuwe rustdag.`
        : otherKind ? inDutch(() => weekText.otherKind.restDay(nameOf.get(s.templateId) ?? s.templateId, nameOf.get(a.templateId) ?? a.templateId)) : 'Andere lengte in de week met je nieuwe rustdag.',
      generatedBy: SOURCE,
    });
  }
  for (const a of result.sessions) {
    if (stored.has(a.id) || a.status === 'skipped' || a.scheduledDate < today) continue;
    items.push({ action: 'add', newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, ...lengthOf(a), marks: marksOf(a), reason: 'Nieuw in de week met je nieuwe rustdag.', generatedBy: SOURCE });
  }

  const templateOfSession = new Map(sessions.map((s) => [s.id, s.templateId]));
  const moved = movedFromRestDay(items, restDay, (id) => nameOf.get(templateOfSession.get(id) ?? ''));
  const nearEnd = addDays(mondayOfWeek(today), 13);
  const near = items.filter((i) => (i.fromDate ?? i.toDate ?? '') <= nearEnd).length;
  const name = weekdayLongNL(addDays('2026-01-05', restDay - 1));
  const proposal: PlanChangeProposal = {
    id: makeId('planchange'),
    trigger: 'availability_changed',
    issue: `Rustdag naar ${name}`,
    changes: items,
    alternatives: [],
    consequences: items.length === 0
      ? 'Je planning hoefde niet te veranderen.'
      : `${[`Je rustdag wordt ${name}.`, ...moved].join(' ')} ${items.length === 1 ? 'Eén training schuift' : `${items.length} trainingen schuiven`} naar de dag die ze in de week met je nieuwe rustdag hebben, met genoeg afstand tussen zware dagen.`,
    explanation: 'Een andere rustdag verandert je planning nooit ongemerkt. Je ziet eerst wat er verschuift, ook deze week; het gaat pas in na jouw akkoord. Wat je zelf verplaatste of al afvinkte blijft staan.',
    createdAt: new Date().toISOString(),
  };
  return { restDay, proposal, near, remaining: result.remaining };
}

/**
 * There is never a rest day without its layout. `commit` stores the layout and the rest day in one write, all or
 * nothing, and then runs the planning run, which so already sees the new rest day. Only when nothing moves the rest
 * day is stored by itself. False when the layout no longer fits and nothing was stored.
 */
export async function applyRestDayInOrder(
  plan: RestDayPlan,
  deps: {
    commit: () => Promise<boolean>;
    storeRestDay: (restDay: number) => Promise<void>;
    showUnchanged: () => Promise<void>;
  },
): Promise<boolean> {
  if (!plan.proposal.changes.some((c) => c.action !== 'keep')) {
    await deps.storeRestDay(plan.restDay);
    await deps.showUnchanged();
    return true;
  }
  return deps.commit();
}
