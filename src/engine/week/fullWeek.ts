// WEEK-FULL: after a training fell away, the rest of the week can be too full. Then one proposal says which training to
// drop, with a second choice. What ASCEND added goes first, then what counts least for the goal; never a test, a race,
// the key training or something you placed. Dropping sets the row to skipped after Akkoord, and the row stays. After
// "Liever niet" the question does not come back that week. The same check holds back the extra training.

import { mergedGuestIds } from '../history/sessionMerge';
import type { Advice, AdviceOption } from '../today/adviceShared';
import type { LeavePeriod } from '../../models/leave';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, formatWeekdayDateNL, mondayOfWeek, weekDates } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { isDone } from '../today/adviceShared';
import type { IllnessEpisode } from '../../models/illness';
import { mayPropose } from './dayRules';
import { raceDatesOf } from '../goals/raceWindow';
import { isBeforeStart, isDraftOpen, pauseRules } from '../history/sessionStatus';
import { isKeyFor, type KeyFocus } from '../planning/keySession';
import { leaveDays } from './leave';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { logSport, templateSport } from '../history/sports';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { validateWeeks, type CheckInput, type CheckRule } from './weekValidator';
import type { PlainConcern } from './weekConcerns';
import { PROPOSAL_LINE } from '../../data/proposalLine';

export const FULL_WEEK_RULE = 'WEEK-FULL' as const;
// Two days with two trainings, or two trainings more than there are days.
const DOUBLE_DAY_LIMIT = 2;
const OVER_LIMIT = 2;
// Four running days in a row, or three heavy days in a row.
const RUN_STREAK_LIMIT = 4;
const HEAVY_STREAK_LIMIT = 3;
// The findings of the week check about crowding, which weigh in the choice of what to drop.
const CROWD_RULES: readonly CheckRule[] = ['TWO-HARD-RUNS', 'DAY-FULL', 'LEG-SPACING', 'HARD-DAYS'];

/** One id per week, so "Liever niet" holds for that week. */
export const fullWeekId = (anyDay: string) => `week-full:${mondayOfWeek(anyDay)}`;

/** On unless it is turned off. Old backups do not have the field. */
export const resolveFullWeekAsk = (value: unknown): boolean => value !== false;

export interface FullWeekInput {
  today: string;
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  leave?: LeavePeriod[];
  keyFocus?: KeyFocus;
  // Days of illness are no loss, and during and just after an illness the rule says nothing.
  illnessEpisodes?: IllnessEpisode[];
  // Rows that an accepted proposal of ASCEND dropped are no loss of yours.
  removedByPlanIds?: ReadonlySet<string>;
  // The planned session with a draft open in Forge still runs, so it is no loss.
  openDraft?: string;
  // A row before the start of the program is no loss.
  programStart?: string;
  // What else the week check needs.
  check?: Partial<Omit<CheckInput, 'sessions' | 'logs' | 'templates' | 'today'>>;
}

export interface WeekLoss {
  date: string;
  name: string;
  how: 'missed' | 'moved';
}

type Ctx = ReturnType<typeof contextOf>;

function contextOf(input: FullWeekInput) {
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const monday = mondayOfWeek(input.today);
  const sunday = addDays(monday, 6);
  const days = leaveDays(input.leave);
  const tpl = (s: Pick<PlannedSession, 'templateId'>) => byId.get(s.templateId);
  // A walking day of a trek is the trek itself and no training of the week.
  const trekWalk = (s: PlannedSession) => days.get(s.scheduledDate)?.kind === 'trek' && tpl(s)?.type === 'hiking';
  const trains = (s: PlannedSession) => { const t = tpl(s); return !!t && t.type !== 'recovery' && !trekWalk(s); };
  // Done as in every advice: a log of its own, or the same training logged loose within two days.
  const logs = [...input.logs];
  const done = (s: PlannedSession) => isDone(s, logs, logged);
  return { byId, logged, monday, sunday, days, tpl, trains, done };
}

/**
 * What the week of today has already lost.
 * Missed: a training on a past day that was not done, also one you skipped yourself.
 * Moved to later: a training from a past day of this week, when that day stayed empty afterwards. Swapping two days
 * is no loss.
 * No loss: a recovery or plain walk, what ASCEND itself left out or replaced, a day of holiday, trek or illness,
 * and a training that still runs.
 */
export function weekLoss(input: FullWeekInput): WeekLoss[] {
  const ctx = contextOf(input);
  const { monday, sunday } = ctx;
  const { today } = input;
  const out: WeekLoss[] = [];
  const nameOf = (s: PlannedSession) => ctx.tpl(s)?.name ?? 'Training';
  // A day of the taper of a race that has been is no loss either, as in Week.
  const races = raceDatesOf(input.sessions, input.templates);
  // The same test as missed in Week.
  const pause = pauseRules({ leave: input.leave, illness: input.illnessEpisodes, races }, today);
  const away = (d: string, t?: SessionTemplate) => !pause.ok({ date: d, step: 'count', template: t });
  const inWeek = (d: string) => d >= monday && d <= sunday;
  // A merged guest is no loss: its heavy lifts went along in another training.
  const merged = mergedGuestIds(input.sessions, ctx.logged, today, input.openDraft);
  const usedDay = (d: string, except: string) => input.sessions.some((o) => o.id !== except && o.status !== 'skipped' && o.scheduledDate === d && ctx.trains(o))
    || input.logs.some((l) => l.completedDate === d && l.type !== 'recovery');
  for (const s of input.sessions) {
    const from = s.movedFromDate;
    if (!inWeek(s.scheduledDate) && !(from && inWeek(from))) continue;
    if (isBeforeStart(s, input.programStart)) continue;
    if (!ctx.trains(s) || s.amount?.change === 'left_out' || s.leave?.role === 'dropped' || input.removedByPlanIds?.has(s.id)) continue;
    if (inWeek(s.scheduledDate) && s.scheduledDate < today && !away(s.scheduledDate, ctx.tpl(s)) && !ctx.done(s) && !isDraftOpen(s, input.openDraft, today) && !merged.has(s.id)) out.push({ date: s.scheduledDate, name: nameOf(s), how: 'missed' });
    if (from && s.lock && s.status !== 'skipped' && inWeek(from) && from < today && s.scheduledDate > from && !away(from, ctx.tpl(s)) && !usedDay(from, s.id)) out.push({ date: from, name: nameOf(s), how: 'moved' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

export interface WeekShape {
  // The open trainings from today up to and including Sunday, and the days on which you can still train.
  trainings: number;
  days: number;
  doubles: string[];
  runStreak: number;
  heavyStreak: number;
  full: boolean;
}

// The longest streak of which at least two days are still to come, today included. Dropping something no longer changes
// a streak that is almost over.
function streak(days: string[], on: (day: string) => boolean, today: string): number {
  let best = 0;
  let run = 0;
  let ahead = 0;
  for (const day of days) {
    if (!on(day)) { run = 0; ahead = 0; continue; }
    run += 1;
    if (day >= today) ahead += 1;
    if (ahead >= 2 && run > best) best = run;
  }
  return best;
}

/**
 * The rest of the week from today, for a given list of sessions, which may be a tried-out one. `full` says whether
 * the rest is too full; whether the week lost something is a separate question (`weekLoss`).
 */
export function weekShape(input: FullWeekInput, sessions: readonly PlannedSession[] = input.sessions): WeekShape {
  const ctx = contextOf({ ...input, sessions });
  const { monday, sunday, byId } = ctx;
  const { today } = input;
  const open = sessions.filter((s) => s.status !== 'skipped' && !ctx.done(s) && s.scheduledDate >= today && s.scheduledDate <= sunday && ctx.trains(s));
  const logsOn = (day: string) => input.logs.filter((l) => l.completedDate === day && l.type !== 'recovery');
  const week = weekDates(monday);
  const left = week.filter((d) => d >= today);
  const perDay = new Map(left.map((d) => [d, open.filter((s) => s.scheduledDate === d)]));
  // What you already did today counts: a second training makes it a double day.
  const countOn = (d: string) => (perDay.get(d)?.length ?? 0) + (d === today ? logsOn(d).length : 0);
  const blocked = (d: string) => { const kind = ctx.days.get(d)?.kind; return kind === 'off' || kind === 'trek'; };
  // A day on which you can still train is no holiday or trek day. Today counts only when something is still open or you
  // did nothing yet.
  const days = left.filter((d) => !blocked(d) && !(d === today && logsOn(d).length > 0 && (perDay.get(d)?.length ?? 0) === 0)).length;
  const doubles = left.filter((d) => countOn(d) >= 2);

  const templatesOn = (d: string): SessionTemplate[] => [
    ...(perDay.get(d) ?? []).map((s) => byId.get(s.templateId)),
    ...(d <= today ? logsOn(d).map((l) => byId.get(l.templateId)) : []),
  ].filter((t): t is SessionTemplate => !!t);
  const ranOn = (d: string) => (perDay.get(d) ?? []).some((s) => { const t = byId.get(s.templateId); return !!t && templateSport(t) === 'running'; })
    || (d <= today && logsOn(d).some((l) => logSport(l) === 'running'));
  const heavyOn = (d: string) => templatesOn(d).some((t) => isHardRun(t) || isLegHeavyTemplate(t) || hasRole(t, 'long'));
  const runStreak = streak(week, ranOn, today);
  const heavyStreak = streak(week, heavyOn, today);
  const over = open.length - days;

  // A finding of the week check does not make the week full, because Week already shows it with its own proposal. It
  // does weigh in the choice of what to drop.
  const full = doubles.length >= DOUBLE_DAY_LIMIT || over >= OVER_LIMIT || runStreak >= RUN_STREAK_LIMIT || heavyStreak >= HEAVY_STREAK_LIMIT;
  return { trainings: open.length, days, doubles, runStreak, heavyStreak, full };
}

// The findings about crowding in the rest of the week. Within a tier, the training that also solves such a finding goes
// first.
function crowdOf(input: FullWeekInput, ctx: Ctx, sessions: readonly PlannedSession[]): number {
  const check: CheckInput = { ...input.check, sessions: [...sessions], logs: [...input.logs], templates: [...input.templates], today: input.today, leave: input.leave, reportYours: true };
  const byId = new Map(sessions.map((s) => [s.id, s]));
  return validateWeeks(check, new Set([ctx.monday])).filter((f) => CROWD_RULES.includes(f.rule) && f.sessionIds.some((id) => { const s = byId.get(id); return !!s && s.scheduledDate >= input.today; })).length;
}

// How full, as one number, only to compare two outcomes. Less is calmer.
const weight = (s: WeekShape) => s.doubles.length * 2 + Math.max(0, s.trainings - s.days) + Math.max(0, s.runStreak - (RUN_STREAK_LIMIT - 1)) + Math.max(0, s.heavyStreak - (HEAVY_STREAK_LIMIT - 1));

// For example "staat er nog 1 training" and "staan er nog 5 trainingen".
const areLeft = (s: WeekShape) => (s.trainings === 1 ? 'staat' : 'staan');
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * For example "6 trainingen in 4 dagen, 2 dagen met twee trainingen en 4 loopdagen op rij". When every day is
 * double, the count says it: "2 dagen met elk twee trainingen".
 */
export function shapeText(s: WeekShape): string {
  const allDouble = s.days > 0 && s.doubles.length === s.days;
  const parts = [allDouble && s.trainings === s.days * 2
    ? `${count(s.days, 'dag', 'dagen')} met elk twee trainingen`
    : `${count(s.trainings, 'training', 'trainingen')} in ${count(s.days, 'dag', 'dagen')}`];
  if (s.doubles.length > 0 && !allDouble) parts.push(`${count(s.doubles.length, 'dag', 'dagen')} met twee trainingen`);
  if (s.runStreak >= RUN_STREAK_LIMIT) parts.push(`${s.runStreak} loopdagen op rij`);
  if (s.heavyStreak >= HEAVY_STREAK_LIMIT) parts.push(`${s.heavyStreak} zware dagen achter elkaar`);
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} en ${parts.at(-1)}`;
}

export interface FullWeekState {
  lost: WeekLoss[];
  shape: WeekShape;
}

/** The week of today lost something and the rest is too full, otherwise undefined. */
export function fullWeek(input: FullWeekInput): FullWeekState | undefined {
  const lost = weekLoss(input);
  if (lost.length === 0) return undefined;
  const shape = weekShape(input);
  return shape.full ? { lost, shape } : undefined;
}

/** Whether the rest of this week gets too full with this training added, in a week that already lost something. */
export function fullWithExtra(input: FullWeekInput, extra: { templateId: string; date: string }): boolean {
  if (mondayOfWeek(extra.date) !== mondayOfWeek(input.today) || weekLoss(input).length === 0) return false;
  const row: PlannedSession = { id: 'full-week-extra', templateId: extra.templateId, scheduledDate: extra.date, weekStartDate: mondayOfWeek(extra.date), status: 'planned', order: 99 };
  return weekShape(input, [...input.sessions, row]).full;
}

// 0: ASCEND added it as an extra. 1: an easy run. 2: something else that is not heavy. 3: a hard run or a heavy leg
// day.
type Tier = 0 | 1 | 2 | 3;

interface Candidate {
  session: PlannedSession;
  template: SessionTemplate;
  tier: Tier;
  after: WeekShape;
  // How full the week is afterwards, with what the week check still finds. Less is calmer.
  load: number;
}

const REASON: Record<Tier, string> = {
  0: 'die kwam er als extra bij',
  1: 'een rustige loop kost je het minst',
  2: 'die telt deze week het minst',
  3: 'zwaar, maar niet je sleuteltraining',
};

function tierOf(s: PlannedSession, t: SessionTemplate): Tier {
  // Whether it was added comes from the proposal that placed it. The role `extra` alone is not enough: the Saturday run
  // of the race block and the recovery run of a wave week carry it too.
  if ((hasRole(t, 'extra') && s.lock?.by === 'proposal' && !s.blockQuiet && !s.raceBlock) || s.amount?.change === 'extra') return 0;
  if (isHardRun(t) || isLegHeavyTemplate(t) || hasRole(t, 'long')) return 3;
  return templateSport(t) === 'running' ? 1 : 2;
}

// Yours: you placed, moved or caught it up yourself, or it is a fixed appointment.
const isYours = (s: PlannedSession) => s.lock?.by === 'user' || (s.status === 'moved' && !s.lock) || !!s.catchUp || !!s.fixed;

function candidates(input: FullWeekInput, ctx: Ctx, pick: (s: PlannedSession) => boolean, taken: ReadonlySet<string>): Candidate[] {
  const before = weight(weekShape(input)) + crowdOf(input, ctx, input.sessions);
  return input.sessions
    .filter((s) => s.status !== 'skipped' && !ctx.done(s) && s.scheduledDate >= input.today && s.scheduledDate <= ctx.sunday && ctx.trains(s) && !taken.has(s.id) && pick(s))
    .map((s) => ({ session: s, template: ctx.tpl(s)! }))
    // Never a test, a race or the key training, and nothing the race block placed.
    .filter(({ session, template }) => !isTestOrRace(template) && !isKeyFor(template, input.keyFocus) && !session.blockQuiet && !session.raceBlock)
    .map(({ session, template }): Candidate => {
      const rest = input.sessions.filter((o) => o.id !== session.id);
      const after = weekShape(input, rest);
      return { session, template, tier: tierOf(session, template), after, load: weight(after) + crowdOf(input, ctx, rest) };
    })
    // Only what makes the week calmer.
    .filter((c) => c.load < before)
    .sort((a, b) => a.tier - b.tier || Number(a.after.full) - Number(b.after.full) || a.load - b.load
      || b.session.scheduledDate.localeCompare(a.session.scheduledDate) || a.session.id.localeCompare(b.session.id));
}

const lower = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

// One sentence, however the day fell away.
function lostText(lost: WeekLoss[]): string {
  const days = new Set(lost.map((l) => l.date)).size;
  return days === 1 ? 'Je verloor deze week een dag.' : `Je verloor deze week ${days} dagen.`;
}

const WHY = `Dit telt zodra er in je week een training wegviel of later ging. Vol is: twee dagen met twee trainingen, twee trainingen meer dan er dagen over zijn, vier loopdagen op rij of drie zware dagen achter elkaar. Eerst gaat de extra training uit een voorstel, dan wat het minst telt. Een test, wedstrijd, sleuteltraining en wat jij neerzette staan er nooit in. ${PROPOSAL_LINE} Na Liever niet komt de vraag deze week niet terug.`;

function dropProposal(c: Candidate, title: string, consequences: string): PlanChangeProposal {
  const item: PlanChangeItem = {
    plannedSessionId: c.session.id, action: 'remove', fromDate: c.session.scheduledDate, toDate: c.session.scheduledDate,
    reason: 'Je week is vol nadat er een dag wegviel.', generatedBy: ['engine/fullWeek.ts', FULL_WEEK_RULE],
  };
  return { id: makeId('planchange'), trigger: 'session_skipped', issue: title, changes: [item], alternatives: [], consequences, explanation: WHY, createdAt: new Date().toISOString() };
}

export interface FullWeekAdviceInput extends FullWeekInput {
  respondedIds: ReadonlySet<string>;
  ask: boolean;
  // Sessions that another proposal of today already covers.
  taken?: ReadonlySet<string>;
}

// The full week for which a question may stand. Recover first, and only then the question about the week.
function openFullWeek(input: FullWeekAdviceInput): ReturnType<typeof fullWeek> {
  if (!input.ask || input.respondedIds.has(fullWeekId(input.today)) || !mayPropose(input.today, input.illnessEpisodes)) return undefined;
  return fullWeek(input);
}

/** Whether this week is full and unanswered, also when there is no training to let go. Nothing extra comes in then. */
export const fullWeekOpen = (input: FullWeekAdviceInput): boolean => !!openFullWeek(input);

/**
 * At most one proposal per week. Without a training that ASCEND may suggest there is no card: the full week and the tip
 * stand in Week (`fullWeekConcern`).
 */
export function fullWeekAdvice(input: FullWeekAdviceInput): Advice[] {
  const id = fullWeekId(input.today);
  const state = openFullWeek(input);
  if (!state) return [];
  const ctx = contextOf(input);
  const taken = input.taken ?? new Set<string>();
  const title = 'Je week is vol';
  const facts = shapeText(state.shape);
  const lead = `${lostText(state.lost)} Tot en met zondag ${areLeft(state.shape)} er nog ${facts}.`;
  const brief = `Nog ${count(state.shape.trainings, 'training', 'trainingen')} in ${count(state.shape.days, 'dag', 'dagen')}`;
  const base = { id, trigger: 'plan_update' as const, ruleId: FULL_WEEK_RULE, title, lead, brief, why: WHY, priority: 2 };

  const list = candidates(input, ctx, (s) => !isYours(s), taken);
  if (list.length === 0) return [];
  // At most two sentences: what goes and why, and what is left. When the week is still full after that, it says so.
  const afterOf = (c: Candidate) => (c.after.full ? `Ook dan is je week nog vol: ${shapeText(c.after)}.` : `Dan ${areLeft(c.after)} er nog ${shapeText(c.after)}.`);
  const sayOf = (c: Candidate) => `${c.template.name} van ${formatWeekdayDateNL(c.session.scheduledDate)} vervalt: ${REASON[c.tier]}. ${afterOf(c)}`;
  const build = (c: Candidate): AdviceOption => {
    const when = formatWeekdayDateNL(c.session.scheduledDate);
    return { label: `${c.template.name} van ${when} vervalt`, effect: `${lead} ${sayOf(c)}`, proposal: dropProposal(c, title, `${c.template.name} van ${when} vervalt. ${afterOf(c)}`) };
  };
  const built = list.slice(0, 2).map(build);
  // With a proposal the sheet shows the facts, the changes and the tip, so the advice and its reason stand in the tip.
  return [{ ...base, tip: sayOf(list[0]), effect: built[0].effect, proposal: built[0].proposal, options: built.length > 1 ? built : undefined, firstOptionNote: 'het advies' }];
}

/**
 * Whether you followed the advice this week. This comes from the stored proposals and not from the answer, because
 * Begrepen also stores 'accepted' while nothing was dropped. A proposal that was undone does not count.
 */
export function fullWeekFollowed(log: readonly PlanChangeProposal[], sessions: readonly PlannedSession[], today: string): boolean {
  const monday = mondayOfWeek(today);
  const inWeek = new Set(sessions.filter((s) => mondayOfWeek(s.scheduledDate) === monday).map((s) => s.id));
  const reverted = new Set(log.map((p) => p.revertsProposalId).filter((x): x is string => !!x));
  return log.some((p) => p.resolution === 'accepted' && !reverted.has(p.id) && !p.revertsProposalId
    && p.changes.some((c) => c.action === 'remove' && !!c.plannedSessionId && inWeek.has(c.plannedSessionId) && !!c.generatedBy?.includes(FULL_WEEK_RULE)));
}

// Only what you placed yourself is left, so letting something go is up to you.
function ownTip(input: FullWeekInput, ctx: Ctx): string {
  const none = new Set<string>();
  if (candidates(input, ctx, (s) => !isYours(s), none).length > 0) return '';
  const own = candidates(input, ctx, isYours, none).filter((c) => !c.session.fixed)[0];
  return own ? ` Wil je lucht, sla dan ${lower(own.template.name)} op ${formatWeekdayDateNL(own.session.scheduledDate)} over.` : '';
}

/**
 * The full week as a point in "Let op", only in the week of today. It has no proposal in Week, because that stands on
 * Vandaag. While it is open there the fact points to it, after "Liever niet" it says that you left everything, and
 * after Akkoord there is no point. Without a training that ASCEND may suggest it names the lightest of your own.
 */
export function fullWeekConcern(input: FullWeekInput, weekStart: string, status?: 'open' | 'declined' | 'accepted'): PlainConcern | undefined {
  if (status === 'accepted' || mondayOfWeek(weekStart) !== mondayOfWeek(input.today)) return undefined;
  const state = fullWeek(input);
  if (!state) return undefined;
  const text = shapeText(state.shape);
  const ctx = contextOf(input);
  const tail = status === 'declined' ? ' Je liet alles staan.' : status === 'open' ? ' Op Vandaag staat een voorstel.' : ownTip(input, ctx);
  const doubles = new Set(state.shape.doubles);
  const onFullDay = input.sessions.filter((s) => doubles.has(s.scheduledDate) && s.status !== 'skipped' && !ctx.done(s) && ctx.trains(s));
  return {
    key: `${FULL_WEEK_RULE}:${mondayOfWeek(input.today)}`,
    rule: FULL_WEEK_RULE,
    plain: true,
    headline: 'Je week is vol.',
    fact: `${text.charAt(0).toUpperCase()}${text.slice(1)}.${tail}`,
    notes: Object.fromEntries(onFullDay.map((s) => [s.id, 'volle dag'])),
  };
}
