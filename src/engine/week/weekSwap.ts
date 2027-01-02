// Swapping the days of two trainings in one week. A swap is two moves at once and not a new rule: who may swap is who
// may be dragged (`dragEligibility`), and clashes come from the same functions as a move. A clean swap is applied at
// once, with Ongedaan maken. Otherwise the sheet asks for Akkoord and says plainly what clashes.

import { backOnOwnDayRow, movedRow } from '../running/testMoveRestore';
import type { PlanLock, PlannedSession, SessionTemplate } from '../../models/training';
import { findHeavyConflicts, isHeavyBeforeTest, isLegHeavyTemplate, isTestOnly, sharedHeavyAxes, testRestHours, tooCloseBeforeTest } from '../planning/scheduler';
import { dayHasTime, type ScheduleProposal } from '../planning/scheduleProposals';
import { needsYourLock, trekWalkOn } from './leave';
import { keptDay, moveRules } from './moveSuggestions';
import { NO_GYM_ASK } from '../forge/exercises/noGymGuard';
import { DAY_CAUSE_TEXT } from './dayRules';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { hasRole } from '../planning/templateRoles';
import { weekConcerns } from './weekConcerns';
import type { CheckInput } from './weekValidator';
import { dayOrder } from './dayOrder';
import { dayTitle, dragEligibility, leaveAskReason, PLACED_ASK_REASON, type DayVerdict, type DragContext, type MoveDecision } from './weekDrag';
import { addDays, formatDateNL, mondayOfWeek, weekdayLongNL, weekdayOf } from '../../utils/dates';
import { countedBudget } from './timeBudget';

export const SWAP_TEST = 'Een testloop ruil je alleen met Akkoord.';
const SWAP_LEAVE = 'Deze training schoof opzij voor je vakantie. Ruil je hem, dan blijft hij op de nieuwe dag staan.';
const SWAP_PLACED = 'Je periode zette deze training hier neer. Ruil je hem, dan blijft hij bij je periode horen: haal je die weg, dan gaat hij mee.';
export const SWAP_LEGS = 'Twee beendagen achter elkaar.';
// The short question under the finger. The chip only says "Ruilen", the line and the sheet name the other training.
const SWAP_DROP_ASK = 'Als je loslaat, komt eerst de vraag.';
const UNSET_DAY_PAIRING_CAP_MINUTES = 120;

const dayLower = (date: string) => `${weekdayLongNL(date)} ${formatDateNL(date)}`;
// The line under the finger names the day once: in the heading, or in the sentence itself when that already does.
function onceOn(said: string, date: string): string {
  const title = dayTitle(date);
  if (said.startsWith(title)) return said;
  const lower = dayLower(date);
  return `${title}. ${said.replace(` op ${lower}`, '')}`;
}

export type SwapCheck =
  | { ok: false; line: string }
  // `asks` holds the plain facts that make it a question, and is empty for a clean swap. `hard` means one of them is a
  // clash, your rest day or too little time, and then Liever niet is the main button. `clash` is a heavy clash, which
  // already says what two heavy leg days in a row would say. `hints` are quiet facts that ask nothing.
  | { ok: true; asks: string[]; hard: boolean; clash: boolean; hints: string[]; proposal: ScheduleProposal };

/**
 * Whether `aId` may swap with `bId`, and what the week says afterwards. Both may move, stand on different days of
 * the same week, and neither lands on a closed day.
 */
export function checkSwap(ctx: DragContext, aId: string, bId: string): SwapCheck {
  const templateById = new Map(ctx.templates.map((t) => [t.id, t]));
  const a = ctx.sessions.find((s) => s.id === aId);
  const b = ctx.sessions.find((s) => s.id === bId);
  const ta = a ? templateById.get(a.templateId) : undefined;
  const tb = b ? templateById.get(b.templateId) : undefined;
  if (!a || !b || !ta || !tb || a.id === b.id) return { ok: false, line: 'Die training staat niet meer in je week.' };
  if (a.scheduledDate === b.scheduledDate) return { ok: false, line: 'Die twee staan al op dezelfde dag.' };
  if (mondayOfWeek(a.scheduledDate) !== mondayOfWeek(b.scheduledDate)) return { ok: false, line: 'Ruilen kan alleen binnen één week.' };
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  const ea = dragEligibility(a, ta, { logged: logged.has(a.id), today: ctx.asOf, periods: ctx.move.leave });
  const eb = dragEligibility(b, tb, { logged: logged.has(b.id), today: ctx.asOf, periods: ctx.move.leave });
  if (!ea.ok || !eb.ok || trekWalkOn(a, ctx.move.leave) || trekWalkOn(b, ctx.move.leave)) return { ok: false, line: 'Deze training kan niet van dag ruilen.' };

  // Where each of the two goes, and what already stands there without the two themselves.
  const legs = [
    { s: a, t: ta, to: b.scheduledDate, ask: ea.askAlways },
    { s: b, t: tb, to: a.scheduledDate, ask: eb.askAlways },
  ];
  const rest = ctx.sessions.filter((s) => s.id !== a.id && s.id !== b.id && s.status !== 'skipped');
  // A closed day gives its reason from the same table as dragging.
  const rules = moveRules(ctx.move, ctx.asOf);
  for (const leg of legs) {
    const kept = keptDay(ctx.move, leg.t, leg.to, ctx.asOf, rules);
    if (kept && kept.asks.length === 0) return { ok: false, line: `${dayTitle(leg.to)} ${DAY_CAUSE_TEXT[kept.reason].kept}.` };
    if (rest.filter((s) => s.scheduledDate === leg.to).length >= 2) return { ok: false, line: `${dayTitle(leg.to)} zit vol.` };
  }

  const asks: string[] = [];
  let clash = false;
  // The same check as for a move, on the week as it is after the swap. Every pair once.
  const simulated = ctx.sessions.map((s) => (s.id === a.id ? { ...s, scheduledDate: b.scheduledDate } : s.id === b.id ? { ...s, scheduledDate: a.scheduledDate } : s));
  const told = new Set<string>();
  for (const leg of legs) {
    const conflicts = findHeavyConflicts(leg.s.id, leg.t, leg.to, simulated, templateById, ctx.logs)
      .filter((c) => !told.has([leg.s.id, c.id].sort().join('|')));
    if (conflicts.length === 0) continue;
    clash = true;
    conflicts.forEach((c) => told.add([leg.s.id, c.id].sort().join('|')));
    const others = conflicts.flatMap((c) => { const t = templateById.get(c.templateId); return t ? [t] : []; });
    const test = hasRole(leg.t, 'test') || others.some((t) => hasRole(t, 'test'));
    const legsBoth = others.some((t) => sharedHeavyAxes(leg.t, t).includes('lowerBodyLoad') || (isLegHeavyTemplate(leg.t) && isLegHeavyTemplate(t)));
    // Rest before a test: a heavy day too close before it names the hours.
    const restClash = conflicts.some((c) => {
      const ct = templateById.get(c.templateId);
      const cDate = simulated.find((x) => x.id === c.id)?.scheduledDate ?? c.scheduledDate;
      return !!ct && ((isTestOnly(leg.t) && isHeavyBeforeTest(ct) && tooCloseBeforeTest(cDate, leg.to)) || (isTestOnly(ct) && isHeavyBeforeTest(leg.t) && tooCloseBeforeTest(leg.to, cDate)));
    });
    const rule = restClash ? ` Liefst ${testRestHours()} uur tussen een zware dag en je test.` : test ? ' Je test heeft frisse benen nodig.' : legsBoth ? ' Liefst 48 uur ertussen.' : '';
    // With the same name as the training itself, the day is added, or it reads as too close to itself.
    const otherNames = conflicts.flatMap((c) => {
      const t = templateById.get(c.templateId);
      if (!t) return [];
      const d = simulated.find((x) => x.id === c.id)?.scheduledDate ?? c.scheduledDate;
      return [t.name === leg.t.name ? `${t.name} van ${weekdayLongNL(d)} ${Number(d.slice(8, 10))}` : t.name];
    });
    asks.push(`${leg.t.name} op ${dayLower(leg.to)} valt dicht op ${otherNames.join(' en ')}.${rule}`);
  }
  for (const leg of legs) {
    const kept = keptDay(ctx.move, leg.t, leg.to, ctx.asOf, rules);
    if (kept?.asks.includes('rest')) asks.push(`${dayTitle(leg.to)} is je rustdag.`);
    // Without a gym, with a cold or while building back up a swap is allowed, with the question first, also on your
    // rest day.
    for (const c of kept?.asks ?? []) {
      const ask = c === 'rest' ? undefined : DAY_CAUSE_TEXT[c].ask;
      if (ask) asks.push(`${leg.t.name} op ${dayLower(leg.to)}: ${ask.charAt(0).toLowerCase()}${ask.slice(1)}`);
    }
  }
  // Does the time fit on the new day?
  for (const leg of legs) {
    const there = rest.filter((s) => s.scheduledDate === leg.to);
    if (dayHasTime(leg.to, leg.t, there, templateById, ctx.program, ctx.dailyTimeBudget, ctx.sameDayPairingPreference, ctx.asOf)) continue;
    const own = resolveEffectiveFullDuration(leg.t, leg.to, ctx.program);
    if (there.length === 0) { asks.push(`${leg.t.name} duurt ${own} min, meer dan je op ${dayLower(leg.to)} wilt trainen.`); continue; }
    const total = own + there.reduce((sum, s) => { const t = templateById.get(s.templateId); return t ? sum + resolveEffectiveFullDuration(t, leg.to, ctx.program) : sum; }, 0);
    const askedFits = ctx.sameDayPairingPreference !== 'never' && !countedBudget(ctx.dailyTimeBudget, weekdayOf(leg.to)) && total <= UNSET_DAY_PAIRING_CAP_MINUTES;
    if (askedFits) continue;
    asks.push(ctx.sameDayPairingPreference === 'never' ? 'Je wilt geen twee trainingen op één dag.' : `Samen ${total} min op ${dayLower(leg.to)}, meer dan je die dag wilt trainen.`);
  }
  const hard = asks.length > 0;
  // Two trainings together on a day you had better not combine: the quiet fact, as with dragging.
  const hints: string[] = [];
  for (const leg of legs) {
    const there = simulated.filter((s) => s.id !== leg.s.id && s.status !== 'skipped' && s.scheduledDate === leg.to);
    if (there.length === 0) continue;
    const advice = dayOrder([...there, { ...leg.s, scheduledDate: leg.to }], simulated.filter((s) => s.scheduledDate === addDays(leg.to, 1)), templateById);
    if (!advice?.avoid) continue;
    const names = there.flatMap((s) => { const t = templateById.get(s.templateId); return t ? [t.name] : []; }).join(' en ');
    hints.push(`${leg.t.name} komt op ${dayLower(leg.to)} samen met ${names}. Beter niet op één dag.`);
  }
  for (const leg of legs) {
    if (leg.ask === true) { if (!asks.includes(SWAP_TEST)) asks.push(SWAP_TEST); }
    else if (leg.ask) { const text = leg.ask === PLACED_ASK_REASON ? SWAP_PLACED : leg.s.leave ? leaveAskReason({ ...leg.s, leave: leg.s.leave }, leg.t, ctx.move.leave, 'Ruil') : SWAP_LEAVE; if (!asks.includes(text)) asks.push(text); }
  }

  const proposal: ScheduleProposal = {
    changes: legs.map((leg) => ({ sessionId: leg.s.id, templateId: leg.t.id, templateName: leg.t.name, fromDate: leg.s.scheduledDate, toDate: leg.to })),
    reason: asks.length > 0 ? asks.join(' ') : `${ta.name} en ${tb.name} ruilen van dag.`,
    resolved: !hard,
    swap: true,
  };
  return { ok: true, asks, hard, clash, hints, proposal };
}

/**
 * The one decision for a swap, from the sheet and from dragging, built like that of a move. With a clash, Liever
 * niet is the main button and "Toch ruilen" the second choice (`resolved: false`). A test or a training that moved
 * aside for a holiday simply asks for Akkoord. `legsClose` is two heavy leg days in a row that the rules do not see
 * as a clash, and is not said again when a clash of the 48 hours already does.
 */
export function decideSwap(check: SwapCheck, opts: { legsClose?: boolean } = {}): MoveDecision {
  if (!check.ok) return { action: 'none', proposal: { changes: [], reason: check.line, resolved: false } };
  const legs = !!opts.legsClose && !check.clash;
  const asks = legs ? [SWAP_LEGS, ...check.asks] : check.asks;
  if (asks.length === 0) return { action: 'apply', proposal: check.proposal };
  return { action: 'ask', proposal: { ...check.proposal, resolved: !(check.hard || legs), reason: asks.join(' ') } };
}

export interface SwapOption {
  session: PlannedSession;
  template: SessionTemplate;
  // 'ok' fits without a question. 'warn' asks first, and the sheet says why.
  tone: 'ok' | 'warn';
  // The short line under the name in the sheet: "vraagt eerst Akkoord" or "beter niet op één dag".
  hint?: string;
}

/** The other trainings of the same week that this one can swap with, in the order of the days. */
export function swapOptions(ctx: DragContext, sessionId: string): SwapOption[] {
  const a = ctx.sessions.find((s) => s.id === sessionId);
  if (!a) return [];
  const monday = mondayOfWeek(a.scheduledDate);
  const templateById = new Map(ctx.templates.map((t) => [t.id, t]));
  return ctx.sessions
    .filter((s) => s.id !== a.id && s.scheduledDate !== a.scheduledDate && mondayOfWeek(s.scheduledDate) === monday)
    .sort((x, y) => x.scheduledDate.localeCompare(y.scheduledDate) || x.order - y.order)
    .flatMap((s): SwapOption[] => {
      const template = templateById.get(s.templateId);
      const check = checkSwap(ctx, a.id, s.id);
      if (!template || !check.ok) return [];
      const hint = check.asks.length > 0 ? 'vraagt eerst Akkoord' : check.hints.length > 0 ? 'beter niet op één dag' : undefined;
      return [{ session: s, template, tone: check.asks.length > 0 ? 'warn' : 'ok', ...(hint ? { hint } : {}) }];
    });
}

/**
 * While dragging, a day with exactly one training that may move becomes Ruilen instead of "Samen met". With more
 * trainings, or one that may not move, the day stays as `dayVerdicts` saw it.
 */
export function withSwapVerdicts(ctx: DragContext, sessionId: string, verdicts: DayVerdict[]): DayVerdict[] {
  const a = ctx.sessions.find((s) => s.id === sessionId);
  const templateById = new Map(ctx.templates.map((t) => [t.id, t]));
  const ta = a ? templateById.get(a.templateId) : undefined;
  if (!a || !ta) return verdicts;
  const logged = new Set(ctx.logs.map((l) => l.plannedSessionId));
  if (!dragEligibility(a, ta, { logged: logged.has(a.id), today: ctx.asOf }).ok) return verdicts;
  return verdicts.map((v) => {
    if (v.date === a.scheduledDate || v.date < ctx.asOf) return v;
    const there = ctx.sessions.filter((s) => s.id !== a.id && s.status !== 'skipped' && s.scheduledDate === v.date);
    if (there.length !== 1) return v;
    const b = there[0];
    const tb = templateById.get(b.templateId);
    if (!tb || !dragEligibility(b, tb, { logged: logged.has(b.id), today: ctx.asOf }).ok) return v;
    const check = checkSwap(ctx, a.id, b.id);
    if (!check.ok) return v;
    const asks = check.asks.join(' ');
    // The line under the finger holds only the most important fact, and needing the gym goes before spacing. The sheet
    // after letting go names them all, because the full text is too long at 360 px.
    const said = check.asks.find((x) => x.toLowerCase().includes(NO_GYM_ASK.toLowerCase().slice(0, -1))) ?? check.asks[0];
    const hints = check.hints.length > 0 ? ` ${check.hints.join(' ')}` : '';
    return {
      date: v.date,
      kind: 'swap',
      droppable: true,
      tone: asks ? 'warn' : 'ok',
      // Always short: the chip hangs over the row and must not touch the title at 360 px.
      chip: 'Ruilen',
      line: asks ? `${onceOn(said, v.date)} ${SWAP_DROP_ASK}` : `${dayTitle(v.date)}. Ruilen met ${tb.name}, die gaat naar ${dayLower(a.scheduledDate)}.${hints}`,
      ask: !!asks,
      ...(asks ? { askReason: asks } : {}),
      swapWithId: b.id,
    };
  });
}

/**
 * The two rows after the swap, as a move writes them: your lock and where it came from. Back on its own day a row
 * belongs to the plan again, without a lock, unless it was already fixed on that day (`wasYours`).
 */
export function swapRows(a: PlannedSession, b: PlannedSession, lock: PlanLock, heavy: (templateId: string) => boolean = () => false): [PlannedSession, PlannedSession] {
  const moved = (s: PlannedSession, to: string): PlannedSession => ({
    ...(to === s.movedFromDate ? backOnOwnDayRow(s, to, needsYourLock(to, heavy(s.templateId)) ? lock : undefined) : movedRow(s, to, lock)),
    weekStartDate: mondayOfWeek(to),
  });
  return [moved(a, b.scheduledDate), moved(b, a.scheduledDate)];
}

/**
 * Whether the swap gives two heavy leg days in a row that the week check reports and that were not there before.
 * The same check as `legsCloseAfterMove`, with both moved.
 */
export function legsCloseAfterSwap(input: CheckInput, aId: string, bId: string): boolean {
  const a = input.sessions.find((s) => s.id === aId);
  const b = input.sessions.find((s) => s.id === bId);
  if (!a || !b) return false;
  const weekStart = mondayOfWeek(a.scheduledDate);
  const pairs = (sessions: PlannedSession[]) => new Set(weekConcerns({ ...input, sessions }, weekStart)
    .filter((c) => c.rule === 'LEG-SPACING' && (c.finding.sessionIds.includes(aId) || c.finding.sessionIds.includes(bId)))
    .map((c) => [...c.finding.sessionIds].sort().join(',')));
  const before = pairs(input.sessions);
  const lock = { by: 'user' as const, at: 'voorbeeld' };
  const after = input.sessions.map((s) => (s.id === aId
    ? { ...s, scheduledDate: b.scheduledDate, weekStartDate: weekStart, status: 'moved' as const, lock }
    : s.id === bId ? { ...s, scheduledDate: a.scheduledDate, weekStartDate: weekStart, status: 'moved' as const, lock } : s));
  return [...pairs(after)].some((p) => !before.has(p));
}
