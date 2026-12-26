// A calmer return after a pause. The program counts weeks on the calendar and does not know that you were away, so
// without this the plan jumps straight to a full week. The proposal makes the trainings of seven days shorter; which
// trainings there are, the phase and the goal date stay. Moving the block a week would touch the taper or the goal
// date, and the goal stays the goal, so ASCEND never does that by itself.

import { isPlainWalk, isRestTemplate } from '../history/sports';
import { mergedGuestIds, toppedUpIds } from '../history/sessionMerge';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { PHASE_TAPER, type Program } from '../../models/program';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { DurationAdjustment } from '../planning/substitutions';
import { dayRules, mayPropose } from '../week/dayRules';
import { dayIsOpen, dayTakes } from '../week/openDays';
import { awayPeriods, isAwayDay, isOwnFreeDay } from '../week/leave';
import { isHardRun, isLegHeavyTemplate, respectsHeavySpacing } from '../planning/scheduler';
import { hasRole, isGymStrengthTemplate, isTestOrRace } from '../planning/templateRoles';
import { raceWeekGuard } from '../today/adviceShared';
import type { RaceBlock } from '../running/raceBlock';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { bodyText } from '../../text/body';
import { inDutch } from '../../text/language';
import { EASY_ONLY_DAYS, byDayOrder, easySentence, easyShort, openOn, reentryEasyItems, reentryEasyRuns, reentrySteps, stepsSentence, yours, type ReentryEasy } from './reentryLong';
import { addDays, daysBetween, formatWeekdayDateNL, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';

export type ReentryChoice = 'three_quarters' | 'half' | 'off';
export const REENTRY_ADVICE: ReentryChoice = 'three_quarters';
const CHOICES: readonly ReentryChoice[] = ['three_quarters', 'half', 'off'];
const REENTRY_FACTOR: Record<Exclude<ReentryChoice, 'off'>, number> = { three_quarters: 0.75, half: 0.5 };

export function resolveReentry(raw: unknown): ReentryChoice {
  return CHOICES.find((c) => c === raw) ?? REENTRY_ADVICE;
}

/** Seven days from the day you are back, with the factor accepted with Akkoord. */
export interface ReentryWeek {
  from: string;
  until: string;
  factor: number;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function isReentryWeek(v: unknown): v is ReentryWeek {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const r = v as Record<string, unknown>;
  return typeof r.from === 'string' && DATE_RE.test(r.from) && typeof r.until === 'string' && DATE_RE.test(r.until) && r.until >= r.from
    && typeof r.factor === 'number' && Number.isFinite(r.factor) && r.factor >= 0.25 && r.factor <= 1;
}

/** For the duration registers: only what is whole, so that a damaged backup plans nothing different. */
export function reentryAdjustments(weeks: unknown): DurationAdjustment[] {
  return Array.isArray(weeks) ? weeks.filter(isReentryWeek).map((w) => ({ from: w.from, until: w.until, factor: w.factor })) : [];
}

// Looks back two weeks; below this share of the usual trainings it counts as little training.
const REENTRY_LOOKBACK_DAYS = 14;
const REENTRY_SHARE = 0.4;
// The proposal stays the whole first week after the return, until the user chooses. The window of seven days starts
// on the day they see it, never in the past.
const OFFER_DAYS = 6;
const WINDOW_DAYS = 7;
// A pause counts from the last real training (no recovery) and not from the end of leave or illness. More than this
// many days without training is a pause, also when the two weeks before it were full.
const REENTRY_PAUSE_DAYS = 7;
// After more days than this without strength training Forge starts lighter in these days, by the same 5% as "Na een
// pauze lichter beginnen".
const REENTRY_FORGE_DAYS = 10;

export interface ReentryInputs {
  program: Program | null | undefined;
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  today: string;
  illnessEpisodes?: IllnessEpisode[];
  leavePeriods?: LeavePeriod[];
  choice: ReentryChoice;
  // What was already stored with Akkoord.
  weeks?: unknown;
  respondedIds: ReadonlySet<string>;
  // Goals in between with a race day: the same protection as for catching up.
  raceGoals?: RaceBlock[];
  // Strength training is on and so is "Na een pauze lichter beginnen".
  forgeLighter?: boolean;
  // The setting "Gemiste training op je rustdag". Absent means on.
  catchUp?: boolean;
}

type ReentryCause = 'ill' | 'away' | 'ill_away' | 'quiet';

export interface ReentryProposal {
  id: string;
  week: ReentryWeek;
  // The weeks right after it, when the pause was long.
  later?: ReentryWeek[];
  // The hard runs of the first week and the test runs of all of them: they become easy runs.
  easy?: ReentryEasy[];
  cause: ReentryCause;
  // Trainings logged in the two weeks before.
  done: number;
  // Trainings in the seven days of the window.
  usual: number;
  // The last real training before the return, and the days without training after it (until today, or until the first
  // training after the return).
  lastTraining?: string;
  pauseDays?: number;
  trainedSince?: boolean;
  // Days since the last strength training, when Forge starts lighter.
  forgeDays?: number;
  // When the first day only has recovery, it becomes the first light training.
  firstDay?: ReentryFirstDay;
  // After a pause without illness: a light training that was missed moves to the first rest day.
  catchUp?: ReentryCatchUp;
}

/**
 * The first day of the return: after a pause a recovery walk is no recovery. The first strength or running training
 * of the seven days trades places with it, in the same proposal with Akkoord.
 */
export interface ReentryFirstDay {
  date: string;
  restId: string;
  restName: string;
  trainingId: string;
  trainingName: string;
  trainingDate: string;
}

/** What goes along with Akkoord on the return. */
export interface ReentryParts {
  week: ReentryWeek;
  later?: ReentryWeek[];
  easy?: ReentryEasy[];
  forgeDays?: number;
  firstDay?: ReentryFirstDay;
  catchUp?: ReentryCatchUp;
}

const reentryId = (from: string) => `reentry:${from}`;

// The day you are back: the day of "weer beter", or the day after a holiday, trek or period without a gym, also one
// recorded afterwards. One return has one id: a return in the last two weeks holds also when its first week is over,
// so that the proposal does not fall back to the Monday under another id. Without a pause it is the Monday of this
// week.
const QUIET_EVERY_DAYS = 21;
function returnDay(today: string, illness: IllnessEpisode[] | undefined, leave: LeavePeriod[] | undefined): { day: string; paused: boolean } | undefined {
  const pauses = [
    ...(illness ?? []).filter((e) => e.endDate).map((e) => e.endDate!),
    ...awayPeriods(leave).map((p) => addDays(p.endDate, 1)),
  ].filter((d) => d <= today && daysBetween(d, today) <= REENTRY_LOOKBACK_DAYS).sort();
  if (pauses.length > 0) return { day: pauses.at(-1)!, paused: true };
  return { day: mondayOfWeek(today), paused: false };
}

// An earlier proposal (answered or stored) in the last three weeks.
function askedRecently(today: string, respondedIds: ReadonlySet<string>, weeks: unknown): boolean {
  const recent = (d: string) => d <= today && daysBetween(d, today) < QUIET_EVERY_DAYS;
  return [...respondedIds].some((id) => id.startsWith('reentry:') && recent(id.slice('reentry:'.length)))
    || reentryAdjustments(weeks).some((w, _, all) => recent(w.from) && !all.some((b) => addDays(b.until, 1) === w.from && b.factor <= w.factor));
}

// A log that counts as training: everything except recovery.
function realTrainingDates(logs: readonly SessionLog[], byId: Map<string, SessionTemplate>, kind?: 'strength'): string[] {
  return logs
    .filter((l) => {
      const type = byId.get(l.templateId)?.type ?? l.type;
      return kind ? type === kind : type !== 'recovery';
    })
    .map((l) => l.completedDate)
    .sort();
}

// Only when the first day has nothing but recovery. Never a test or race. Deterministic: the earliest day, then the
// order on the day, then the id.
export function reentryFirstDay(
  week: Pick<ReentryWeek, 'from' | 'until'>,
  plannedSessions: readonly PlannedSession[],
  logs: readonly SessionLog[],
  templates: readonly SessionTemplate[],
): ReentryFirstDay | undefined {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  // Already trained on the first day: then it is no rest day.
  if (logs.some((l) => l.completedDate === week.from && (byId.get(l.templateId)?.type ?? l.type) !== 'recovery')) return undefined;
  const first = plannedSessions.filter((s) => s.scheduledDate === week.from && openOn(s, logged)).sort(byDayOrder);
  if (first.length === 0 || first.some((s) => !isRestTemplate(byId.get(s.templateId)))) return undefined;
  const rest = first[0];
  // Heavy legs only move forward with 48 hours after the last heavy leg session: the lock of the proposal keeps the
  // planning round from repairing it later.
  const legsRecent = logs.some((l) => {
    const t = byId.get(l.templateId);
    return !!t && isLegHeavyTemplate(t) && l.completedDate < week.from && daysBetween(l.completedDate, week.from) < 2;
  });
  const training = plannedSessions
    .filter((s) => s.scheduledDate > week.from && s.scheduledDate <= week.until && openOn(s, logged))
    .filter((s) => { const t = byId.get(s.templateId); return !!t && (t.type === 'strength' || t.type === 'cardio') && !isTestOrRace(t) && !(legsRecent && isLegHeavyTemplate(t)); })
    .sort(byDayOrder)[0];
  if (!training) return undefined;
  return {
    date: week.from, restId: rest.id, restName: byId.get(rest.templateId)!.name, trainingId: training.id,
    trainingName: byId.get(training.templateId)!.name, trainingDate: training.scheduledDate,
  };
}

/** The swap, which goes along with Akkoord on the return (horizonPlan.ts, startItems). */
export function reentryFirstDayItems(f: ReentryFirstDay): PlanChangeItem[] {
  const reason = 'Na een pauze is je eerste dag een lichte training, geen herstel.';
  const generatedBy = ['engine/reentry.ts', 'REENTRY'];
  return [
    { plannedSessionId: f.trainingId, action: 'swap', fromDate: f.trainingDate, toDate: f.date, pairedWithSessionId: f.restId, reason, generatedBy },
    { plannedSessionId: f.restId, action: 'swap', fromDate: f.date, toDate: f.trainingDate, pairedWithSessionId: f.trainingId, reason, generatedBy },
  ];
}

/**
 * A light missed training on the first rest day of the return, in the same proposal with Akkoord. Only after a pause
 * without illness; after illness the rest day stays. The row falls in the seven days, so the registers shorten it.
 */
export interface ReentryCatchUp {
  sessionId: string;
  name: string;
  fromDate: string;
  toDate: string;
  // Only when the row had a fixed length: that length times the factor of the return.
  plannedMinutes?: number;
}

export function reentryCatchUp(input: {
  week: ReentryWeek;
  // The first day that can count as missed: the day after the last real training, or the start of the two weeks.
  pauseFrom: string;
  today: string;
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  leave?: LeavePeriod[];
  firstDay?: ReentryFirstDay;
}): ReentryCatchUp | undefined {
  const { week, today, leave, firstDay } = input;
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  // The day of each row after the swap of the first day (the same Akkoord).
  const dateOf = (s: PlannedSession) => (firstDay && s.id === firstDay.trainingId ? firstDay.date : firstDay && s.id === firstDay.restId ? firstDay.trainingDate : s.scheduledDate);
  const isTraining = (templateId: string, type?: string) => (byId.get(templateId)?.type ?? type) !== 'recovery';
  const isWalkRow = (templateId: string) => { const t = byId.get(templateId); return !!t && isPlainWalk(t); };
  // Holiday or trek, and without a gym only for a gym training (the same check as leave.ts#isAwayFor).
  const rules = dayRules({ today, leave });
  const away = (d: string, t?: SessionTemplate) => rules.holds(d, 'off', 'trek') || (!!t && !!rules.noGymPeriod(d) && isGymStrengthTemplate(t));
  // The first rest day: no open training and nothing trained, no day of holiday or trek, and not a day that the swap
  // of the first day already uses.
  let restDay: string | undefined;
  for (let d = week.from; d <= week.until && !restDay; d = addDays(d, 1)) {
    if (firstDay && (d === firstDay.date || d === firstDay.trainingDate)) continue;
    if (away(d) || !dayIsOpen(d) || isOwnFreeDay(d, leave)) continue;
    if (input.plannedSessions.some((s) => dateOf(s) === d && openOn(s, logged) && (isTraining(s.templateId) || isWalkRow(s.templateId)))) continue;
    if (input.logs.some((l) => l.completedDate === d && isTraining(l.templateId, l.type))) continue;
    restDay = d;
  }
  if (!restDay) return undefined;
  const day = restDay;
  // The planning around the rest day after that swap: what is still to come and what was done. The scheduler checks
  // the distance between heavy days.
  const around = input.plannedSessions
    .filter((s) => s.status !== 'skipped' && !s.leave && (dateOf(s) >= today || logged.has(s.id)))
    .map((s) => (dateOf(s) === s.scheduledDate ? s : { ...s, scheduledDate: dateOf(s) }));
  // What was open before a holiday or trek lapses (missedTraining.ts#pauseSince): only what came after it counts.
  const awayStarts = awayPeriods(leave).filter((p) => p.kind !== 'no_gym').map((p) => p.startDate);
  // A guest merged into another training is not missed, so it is not caught up.
  const merged = mergedGuestIds(input.plannedSessions, logged, today);
  // Already topped up in a later training: putting it back too would count it twice.
  const toppedUp = toppedUpIds(input.plannedSessions, logged, today);
  const candidate = input.plannedSessions
    .filter((s) => s.scheduledDate >= input.pauseFrom && s.scheduledDate < today && openOn(s, logged) && !yours(s) && !merged.has(s.id) && !toppedUp.has(s.id))
    .filter((s) => !awayStarts.some((a) => a > s.scheduledDate && a <= today))
    .filter((s) => {
      const t = byId.get(s.templateId);
      // Light: strength or an easy run. No test or race, hard run, long run, mountain trek or heavy leg day.
      if (!t || (t.type !== 'strength' && t.type !== 'cardio') || isTestOrRace(t) || isHardRun(t) || hasRole(t, 'hard_run') || hasRole(t, 'long') || isLegHeavyTemplate(t)) return false;
      // A day of holiday or trek is never missed, and without a gym a gym training is not either.
      if (away(s.scheduledDate, t) || away(day, t) || !dayTakes(day, t)) return false;
      // The rest day must fit what stands around it, by the same rule as the rest of the planning.
      return respectsHeavySpacing(day, t, around, byId, [...input.logs], s.id);
    })
    // The last one missed first, then the order on the day and the id.
    .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate) || a.order - b.order || a.id.localeCompare(b.id))[0];
  if (!candidate) return undefined;
  const minutes = candidate.plannedMinutes !== undefined ? Math.max(5, Math.round((candidate.plannedMinutes * week.factor) / 5) * 5) : undefined;
  return {
    sessionId: candidate.id, name: byId.get(candidate.templateId)!.name, fromDate: candidate.scheduledDate, toDate: day,
    ...(minutes !== undefined ? { plannedMinutes: minutes } : {}),
  };
}

/** The catch-up, which goes along with Akkoord on the return (horizonPlan.ts, startItems). */
export function reentryCatchUpItems(c: ReentryCatchUp): PlanChangeItem[] {
  return [{
    plannedSessionId: c.sessionId, action: 'move', fromDate: c.fromDate, toDate: c.toDate,
    ...(c.plannedMinutes !== undefined ? { plannedMinutes: c.plannedMinutes } : {}),
    reason: 'Na een pauze zonder ziekte haal je een lichte training in op je eerste rustdag.', generatedBy: ['engine/reentry.ts', 'REENTRY'],
  }];
}

/** The settings, the rows and the lines of the return, for the proposal. `stored`: the weeks you accepted before. */
export function reentryChange(p: ReentryParts, stored: readonly ReentryWeek[] = []): { settings: { reentryWeeks: ReentryWeek[] }; notes: string[]; startItems?: PlanChangeItem[] } {
  const weeks = [p.week, ...(p.later ?? [])];
  const from = new Set(weeks.map((w) => w.from));
  const startItems = [...(p.firstDay ? reentryFirstDayItems(p.firstDay) : []), ...reentryEasyItems(p.easy ?? []), ...(p.catchUp ? reentryCatchUpItems(p.catchUp) : [])];
  return { settings: { reentryWeeks: [...stored.filter((w) => !from.has(w.from)), ...weeks] }, notes: [reentryNote(p.week, p.forgeDays, p.firstDay, p.catchUp, p)], ...(startItems.length > 0 ? { startItems } : {}) };
}

export function proposeReentry(inputs: ReentryInputs): ReentryProposal | undefined {
  const { program, today, illnessEpisodes: illness, leavePeriods: leave } = inputs;
  if (!program || inputs.choice === 'off') return undefined;
  if (!mayPropose(today, illness) || isAwayDay(today, leave)) return undefined;
  const back = returnDay(today, illness, leave);
  if (!back) return undefined;
  const byId = new Map(inputs.templates.map((t) => [t.id, t]));
  // The pause runs from the last real training before the return to the first one after it, or to today.
  const trained = realTrainingDates(inputs.logs, byId).filter((d) => d < today);
  const firstAfter = trained.find((d) => d >= back.day);
  // After the first week the return is over, but only when the user trained since: without training it is still the
  // same pause, and the proposal stays.
  if (daysBetween(back.day, today) > OFFER_DAYS && (!back.paused || firstAfter)) return undefined;
  const id = reentryId(back.day);
  if (inputs.respondedIds.has(id)) return undefined;
  // The window starts today, or on the day of return when that is still to come: never in the past.
  const from = back.day > today ? back.day : today;
  const until = addDays(from, WINDOW_DAYS - 1);
  const lookFrom = addDays(back.day, -REENTRY_LOOKBACK_DAYS);
  // Less than two weeks of plan: nothing to measure against.
  if (program.startDate > lookFrom) return undefined;
  // There already is a calmer return that touches these days.
  if (reentryAdjustments(inputs.weeks).some((w) => w.from <= until && w.until >= from)) return undefined;

  const ahead = inputs.plannedSessions.filter((s) => s.status !== 'skipped' && s.scheduledDate >= from && s.scheduledDate <= until);
  // The same protection as for catching up: a race or a goal in between within seven days from the window.
  if (raceWeekGuard({ asOf: from, plannedSessions: [...inputs.plannedSessions], templates: [...inputs.templates], raceGoals: inputs.raceGoals })) return undefined;
  const usual = ahead.filter((s) => byId.get(s.templateId)?.type !== 'recovery').length;
  if (usual === 0) return undefined;
  const done = inputs.logs.filter((l) => l.completedDate >= lookFrom && l.completedDate < back.day && byId.get(l.templateId)?.type !== 'recovery').length;

  const lastTraining = trained.filter((d) => d < back.day).at(-1);
  const pauseDays = lastTraining ? daysBetween(lastTraining, firstAfter ?? today) : undefined;
  const long = pauseDays !== undefined && pauseDays > EASY_ONLY_DAYS;
  // A test or race in those days: the taper and the test go first, and those may not get shorter. After a long pause a
  // test run says nothing about you yet and is too hard, so it becomes an easy run.
  const fixedDay = (s: PlannedSession) => { const t = byId.get(s.templateId); return !!t && isTestOrRace(t) && !(long && !yours(s) && hasRole(t, 'test')); };
  if (ahead.some(fixedDay)) return undefined;
  // One question per pause: an earlier answer for a return within the same pause also holds now. A period that was
  // made longer or recorded afterwards gives a later day of return.
  const pauseFrom = lastTraining ?? lookFrom;
  if ([...inputs.respondedIds].some((r) => r.startsWith('reentry:') && r.slice('reentry:'.length) > pauseFrom && r.slice('reentry:'.length) < back.day)) return undefined;
  const longPause = back.paused && pauseDays !== undefined && pauseDays > REENTRY_PAUSE_DAYS;
  if (!longPause && done >= REENTRY_SHARE * 2 * usual) return undefined;

  // Illness just before those two weeks belongs to the story (ill, a week of nothing, then a holiday): one week extra
  // back. When the last training lies even earlier, everything from there counts.
  const storyFrom = lastTraining && lastTraining < lookFrom ? lastTraining : lookFrom;
  const ill = (illness ?? []).some((e) => e.startDate < back.day && (e.endDate ?? today) >= addDays(storyFrom, -7));
  const away = awayPeriods(leave).some((p) => p.startDate < back.day && p.endDate >= storyFrom);
  const cause: ReentryCause = ill && away ? 'ill_away' : ill ? 'ill' : away ? 'away' : 'quiet';
  // The limit of three weeks holds for the proposal and not for one cause: without a return in the last two weeks
  // never within three weeks of an earlier proposal.
  if (!back.paused && askedRecently(today, inputs.respondedIds, inputs.weeks)) return undefined;
  if (cause === 'quiet' && back.paused) return undefined;
  const [factor, ...rest] = reentrySteps(pauseDays, REENTRY_FACTOR[inputs.choice]);
  const later: ReentryWeek[] = [];
  for (const f of rest) {
    const start = addDays((later.at(-1)?.until ?? until), 1);
    const w = { from: start, until: addDays(start, WINDOW_DAYS - 1), factor: f };
    // In the taper and in the week before a race the return stops: those weeks have a length of their own.
    const guarded = [w.from, w.until].some((asOf) => raceWeekGuard({ asOf, plannedSessions: [...inputs.plannedSessions], templates: [...inputs.templates], raceGoals: inputs.raceGoals })
      || resolveProgramWeek(program, asOf)?.phase.id === PHASE_TAPER);
    if (guarded || inputs.plannedSessions.some((s) => s.status !== 'skipped' && s.scheduledDate >= w.from && s.scheduledDate <= w.until && fixedDay(s))
      || reentryAdjustments(inputs.weeks).some((x) => x.from <= w.until && x.until >= w.from)) break;
    later.push(w);
  }
  // Forge only starts lighter with Akkoord on this return.
  const lastStrength = realTrainingDates(inputs.logs, byId, 'strength').filter((d) => d < today).at(-1);
  const forgeDays = lastStrength ? daysBetween(lastStrength, today) : undefined;
  // Measured to the start of the window, the same as Forge does afterwards (reentryForgeLighter).
  const forge = inputs.forgeLighter && !!lastStrength && forgeDays !== undefined && daysBetween(lastStrength, from) > REENTRY_FORGE_DAYS;
  // Only without training since the return: after a training there is something to recover from.
  const firstDay = firstAfter ? undefined : reentryFirstDay({ from, until }, inputs.plannedSessions, inputs.logs, inputs.templates);
  // After illness the rest day stays.
  const easy = long ? reentryEasyRuns({ from, until }, later.at(-1)?.until ?? until, inputs.plannedSessions, inputs.logs, byId, firstDay) : [];
  // Nor after a long pause: the first week is short on purpose.
  const catchUp = inputs.catchUp === false || long || cause === 'ill' || cause === 'ill_away' ? undefined : reentryCatchUp({
    week: { from, until, factor }, pauseFrom: lastTraining ? addDays(lastTraining, 1) : lookFrom, today, plannedSessions: inputs.plannedSessions,
    logs: inputs.logs, templates: inputs.templates, leave, firstDay,
  });
  return {
    id, week: { from, until, factor }, cause, done, usual,
    ...(lastTraining && pauseDays !== undefined ? { lastTraining, pauseDays, trainedSince: !!firstAfter } : {}),
    ...(later.length > 0 ? { later } : {}),
    ...(easy.length > 0 ? { easy } : {}),
    ...(forge ? { forgeDays } : {}),
    ...(firstDay ? { firstDay } : {}),
    ...(catchUp ? { catchUp } : {}),
  };
}

/**
 * Whether Forge starts lighter in an accepted return. `lastStrengthDate` is the last strength training before this
 * day. The 5% itself is in prescribe.ts, so that it is the same step as "Na een pauze lichter beginnen".
 */
export function reentryForgeLighter(weeks: unknown, date: string, lastStrengthDate: string | undefined): boolean {
  const w = activeReentry(weeks, date);
  // Measured to the start of the stored week, like the proposal: Forge only gets lighter when the proposal the user
  // accepted said so, and only for the first strength training in those days.
  return !!w && !!lastStrengthDate && daysBetween(lastStrengthDate, w.from) > REENTRY_FORGE_DAYS;
}

// `away` is a holiday, a trek or a period without a gym, so never "vakantie".
const CAUSE_TEXT: Record<ReentryCause, string> = {
  ill: ', met ziekte ertussen',
  away: ', met dagen weg ertussen',
  ill_away: ', met ziekte en dagen weg ertussen',
  quiet: '',
};

const count = (n: number) => `${n} ${n === 1 ? 'training' : 'trainingen'}`;
const days = (n: number) => `${n} ${n === 1 ? 'dag' : 'dagen'}`;
const share = (factor: number) => (factor <= 0.5 ? 'de helft' : 'driekwart');

export const REENTRY_TITLE = 'Rustiger instap na je pauze?';

// The dry fact first, in one sentence: how long you did not train. Without a long pause or an earlier training it is
// the two weeks.
function pauseFact(p: ReentryProposal): string {
  const n = p.pauseDays;
  if (n === undefined || n <= REENTRY_PAUSE_DAYS) return `De afgelopen twee weken deed je ${count(p.done)}${CAUSE_TEXT[p.cause]}.`;
  const fact = p.trainedSince ? `Voor je eerste training terug trainde je ${days(n)} niet` : `Je trainde ${days(n)} niet`;
  return `${fact}${CAUSE_TEXT[p.cause]}.`;
}

function reentryForgeLine(forgeDays: number): string {
  return `Je laatste krachttraining was ${days(forgeDays)} geleden, dus je eerste krachttraining in die dagen begint 5% lichter.`;
}

// "Vandaag geen herstel maar je eerste training: Bovenlichaam A komt naar vandaag, de Herstelwandeling naar di 26
// januari."
function reentryFirstDayLine(f: ReentryFirstDay, today?: string): string {
  const isToday = !!today && f.date === today;
  return `${isToday ? 'Vandaag' : `Op ${formatWeekdayDateNL(f.date)}`} geen herstel maar je eerste training: ${f.trainingName} komt naar ${isToday ? 'vandaag' : 'die dag'}, de ${f.restName} naar ${formatWeekdayDateNL(f.trainingDate)}.`;
}

// "Bovenlichaam A van di 16 februari deed je niet: die komt op vr 19 februari, je eerste rustdag in die dagen, net zo
// kort als de rest."
function reentryCatchUpLine(c: ReentryCatchUp, today?: string): string {
  const to = today && c.toDate === today ? 'vandaag' : `op ${formatWeekdayDateNL(c.toDate)}`;
  return `${c.name} van ${formatWeekdayDateNL(c.fromDate)} deed je niet: die komt ${to}, je eerste rustdag in die dagen, net zo kort als de rest.`;
}

/**
 * The proposal in three short lines: how long you did not train, how much lighter, what moves. The reasons and the
 * whole week are behind "Bekijk voorstel".
 */
export function reentryLines(p: ReentryProposal, today?: string): [string, string, string] {
  const when = (d: string) => (today && d === today ? 'vandaag' : formatWeekdayDateNL(d));
  const span = today && p.week.from === today ? 'Vanaf vandaag tot en met' : 'Tot en met';
  const forge = p.forgeDays !== undefined ? ' Je eerste krachttraining begint 5% lichter.' : '';
  const moves = [
    p.easy ? easyShort(p.easy) : '',
    p.firstDay ? `${p.firstDay.trainingName} komt naar ${when(p.firstDay.date)}, de ${p.firstDay.restName} naar ${when(p.firstDay.trainingDate)}.` : '',
    p.catchUp ? `${p.catchUp.name} van ${formatWeekdayDateNL(p.catchUp.fromDate)} haal je ${today && p.catchUp.toDate === today ? 'vandaag' : `op ${formatWeekdayDateNL(p.catchUp.toDate)}`} in.` : '',
  ].filter(Boolean);
  return [
    pauseFact(p),
    `${p.later ? stepsSentence([p.week, ...p.later]) : `${span} ${formatWeekdayDateNL(p.week.until)} duren je trainingen ${share(p.week.factor)} van de gewone tijd.`}${forge}`,
    moves.length > 0 ? moves.join(' ') : 'Welke trainingen er staan en je doeldatum blijven zoals ze zijn.',
  ];
}

export const reentryEffect = (p: ReentryProposal, today?: string): string => reentryLines(p, today).join(' ');

export const REENTRY_WHY = 'In een pauze zakt je conditie, en hoe langer de pauze, hoe meer. Daarom begin je korter en duurt de opbouw langer als je langer weg was. Je doeldatum blijft staan. Driekwart of de helft kies je in Instellingen, Lijf en horloge.';

/** The line in the proposal of the planning round. */
export function reentryNote(week: ReentryWeek, forgeDays?: number, firstDay?: ReentryFirstDay, catchUp?: ReentryCatchUp, { later, easy }: Pick<ReentryParts, 'later' | 'easy'> = {}): string {
  const span = later ? stepsSentence([week, ...later]) : `Van ${formatWeekdayDateNL(week.from)} tot en met ${formatWeekdayDateNL(week.until)} duren je trainingen ${share(week.factor)} van de gewone tijd.`;
  return `${span}${easy ? ` ${easySentence(easy)}` : ''}${forgeDays !== undefined ? ` ${reentryForgeLine(forgeDays)}` : ''}${firstDay ? ` ${reentryFirstDayLine(firstDay)}` : ''}${catchUp ? ` ${reentryCatchUpLine(catchUp)}` : ''} ${inDutch(() => bodyText.reentry.thenUsual)}`;
}

/**
 * A day with only recovery after a long pause: Vandaag then says how long you did not train, instead of that your
 * body builds on this week. It is only text; only the proposal with Akkoord changes the plan.
 */
export function pauseRestDayLine(input: {
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  today: string;
  // Not on a day of holiday or trek and not while building back after illness: those days have a card of their own.
  leave?: LeavePeriod[];
  illness?: IllnessEpisode[];
  // A rest day without movement (rest) or with light movement (active).
  mode?: 'rest' | 'active';
  // The proposal for a calmer return is on screen and says how long it was: here only what today asks.
  told?: boolean;
}): string | undefined {
  if (dayRules({ today: input.today, leave: input.leave, illness: input.illness }).holds(input.today, 'off', 'trek', 'ramp', 'ill', 'ill_light')) return undefined;
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const last = realTrainingDates(input.logs, byId).filter((d) => d < input.today).at(-1);
  if (!last) return undefined;
  const n = daysBetween(last, input.today);
  if (n <= REENTRY_PAUSE_DAYS) return undefined;
  if (input.told) return 'Er staat vandaag geen training.';
  const walk = input.mode === 'active' ? 'wandel een half uur, en ' : '';
  return `Je trainde ${n} dagen niet. Vandaag rustig beginnen: ${walk}houd je eerste training korter dan gewoon.`;
}

/**
 * Putting a return back is a change itself: it gets its own line in the log of changes, so that Ongedaan maken in the
 * notice points at it (revertsProposalId).
 */
export const REENTRY_UNDONE_TITLE = 'Rustiger instap teruggezet';
/** `from`: the first day with the usual length, today or later. */
export const reentryUndoneLine = (from: string): string => inDutch(() => bodyText.reentry.usualFrom(formatWeekdayDateNL(from)));

export function reentryUndoneRecord(id: string, week: Pick<ReentryWeek, 'from' | 'until'>, at: string): PlanChangeProposal {
  return {
    id,
    trigger: 'reentry_planned',
    issue: REENTRY_UNDONE_TITLE,
    changes: [],
    alternatives: [],
    consequences: `${reentryUndoneLine(week.from)} De instap van ${formatWeekdayDateNL(week.from)} tot en met ${formatWeekdayDateNL(week.until)} is weg.`,
    explanation: 'Door jou teruggezet in Aangepast door ASCEND.',
    createdAt: at,
    resolvedAt: at,
    resolution: 'accepted',
  };
}

// A shorter week right after a longer one is a new return.
const joined = (a: ReentryWeek, b: ReentryWeek) => addDays(a.until, 1) === b.from && a.factor <= b.factor;

/** All the weeks of the return this day belongs to: they follow each other without a gap. */
export function reentryWeeksAround(weeks: unknown, from: string): ReentryWeek[] {
  const all = reentryAdjustments(weeks).sort((a, b) => a.from.localeCompare(b.from));
  let i = all.findIndex((w) => w.from === from);
  if (i < 0) return [];
  let end = i;
  while (i > 0 && joined(all[i - 1], all[i])) i--;
  while (end + 1 < all.length && joined(all[end], all[end + 1])) end++;
  return all.slice(i, end + 1);
}

/** The reason beside one training of an accepted return: this week, and what comes after it. */
export function reentryWeekNote(week: ReentryWeek, weeks: unknown): string {
  const next = reentryWeeksAround(weeks, week.from).find((w) => w.from > week.from);
  if (!next) return reentryNote(week);
  const [line] = reentryNote(week).split(` ${inDutch(() => bodyText.reentry.thenUsual)}`);
  return next.factor === week.factor ? line : `${line} ${inDutch(() => bodyText.reentry.thenThreeQuarters)}`;
}

/** The accepted return that runs today, for the card Weer opbouwen. */
export function activeReentry(weeks: unknown, today: string): ReentryWeek | undefined {
  return reentryAdjustments(weeks).find((w) => w.from <= today && w.until >= today);
}

/** "Rustiger instap tot en met zo 13 december: je trainingen duren driekwart van de gewone tijd." */
export function reentryTodayLine(week: ReentryWeek, weeks?: unknown): string {
  const next = reentryWeeksAround(weeks, week.from).find((w) => w.from > week.from && w.factor !== week.factor);
  const last = next ? addDays(next.from, -1) : reentryWeeksAround(weeks, week.from).at(-1)?.until ?? week.until;
  return `Rustiger instap tot en met ${formatWeekdayDateNL(last)}: je trainingen duren ${share(week.factor)} van de gewone tijd. ${next ? inDutch(() => bodyText.reentry.thenThreeQuarters) : inDutch(() => bodyText.reentry.thenUsual)}`;
}
