// ASCEND: changing your rest day is a proposal with Akkoord, never a silent
// change of the planning (Doorloop, punt 5). The new rest day gives every
// session the system planned the day its place in the week has in the new
// spread (relayoutForRestDay, the same step the sync used to run on its own),
// then the rest of the planning run (engine/planPass.ts) with the new rest day.
// What differs from the stored plan becomes the items of a PlanChangeProposal,
// so the proposal sheet shows the real change and its count, this week
// included, and nothing changes before Akkoord.
//
// The sessions keep being the system's own: the items put them where the
// system plans them (restore, no lock and no fixed length), so a later week
// check may still move them. What you moved or skipped yourself, what an
// accepted proposal fixed, a tocht's sessions, logged sessions and past days
// stay where they are.
//
// Pure: no React, no IndexedDB.

import type { PlanChangeItem, PlanChangeProposal } from '../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { addDays, isoWeekday, mondayOfWeek, weekdayLongNL } from '../utils/dates';
import { makeId } from '../utils/id';
import { patternSlotOf } from './programLayout';
import { planPass, type PlanPassContext } from './planPass';
import type { Finding } from './weekValidator';

const SOURCE = ['engine/restDayProposal.ts'];

export interface RelayoutInput {
  today: string;
  // The main goal's day: nothing is laid out on or after it.
  anchor?: string;
  logged: Set<string | undefined>;
  // The weekday of each pattern slot for the new rest day (engine/planPass.ts#patternDays).
  slotDays: Map<string, number>;
}

// Every open session the system planned on the day its slot has for the new
// rest day, within its own week. Only the rows that change are returned.
export function relayoutForRestDay(sessions: PlannedSession[], input: RelayoutInput): PlannedSession[] {
  const out: PlannedSession[] = [];
  for (const s of sessions) {
    if (s.scheduledDate < input.today || input.logged.has(s.id) || s.status === 'moved' || s.lock || s.leave) continue;
    const to = input.slotDays.get(patternSlotOf(s.templateId));
    if (!to || isoWeekday(s.scheduledDate) === to) continue;
    const date = addDays(mondayOfWeek(s.scheduledDate), to - 1);
    if (date < input.today || (input.anchor && date >= input.anchor)) continue;
    // A leg swap of the race block starts over: no marker, and the full length again.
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
  // The planning run with the new rest day (its slotDays are used for the layout).
  context: PlanPassContext;
}

export interface RestDayPlan {
  restDay: number;
  proposal: PlanChangeProposal;
  // How many of the changes fall in this week and the next (the rest are later weeks).
  near: number;
  // What the week check still finds after the planning run (engine/restDayAdvice.ts compares it with the rest day of now).
  remaining: Finding[];
}

const upper = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

// De eerste zin van het voorstel: de training die op de nieuwe rustdag stond en waar die heen gaat. Per soort training
// één keer (de eerstvolgende), dus "Bovenlichaam B gaat van vrijdag naar maandag." en niet elke week opnieuw. Een
// training die op de nieuwe rustdag blijft staan komt hier niet in; die staat dan wel in de lijst.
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
  const relaid = new Map(relayoutForRestDay(sessions, { today, anchor, logged, slotDays: context.slotDays ?? new Map() }).map((s) => [s.id, s]));
  const start = sessions.map((s) => relaid.get(s.id) ?? s);
  let drafts = 0;
  const result = planPass(start, { ...context, newId: () => `restday-draft-${++drafts}` });
  const after = new Map(result.sessions.map((s) => [s.id, s]));
  const stored = new Set(sessions.map((s) => s.id));
  const open = (s: PlannedSession) => s.scheduledDate >= today && !logged.has(s.id);
  const day = (iso: string) => `${weekdayLongNL(iso)} ${Number(iso.slice(8, 10))}`;
  const items: PlanChangeItem[] = [];

  for (const s of sessions) {
    if (!open(s)) continue;
    const a = after.get(s.id);
    if (s.status === 'skipped') {
      if (a && a.status !== 'skipped') items.push({ plannedSessionId: s.id, action: 'add', newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, reason: 'Past weer in de week met je nieuwe rustdag.', generatedBy: SOURCE });
      continue;
    }
    if (!a || a.status === 'skipped') {
      items.push({ plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, reason: 'Past niet meer in de week met je nieuwe rustdag.', generatedBy: SOURCE });
      continue;
    }
    if (a.scheduledDate === s.scheduledDate && a.plannedMinutes === s.plannedMinutes && a.templateId === s.templateId) continue;
    items.push({
      plannedSessionId: s.id, action: 'move', fromDate: s.scheduledDate, toDate: a.scheduledDate,
      // Where the system plans it: not fixed in place, its own length only when the run gives one.
      restore: true, ...(a.plannedMinutes !== undefined ? { plannedMinutes: a.plannedMinutes } : {}),
      reason: a.scheduledDate !== s.scheduledDate ? `Van ${day(s.scheduledDate)} naar ${day(a.scheduledDate)}: je nieuwe rustdag.` : 'Andere lengte in de week met je nieuwe rustdag.',
      generatedBy: SOURCE,
    });
  }
  for (const a of result.sessions) {
    if (stored.has(a.id) || a.status === 'skipped' || a.scheduledDate < today) continue;
    items.push({ action: 'add', newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, reason: 'Nieuw in de week met je nieuwe rustdag.', generatedBy: SOURCE });
  }

  const nameOf = new Map(input.templates.map((t) => [t.id, t.name]));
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

// After Akkoord: first the new layout, then the rest day itself (and
// appliedRestDay), and only then the planning run. A layout that could not be
// stored (storage full, a refusal) leaves the rest day as it was, so there is
// never a rest day without its layout. `commit` writes the plan, calls
// `afterWrites` once the rows are stored and then runs the planning run, so
// that run already sees the new rest day.
export async function applyRestDayInOrder(
  plan: RestDayPlan,
  deps: {
    commit: (afterWrites: () => Promise<void>) => Promise<boolean>;
    storeRestDay: (restDay: number) => Promise<void>;
    showUnchanged: () => Promise<void>;
  },
): Promise<boolean> {
  if (!plan.proposal.changes.some((c) => c.action !== 'keep')) {
    await deps.storeRestDay(plan.restDay);
    await deps.showUnchanged();
    return true;
  }
  let stored = false;
  const committed = await deps.commit(async () => {
    await deps.storeRestDay(plan.restDay);
    stored = true;
  });
  return committed && stored;
}
