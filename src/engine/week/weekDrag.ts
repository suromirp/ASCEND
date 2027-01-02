// Dragging a training in Week. Dragging is a faster hand and not a new rule: who may be dragged, what each day says and
// what letting go does all come from the rules that exist (the lock, the 48 hours between heavy leg days, the rest day,
// the free days).

import { dayIsOpen } from './openDays';
import { weekText } from '../../text/week';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { LeaveKind, LeavePeriod, PlannedLeaveMark } from '../../models/leave';
import type { Program } from '../../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import { dayOrder } from './dayOrder';
import { findHeavyConflicts, HEAVY_AXIS_LABEL, isHeavyBeforeTest, isTestOnly, sharedHeavyAxes, testRestHours, tooCloseBeforeTest } from '../planning/scheduler';
import { dayHasTime, type ScheduleProposal } from '../planning/scheduleProposals';
import { firstSentence, keptAskLine, keptDay, moveRules, type KeptReason, type MoveContext, type MoveSuggestion } from './moveSuggestions';
import { DAY_CAUSE_TEXT } from './dayRules';
import { resolveEffectiveFullDuration } from '../planning/substitutions';
import { lockLevel } from './weekValidator';
import { weekConcerns } from './weekConcerns';
import type { CheckInput, CheckRule } from './weekValidator';
import { hasRole } from '../planning/templateRoles';
import { addDays, isoWeekday, mondayOfWeek, weekdayLongNL, weekdayOf, formatDateNL, weekDates } from '../../utils/dates';
import { capitalize } from '../../utils/capitalize';
import { countedBudget } from './timeBudget';

type DragRefusal = 'history' | 'skipped' | 'rest' | 'race' | 'leave';
// `askAlways` is true for a test, which has its own sentence, or the sentence that the Akkoord sheet shows.
export type DragEligibility = { ok: true; askAlways: boolean | string } | { ok: false; reason: DragRefusal };

/**
 * Never what is logged or past, a skipped training, a rest day or recovery walk, or a race, which moves through its
 * goal on Ascend. A test may be dragged, but letting go always asks. With `periods`, the stored periods, the
 * sentence names the period that moved the training. Without them it says "je vakantie".
 */
export function dragEligibility(session: PlannedSession, template: SessionTemplate, args: { logged: boolean; today: string; periods?: LeavePeriod[] }): DragEligibility {
  const loggedIds = new Set<string | undefined>(args.logged ? [session.id] : []);
  if (lockLevel(session, loggedIds, args.today) === 0) return { ok: false, reason: 'history' };
  if (session.status === 'skipped') return { ok: false, reason: 'skipped' };
  if (template.type === 'recovery') return { ok: false, reason: 'rest' };
  if (hasRole(template, 'race')) return { ok: false, reason: 'race' };
  // What a period placed or moved aside may be dragged, always with Akkoord. The mark of the period stays, so the
  // training goes when the period goes. What the period dropped is skipped and has no grip.
  if (session.leave) return { ok: true, askAlways: session.leave.role === 'placed' ? PLACED_ASK_REASON : leaveAskReason({ ...session, leave: session.leave }, template, args.periods) };
  return { ok: true, askAlways: hasRole(template, 'test') };
}

// 'swap': the day holds exactly one training that may move, and letting go trades their days. 'ask': another reason
// that asks first, such as a cold or building back up after an illness.
type DayVerdictKind = 'origin' | 'free' | 'shared' | 'tight' | 'clash' | 'rest' | 'nogym' | 'ask' | 'blocked' | 'swap';

export interface DayVerdict {
  date: string;
  kind: DayVerdictKind;
  droppable: boolean;
  // 'ok' is a day that fits, 'warn' is your choice or a proposal that follows, and 'none' cannot take the training.
  tone: 'ok' | 'warn' | 'none';
  // At most 28 characters, on the day itself.
  chip: string;
  // The whole sentence, the plain fact first, at the bottom of the screen and for the screen reader.
  line: string;
  // Letting go opens the sheet with Akkoord, with this reason in it.
  ask: boolean;
  askReason?: string;
  // For a swap: the training that goes the other way.
  swapWithId?: string;
  // The concerns this day already names itself, so the preview after letting go does not name them again.
  skipRules?: CheckRule[];
}

function skipFor(asks: readonly KeptReason[]): CheckRule[] {
  const out: CheckRule[] = [];
  if (asks.includes('off') || asks.includes('trek')) out.push('LEAVE-OFF');
  if (asks.includes('light')) out.push('LEAVE-LIGHT');
  if (asks.includes('rest')) out.push('REST-DAY');
  if (asks.includes('nogym')) out.push('NO-GYM');
  if (asks.includes('ill_light') || asks.includes('ramp')) out.push('ILL');
  return out;
}

export interface DragContext {
  // The week of the training and the weeks around it.
  sessions: PlannedSession[];
  templates: SessionTemplate[];
  logs: SessionLog[];
  program?: Program | null;
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
  asOf: string;
  move: MoveContext;
}

const CHIP_MAX = 28;
const UNSET_DAY_PAIRING_CAP_MINUTES = 120;

export const dayTitle = (date: string) => `${capitalize(weekdayLongNL(date))} ${formatDateNL(date)}`;
const fit = (...options: string[]) => options.find((o) => o.length <= CHIP_MAX) ?? options[options.length - 1].slice(0, CHIP_MAX);
const joinNames = (names: string[]) => names.join(' en ');

/**
 * What letting go would do on each day of the week. It uses the same functions as the suggested days of the action
 * sheet, and the texts of a closed day come from the same table (`DAY_CAUSE_TEXT`), so both ways say the same.
 */
export function dayVerdicts(ctx: DragContext, sessionId: string, weekStart: string): DayVerdict[] {
  const templateById = new Map(ctx.templates.map((t) => [t.id, t]));
  const session = ctx.sessions.find((s) => s.id === sessionId);
  const template = session ? templateById.get(session.templateId) : undefined;
  if (!session || !template) return [];
  const others = ctx.sessions.filter((s) => s.id !== sessionId && s.status !== 'skipped');
  const minutesOn = (date: string) => others
    .filter((s) => s.scheduledDate === date)
    .reduce((sum, s) => { const t = templateById.get(s.templateId); return t ? sum + resolveEffectiveFullDuration(t, date, ctx.program) : sum; }, 0);
  const ownMinutes = (date: string) => resolveEffectiveFullDuration(template, date, ctx.program);
  const fitsWhenAsked = (date: string) => ctx.sameDayPairingPreference !== 'never'
    && !countedBudget(ctx.dailyTimeBudget, weekdayOf(date))
    && minutesOn(date) + ownMinutes(date) <= UNSET_DAY_PAIRING_CAP_MINUTES;

  const rules = moveRules(ctx.move, ctx.asOf);
  return weekDates(mondayOfWeek(weekStart)).map((date): DayVerdict => {
    const day = dayTitle(date);
    if (date === session.scheduledDate) {
      // A missed training you catch up: its day is past, so it stood here and no longer stands here.
      if (date < ctx.asOf) return { date, kind: 'origin', droppable: true, tone: 'ok', chip: 'Hier stond hij', line: `${day}. Hier stond hij. Sleep naar vandaag of later om hem te verplaatsen.`, ask: false };
      return { date, kind: 'origin', droppable: true, tone: 'ok', chip: 'Hier staat hij nu', line: `${day}. Hier staat hij nu.`, ask: false };
    }
    if (date < ctx.asOf) {
      return { date, kind: 'blocked', droppable: false, tone: 'none', chip: 'Dag is voorbij', line: `${day} is al voorbij.`, ask: false };
    }
    const kept = keptDay(ctx.move, template, date, ctx.asOf, rules);
    if (kept && kept.asks.length === 0) {
      const t = DAY_CAUSE_TEXT[kept.reason];
      return { date, kind: 'blocked', droppable: false, tone: 'none', chip: t.chip, line: t.line(day), ask: false };
    }
    const there = others.filter((s) => s.scheduledDate === date);
    if (there.length >= 2) {
      return { date, kind: 'blocked', droppable: false, tone: 'none', chip: 'Vol', line: `${day} zit vol.`, ask: false };
    }
    const names = there.flatMap((s) => { const n = templateById.get(s.templateId)?.name; return n ? [n] : []; });

    // Without a gym, with a cold or while building back up you may, but the question comes first. Week says it in Let
    // op afterwards.
    if (kept && kept.reason !== 'rest') {
      const reason = keptAskLine(kept.asks);
      return { date, kind: kept.reason === 'nogym' ? 'nogym' : 'ask', droppable: true, tone: 'warn', chip: DAY_CAUSE_TEXT[kept.reason].chip, line: `${day}. ${reason} Als je loslaat, komt eerst de vraag of je dat echt wilt.`, ask: true, askReason: reason, skipRules: skipFor(kept.asks) };
    }
    if (kept) {
      // Your rest day in a period without a gym asks both, the strongest first.
      const reason = keptAskLine(kept.asks);
      const line = kept.asks.length === 1 ? 'Dit is je rustdag.' : reason;
      return { date, kind: 'rest', droppable: true, tone: 'warn', chip: 'Je rustdag', line: `${day}. ${line} Als je loslaat, komt eerst de vraag of je dat echt wilt.`, ask: true, askReason: reason, skipRules: skipFor(kept.asks) };
    }

    const simulated = ctx.sessions.map((s) => (s.id === sessionId ? { ...s, scheduledDate: date } : s));
    const conflicts = findHeavyConflicts(sessionId, template, date, simulated, templateById, ctx.logs);
    if (conflicts.length > 0) {
      const first = conflicts[0];
      const firstTemplate = templateById.get(first.templateId);
      // With the same name as the dragged training, the day is added.
      const conflictNames = conflicts.flatMap((c) => { const n = templateById.get(c.templateId)?.name; return n ? [n === template.name ? `${n} van ${weekdayLongNL(c.scheduledDate)} ${Number(c.scheduledDate.slice(8, 10))}` : n] : []; });
      const shared = firstTemplate ? sharedHeavyAxes(template, firstTemplate) : [];
      const axes = shared.map((a) => HEAVY_AXIS_LABEL[a]).join(' en ');
      // The 48 hours hold for two heavy leg days and a test asks for fresh legs. Otherwise only the fact is said.
      const testInvolved = hasRole(template, 'test') || (firstTemplate ? hasRole(firstTemplate, 'test') : false);
      // Rest before a test: a heavy day for running or legs that is too close before it names the hours.
      const restClash = conflicts.some((c) => {
        const ct = templateById.get(c.templateId);
        if (!ct) return false;
        return (isTestOnly(template) && isHeavyBeforeTest(ct) && tooCloseBeforeTest(c.scheduledDate, date))
          || (isTestOnly(ct) && isHeavyBeforeTest(template) && tooCloseBeforeTest(date, c.scheduledDate));
      });
      const rule = restClash ? ` Liefst ${testRestHours()} uur tussen een zware dag en je test.` : testInvolved ? ' Je test heeft frisse benen nodig.' : shared.includes('lowerBodyLoad') ? ' Liefst 48 uur ertussen.' : '';
      const alsoHeavy = axes ? `, ook werk voor je ${axes}` : '';
      const named = joinNames(conflictNames);
      return {
        date, kind: 'clash', droppable: true, tone: 'warn', ask: true, skipRules: ['LEG-SPACING'],
        chip: fit(`Dicht op ${named}`, `Dicht op ${conflictNames[0] ?? 'een zware dag'}`, 'Dicht op een zware dag'),
        line: `${day}. Dicht op ${named}${alsoHeavy}.${rule} Als je loslaat, krijg je een voorstel.`,
        askReason: undefined,
      };
    }

    if (there.length > 0) {
      const normal = dayHasTime(date, template, others, templateById, ctx.program, ctx.dailyTimeBudget, ctx.sameDayPairingPreference, ctx.asOf);
      const total = minutesOn(date) + ownMinutes(date);
      if (!normal && !fitsWhenAsked(date)) {
        const never = ctx.sameDayPairingPreference === 'never';
        const reason = never ? 'Je wilt geen twee trainingen op één dag.' : `Samen ${total} min, meer dan je die dag wilt trainen.`;
        return { date, kind: 'tight', droppable: true, tone: 'warn', chip: fit('Meer dan je wilt', 'Dag wordt druk'), line: `${day}. ${reason} Als je loslaat, komt eerst de vraag of je dat echt wilt.`, ask: true, askReason: reason };
      }
      const dayAdvice = dayOrder(
        [...others.filter((s) => s.scheduledDate === date), { ...session, scheduledDate: date }],
        others.filter((s) => s.scheduledDate === addDays(date, 1)),
        templateById,
      );
      const avoid = dayAdvice?.avoid ? ' Beter niet op één dag.' : '';
      return {
        date, kind: 'shared', droppable: true, tone: 'ok', ask: false,
        chip: fit(`Samen met ${joinNames(names)}`, `Samen met ${names[0]}`, 'Samen met een andere'),
        line: `${day}. Samen met ${joinNames(names)}, samen ${total} min.${avoid}`,
      };
    }
    const free = dayIsOpen(date) ? 'Vrije dag' : weekText.closedDay;
    return { date, kind: 'free', droppable: true, tone: 'ok', chip: free, line: `${day}. ${free}.`, ask: false };
  });
}

/** Every day that takes the training while you do not train then says so first, whatever else its line says. */
export function namesClosedDays(verdicts: DayVerdict[]): DayVerdict[] {
  return verdicts.map((v) => {
    if (!v.droppable || v.kind === 'origin' || dayIsOpen(v.date) || v.line.includes(weekText.closedDay)) return v;
    const head = `${dayTitle(v.date)}. `;
    return { ...v, line: v.line.startsWith(head) ? `${head}${weekText.closedDay}. ${v.line.slice(head.length)}` : `${weekText.closedDay}. ${v.line}` };
  });
}

/** The next day that can take the training, in the direction of the arrow key. Days that cannot are passed over. */
export function nextDroppable(verdicts: DayVerdict[], from: string, step: 1 | -1): DayVerdict | undefined {
  const index = verdicts.findIndex((v) => v.date === from);
  for (let i = index + step; i >= 0 && i < verdicts.length; i += step) if (verdicts[i].droppable) return verdicts[i];
  return undefined;
}

/**
 * The day under the finger: inside a day block that day, between two blocks the nearest. Up to `slack` pixels above
 * the first or below the last day it stays that day, and further away cancels (undefined). `rects` holds the days
 * in order.
 */
export function dayAtY(rects: { date: string; top: number; bottom: number }[], y: number, slack = 48): string | undefined {
  if (rects.length === 0) return undefined;
  const first = rects[0];
  const last = rects[rects.length - 1];
  if (y < first.top - slack || y > last.bottom + slack) return undefined;
  let best = first;
  let bestDistance = Infinity;
  for (const r of rects) {
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d < bestDistance) { best = r; bestDistance = d; }
  }
  return best.date;
}

export interface MoveDecision { action: 'none' | 'apply' | 'ask'; proposal: ScheduleProposal }

export const TEST_ASK_REASON = 'Een testloop verplaats je alleen met Akkoord.';
export const PLACED_ASK_REASON = 'Je periode zette deze training hier neer. Hij blijft bij je periode horen: haal je die weg, dan gaat hij mee.';
export const LEAVE_ASK_REASON = 'Deze training schoof opzij voor je vakantie. Verplaats je hem, dan blijft hij op de nieuwe dag staan.';

// A period without a gym is not a holiday, so the sentence names the kind of period.
const PERIOD_WORD: Record<LeaveKind, string> = { no_training: 'je vakantie', trek: 'je tocht', free_days: 'je vrije dagen', no_gym: 'je periode zonder sportschool' };
/**
 * Says "werd korter" only when the row carries the `shortened` mark and is shorter than its full length now, and
 * otherwise "schoof opzij".
 */
export function leaveAskReason(session: Pick<PlannedSession, 'leave' | 'plannedMinutes'> & { leave: PlannedLeaveMark }, template: Pick<SessionTemplate, 'durationVariants'> & { name?: string } | undefined, periods: LeavePeriod[] | undefined, verb: 'Verplaats' | 'Ruil' = 'Verplaats'): string {
  const name = template?.name;
  const mark = session.leave;
  const kind = periods?.find((p) => p.id === mark.periodId)?.kind;
  if (!kind && verb === 'Verplaats') return LEAVE_ASK_REASON;
  const where = kind ? PERIOD_WORD[kind] : 'je vakantie';
  const short = !!mark.shortened && session.plannedMinutes !== undefined && !!template && session.plannedMinutes < template.durationVariants.full;
  // With a swap this is about the other training, so it is named.
  const who = verb === 'Ruil' && name ? name : 'Deze training';
  const what = short ? `${who} werd korter door ${where}.` : `${who} schoof opzij voor ${where}.`;
  return `${what} ${verb} je hem, dan blijft hij op de nieuwe dag staan.`;
}

/**
 * The one decision for dragging and for the action sheet. The same day does nothing. A clean proposal with one
 * change is applied at once, with Ongedaan maken. A cascade, a clash that cannot be solved, a rest day, a day
 * without enough time and a test ask first. `legsClose` means that the new day gives two heavy leg days in a row
 * that the rules do not count as a clash, so a clean move asks with "Toch hier" and "Annuleren" when that is the
 * only reason. `extraAsk` is a question of the day itself without a verdict, for a date picked in the action sheet.
 * `restDay` runs from 1 (Monday) to 7, and a training pushed onto it is named in the sheet.
 */
export interface DecideOptions { askAlways?: boolean | string; verdict?: DayVerdict; legsClose?: boolean; extraAsk?: string; twice?: string; restDay?: number }

export const LEGS_ASK = 'Twee beendagen achter elkaar. Toch hier?';
const LEGS_CONFIRM = { yes: 'Toch hier', no: 'Annuleren' } as const;

export function decideMove(proposal: ScheduleProposal, opts: DecideOptions = {}): MoveDecision {
  const real = proposal.changes.filter((c) => c.toDate !== c.fromDate || c.restore);
  const own = proposal.changes[0];
  // The training itself stays on its day, so there is nothing to move. `applyProposal` would read it as skipping.
  const stays = own !== undefined && own.toDate === own.fromDate && !own.restore;
  if (proposal.changes.length === 0 || real.length === 0 || stays) return { action: 'none', proposal };
  const clean = proposal.resolved && proposal.changes.length === 1;
  const reasons: string[] = [];
  let resolved = proposal.resolved;
  if (opts.verdict?.ask && opts.verdict.askReason) {
    reasons.push(opts.verdict.askReason);
    resolved = false;
  }
  if (opts.askAlways) reasons.push(typeof opts.askAlways === 'string' ? opts.askAlways : TEST_ASK_REASON);
  if (opts.extraAsk && !reasons.includes(opts.extraAsk)) {
    reasons.push(opts.extraAsk);
    resolved = false;
  }
  // The week already holds the same training (`twiceInWeek.ts`).
  if (opts.twice) {
    reasons.push(opts.twice);
    resolved = false;
  }
  // Another training that this move brings to your rest day is named in the sheet.
  for (const c of proposal.changes.slice(1)) {
    if (opts.restDay && c.toDate !== c.fromDate && isoWeekday(c.toDate) === opts.restDay) reasons.push(`${c.templateName} gaat naar ${weekdayLongNL(c.toDate)} ${Number(c.toDate.slice(8, 10))}, je rustdag.`);
  }
  const legs = !!opts.legsClose && clean;
  if (legs) {
    reasons.unshift(LEGS_ASK);
    resolved = false;
  }
  if (reasons.length === 0) return { action: clean ? 'apply' : 'ask', proposal };
  // A day that asks and is also too close to a heavy day shows the strongest reason and the short 48 hour sentence. The
  // short sentence replaces only the clash, never another reason: a test, what a period placed or moved aside, or a
  // training that lands on your rest day.
  if (opts.verdict?.ask && opts.verdict.askReason && !clean && proposal.short && !legs) {
    const [day, ...others] = reasons;
    return { action: 'ask', proposal: { ...proposal, resolved, reason: [firstSentence(day), ...others, proposal.short].join(' ') } };
  }
  // A cascade or clash keeps its own reason, with the new ones in front. Beside the same training in that week the clash
  // is often with that very one, so the short sentence is enough.
  const kept = clean ? [] : [(opts.twice && (proposal.short ?? proposal.brief)) || proposal.reason];
  return { action: 'ask', proposal: { ...proposal, resolved, reason: [...reasons, ...kept].join(' '), ...(legs && reasons.length === 1 ? { confirm: { ...LEGS_CONFIRM } } : {}) } };
}

/** A suggested day goes at once, except into a week that already holds the same training: then this is the question. */
export function askOfSuggestion({ proposal, twice }: Pick<MoveSuggestion, 'proposal' | 'twice'>): ScheduleProposal | undefined {
  return twice ? decideMove(proposal, { twice }).proposal : undefined;
}

/**
 * Whether moving this training to `date` gives two heavy leg days in a row that the week check reports and that
 * were not there before. The move locks the training, so it is checked as yours.
 */
export function legsCloseAfterMove(input: CheckInput, sessionId: string, date: string): boolean {
  const weekStart = mondayOfWeek(date);
  const pairs = (sessions: PlannedSession[]) => new Set(weekConcerns({ ...input, sessions }, weekStart).filter((c) => c.rule === 'LEG-SPACING' && c.finding.sessionIds.includes(sessionId)).map((c) => c.finding.sessionIds.filter((id) => id !== sessionId).join(',')));
  const before = pairs(input.sessions);
  const moved = input.sessions.map((s) => (s.id === sessionId ? { ...s, scheduledDate: date, weekStartDate: weekStart, status: 'moved' as const, lock: { by: 'user' as const, at: 'voorbeeld' } } : s));
  return [...pairs(moved)].some((other) => !before.has(other));
}

/**
 * The concerns that this move adds, as sentences. A move that gives a concern is not stopped, you only see it
 * beforehand. `skipRules` holds the concerns that the day already names itself.
 */
export function newConcernLines(input: CheckInput, weekStart: string, sessionId: string, date: string, skipRules: string[] = []): string[] {
  const before = new Set(weekConcerns(input, weekStart).map((c) => c.key));
  const moved = input.sessions.map((s) => (s.id === sessionId ? { ...s, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'moved' as const, lock: { by: 'user' as const, at: 'voorbeeld' } } : s));
  return weekConcerns({ ...input, sessions: moved }, weekStart)
    .filter((c) => !before.has(c.key) && !skipRules.includes(c.rule))
    .map((c) => c.headline);
}

/**
 * Where the floating row hangs (its top, in screen pixels). With a day under your finger, its bottom is fixed 4 px
 * above that day, so it moves only when you choose another day. Without a day it follows your finger, 12 px above
 * it. It never leaves the top of the screen.
 */
const GHOST_GAP = 12;
const GHOST_EDGE = 8;
export function ghostTop({ fingerY, height, targetTop }: { fingerY: number; height: number; targetTop?: number }): number {
  const bottom = targetTop === undefined ? fingerY - GHOST_GAP : targetTop - 4;
  return Math.max(bottom - height, GHOST_EDGE);
}
