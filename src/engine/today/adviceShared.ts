import type { MergeContext, MergeCap } from '../history/mergeSessions';
import { isRestTemplate } from '../history/sports';
import { hardRunApart, weekAccepts } from '../running/hardRunApart';
import { isKeyFor, keyRank, type KeyFocus } from '../planning/keySession';
import type { MorningCheckIn } from '../../models/checkIn';
import { FATIGUE_THRESHOLDS } from '../body/legFatigue';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { InjuryNote } from '../../models/injury';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { IllnessEpisode } from '../../models/illness';
import { freshnessAt, isHardRun, respectsHeavySpacing, isLegHeavyTemplate } from '../planning/scheduler';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import type { EnabledSports } from '../history/sports';
import type { PaceRange } from '../running/racePaces';
import { addDays, daysBetween, mondayOfWeek, weekDates, formatWeekdayDateNL } from '../../utils/dates';
import { makeId } from '../../utils/id';
import type { ExtraAdviceInputs } from '../history/extraRun';
import type { TentPackProposal } from '../goals/gr5Profile';
import type { AdviceRule } from '../../data/scheduleRules';
import type { GrowthChoice } from '../../data/goalGrowth';
import type { RaceBlock } from '../running/raceBlock';
import type { RaceLeadIn } from '../running/raceLeadIn';
import type { PlanUpdate } from '../planning/planUpdateOffer';
import type { PreviewMove } from '../planning/proposalPreview';
import type { WeatherForecast } from '../../models/weather';
import type { TestJudgment } from '../../models/testJudgment';
import type { LeavePeriod } from '../../models/leave';
import { isAwayFor, isPauseDay } from '../week/leave';
import type { MarginInput } from '../body/thresholdMargin';
import type { ReentryCatchUp, ReentryChoice, ReentryFirstDay, ReentryWeek } from '../body/reentry';
import type { ReentryEasy } from '../body/reentryLong';
import { idHasRole } from '../planning/templateRoles';
import { RACE_GUARD_DAYS, afterRaceGuard, inClosingRecovery, raceDatesOf } from '../goals/raceWindow';
import type { RecoveryRange } from '../week/dayRules';
import type { DescentClockContext } from '../route/descentClock';
import type { CalibrationContext } from '../route/calibrationTrek';
import type { SleepPattern } from '../body/sleepPattern';

export type AdviceTrigger = 'plan_update' | 'same_muscles_back_to_back' | 'session_missed' | 'session_too_hard' | 'injury_active' | 'strength_irregular';

export interface Advice {
  // Deterministic (rule and subject), so that a response to it sticks.
  id: string;
  trigger: AdviceTrigger;
  ruleId: string;
  title: string;
  effect: string;
  why: string;
  // One fact line for the sheet. Without it the first sentence of `effect` counts.
  lead?: string;
  // The line on the card of Vandaag (day and fact). Without it the lead counts.
  brief?: string;
  // The effect as separate short lines, the first one the fact. A sheet then lists them instead of a paragraph.
  lines?: readonly string[];
  // A practical tip below the changes in the sheet.
  tip?: string;
  // Higher goes first.
  priority: number;
  proposal?: PlanChangeProposal;
  // More than one good way: the best first (the same as `proposal`), and the user chooses which one applies.
  options?: AdviceOption[];
  // The line under the first option in the sheet. Without it: "de kleinste verandering".
  firstOptionNote?: string;
  relatedLogId?: string;
  // Rule REST-WEEK-SKIP: train through the rest week of this Monday. A programme change, not a session change.
  restWeekSkip?: string;
  // Rule REPEAT-WEEK: this week carries last week's load. A programme change that the planning run follows.
  repeatWeek?: string;
  // Rule GR5-PACK-TENT: the pack target of a goal. A goal setting, not a session change.
  goalChange?: { goalId: string; packWeightKg: number };
  // Rule TARGET-TIME: the target time of this goal in minutes. A goal change, not a session change.
  goalTargetTime?: { goalId: string; minutes: number };
  // Rule NO-GOAL-WAVES: a plan without a goal goes into neutral waves. A programme change, so a proposal of its own
  // first shows what changes.
  noGoalWaves?: true;
  // Rule BEGINNER-LADDER: the very light ladder in a running beginner start, first with a proposal of the planning
  // run.
  beginnerLadder?: true;
  // Rule PLAN-UPDATE: a plan from before a rule of the planning gets it, first with a proposal of the planning run.
  planUpdate?: PlanUpdate;
  // The rule of the schedule this advice rests on, so that it can say where it comes from.
  rule?: AdviceRule;
  // What the proposal behind this advice changes, shown before you answer. Not stored.
  moves?: PreviewMove[];
  // Rule RACE-LEAD-IN: the lead-in to the race block, first with a proposal of the planning run.
  raceLeadIn?: RaceLeadIn;
  // With `raceLeadIn`: the build-up around your races rides along, so that one race asks one question.
  raceBuildUpToo?: true;
  // With `raceLeadIn`: the runs that go to another day (steadyRuns.ts), and whether that is all it asks.
  raceMoves?: PlanChangeItem[];
  raceSpread?: true;
  // Rule REENTRY: a calmer re-entry after a break, first with a proposal of the planning run.
  reentry?: ReentryWeek;
  // After a long break: the weeks right after it, and the hard runs of the first week that become easy, with the same consent.
  reentryLater?: ReentryWeek[];
  reentryEasy?: ReentryEasy[];
  // Days since the last strength training, when Forge also starts a little lighter in that re-entry.
  reentryForgeDays?: number;
  // The first day of the re-entry: recovery and the first light training swap days, with the same consent.
  reentryFirstDay?: ReentryFirstDay;
  // After a break without illness: a light missed training on the first rest day, with the same consent.
  reentryCatchUp?: ReentryCatchUp;
  // Rule REENTRY: the trainings of a catch-up advice that gives way to the re-entry. They stay busy (adviceBusyIds),
  // so that nothing asks about them or skips them in silence. Not stored.
  heldCatchUpIds?: string[];
  // Rule REST-RHYTHM: the rest day goes to this day (1 to 5), together with the proposal that moves the trainings.
  // Undo puts both back.
  restDayRhythm?: { restDay: number };
  // The id of the advice that touches the same day or training and has to be answered first. Not stored.
  blockedBy?: string;
  // On the advice that stays: the ones that wait for it. Their trainings stay busy, but they show nowhere as a card.
  // Not stored.
  waiting?: Advice[];
}

// Adds the advices that wait for another one: they still exist, only not as a card.
export function withWaiting(advice: readonly Advice[]): Advice[] {
  return advice.flatMap((a) => [a, ...(a.waiting ?? [])]);
}

// Trainings an advice already speaks for, also those a re-entry holds back. They get no card for a missed training
// and are not skipped automatically.
export function adviceBusyIds(advice: readonly Advice[]): Set<string> {
  const ids = withWaiting(advice).flatMap((a) => [
    ...[a.proposal, ...(a.options?.map((o) => o.proposal) ?? [])].flatMap((p) => p?.changes ?? []).map((c) => c.plannedSessionId),
    ...(a.heldCatchUpIds ?? []),
  ]);
  return new Set(ids.filter((id): id is string => !!id));
}

// While a catch-up advice waits, the question about a missed training waits too.
export function catchUpWaiting(advice: readonly Advice[]): boolean {
  return withWaiting(advice).some((a) => a.ruleId === 'MISSED-CATCH-UP' || (a.heldCatchUpIds?.length ?? 0) > 0);
}

export interface AdviceOption {
  label: string;
  effect: string;
  proposal: PlanChangeProposal;
}

export const MAX_OPTIONS = 3;

export interface MergeInputs extends Pick<MergeContext, 'model' | 'durations' | 'timeCap'> {
  on: boolean;
  cap: MergeCap;
}

export interface AdviceInputs {
  logs: SessionLog[];
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  injuries: InjuryNote[];
  program: Program | null | undefined;
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>> | undefined;
  sameDayPairingPreference: TrainingStrategyProfile['sameDayPairingPreference'];
  enabledSports?: Partial<EnabledSports>;
  respondedIds: Set<string>;
  asOf: string;
  // Sessions a proposal took out are not a skip of the user, so they are never offered back.
  removedByPlanIds?: Set<string>;
  // A session planned while ill never counts as missed.
  illnessEpisodes?: IllnessEpisode[];
  checkIns?: MorningCheckIn[];
  // "Lichter bij vermoeide benen". With 'voorstel' the leg card speaks for a heavy leg day of today, so MORNING-CHECK
  // makes no second card for the same training.
  legEase?: 'voorstel' | 'regel' | 'uit';
  // The user's verdicts on test runs, and the setting that asks first.
  testJudgments?: TestJudgment[];
  askDoubtTest?: boolean;
  // "Doeltijd aanpassen voorstellen". Absent means off.
  proposeTargetTime?: boolean;
  // "Groei bij het rekenen", the same growth as on the goal card. Absent means average.
  goalGrowth?: GrowthChoice;
  // "Nieuwe test voorstellen bij stilstand". Absent means on.
  newTestOnStops?: boolean;
  // The race TEST-DUE reads (adviceTestDue.ts#raceForTest), also when it is the main goal. Absent: it asks nothing.
  testRace?: { goalId: string; name: string; raceDate: string };
  // Your threshold with its history, for the same rule. Absent: only a race asks for a test.
  testThreshold?: MarginInput['settings'];
  // Vacations, treks and free days: the new test and what moves for it avoid them.
  leave?: LeavePeriod[];
  extraSession?: Pick<ExtraAdviceInputs, 'gaps' | 'races' | 'ambition' | 'anchor' | 'restDay' | 'planChangeLog' | 'leave' | 'mountain'>;
  // Present while the main goal still carries the pack weight of a hut trek.
  tentPack?: TentPackProposal;
  // The races that are an intermediate goal; their target time is held against the test.
  raceGoals?: RaceBlock[];
  // The recovery after a closed goal: nothing to catch up, no test run.
  closingRecoveries?: readonly RecoveryRange[];
  // The forecast and the moment it is read. Absent without a place or before the first fetch.
  weather?: { forecast: WeatherForecast; now: Date; leave?: LeavePeriod[] };
  // Absent means off.
  descentClock?: DescentClockContext;
  // The chosen way of training per planned training ("Waar train je?").
  places?: Readonly<Record<string, string>>;
  // Absent means off.
  calibration?: CalibrationContext;
  // The day of the answer per advice id: the descent clock counts its silence from that day.
  answeredOn?: Readonly<Record<string, string>>;
  // 1 to 7. Absent: the rest day of the extra training, if any.
  restDay?: number;
  // The weekday of each place in the week, as the week check reads it, so that the catch-up asks the same check.
  // Absent: the own day of each template.
  slotDays?: Map<string, number>;
  // "Rustdag terugzetten voorstellen". Absent means on.
  restDayBack?: boolean;
  // "Voorstel bij een probleem in de week". Absent means on.
  weekFixProposal?: boolean;
  // "Log op een andere dag koppelen" and the pairs the user declined. A missed training that a loose log may belong
  // to gets the link proposal first, never a catch-up. Absent means on with nothing declined.
  missedLink?: { on: boolean; declined: readonly string[]; declinedOn?: Readonly<Record<string, string>>; places?: Readonly<Record<string, string>>; easyPace?: PaceRange };
  // The planned session with a draft in Forge: it still runs, so it is not caught up and not let go.
  openDraft?: string;
  // A missed strength training that is not caught up can join another one of the same week. Absent or off: nothing.
  merge?: MergeInputs;
  // Rows that an accepted TEST-RETRY proposal turned into a test. When such a retry did not happen, TEST-RETRY speaks
  // for it once more and TEST-MAKE-ROOM stays silent.
  retryRows?: ReadonlySet<string>;
  // The same key session as the line on Ascend. Absent: the long run or the mountain hike.
  keyFocus?: KeyFocus;
  // "Vragen als je week te vol wordt". Absent means on.
  fullWeekAsk?: boolean;
  // `weeks` holds what was accepted before. `forgeLighter`: Forge also starts lighter in the re-entry. `catchUp`:
  // "Gemiste training op je rustdag", absent means on.
  reentry?: { choice: ReentryChoice; weeks?: unknown; forgeLighter?: boolean; catchUp?: boolean };
  // Two weeks of sleep, and whether an earlier answer about it still holds. Absent without a watch or switched off.
  sleep?: { pattern: SleepPattern; quiet: boolean };
  // The first day for a new placement: tomorrow once the evening has started. Absent: today.
  placeFrom?: string;
  // Internal: leaves TEST-RETRY out when it checks its own end state, otherwise it would call itself.
  noRetry?: boolean;
}

export const LOAD_SPORT_TYPES = new Set(['cardio', 'hiking']);

// Done with its own log, or with a loose log of the same training within two days that was never linked.
export function isDone(s: PlannedSession, logs: SessionLog[], loggedIds: Set<string | undefined>): boolean {
  if (loggedIds.has(s.id)) return true;
  return logs.some((l) => !l.plannedSessionId && l.templateId === s.templateId && Math.abs(daysBetween(l.completedDate, s.scheduledDate)) <= 2);
}

// Sessions from before week 1 belong to an old schedule and never count against the user.
export function inProgram(s: PlannedSession, program: Program | null | undefined): boolean {
  return !program || s.scheduledDate >= mondayOfWeek(program.startDate);
}

export function proposal(issue: string, items: PlanChangeItem[], consequences: string, explanation: string): PlanChangeProposal {
  return { id: makeId('planchange'), trigger: 'session_skipped', issue, changes: items, alternatives: [], consequences, explanation, createdAt: new Date().toISOString() };
}

// `raceWeekGuard` reads only the race day of a goal, so a caller with bare dates can ask it too.
type RaceWeekInput = Pick<AdviceInputs, 'asOf' | 'plannedSessions' | 'templates'> & { raceGoals?: readonly { raceDate: string }[] };

// The week before a race and the race day itself: no catch-up and no training on the rest day.
export function raceWeekGuard(inputs: RaceWeekInput): boolean {
  const until = addDays(inputs.asOf, RACE_GUARD_DAYS);
  const near = (d: string) => d >= inputs.asOf && d <= until;
  const byId = new Map(inputs.templates.map((t) => [t.id, t]));
  return inputs.plannedSessions.some((s) => s.status !== 'skipped' && near(s.scheduledDate) && idHasRole(s.templateId, 'race', byId))
    || (inputs.raceGoals ?? []).some((r) => near(r.raceDate));
}

// The week after a race: nothing to catch up, not even from the taper. raceWeekGuard only looks ahead. Holds as well
// while the recovery of a closed goal runs, with the days of that closing.
export function recoveryWeekGuard(inputs: Pick<AdviceInputs, 'asOf' | 'plannedSessions' | 'templates' | 'closingRecoveries'>): boolean {
  return afterRaceGuard(inputs.asOf, raceDatesOf(inputs.plannedSessions, inputs.templates))
    || inClosingRecovery(inputs.asOf, inputs.closingRecoveries);
}

// Away for this training: a vacation or trek, or no gym for what needs one. A run can be caught up on a day without a
// gym.
const awayOn = (date: string, inputs: Pick<AdviceInputs, 'leave'>, template?: SessionTemplate) => !!inputs.leave?.length && (template ? isAwayFor(date, template, inputs.leave) : isPauseDay(date, inputs.leave));

// The same week check as "Let op" in Week, for a catch-up of the key session.
const weekTakes = (date: string, session: PlannedSession, template: SessionTemplate, inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, removeIds: string[] = []) =>
  weekAccepts(date, session, { ...inputs, slotDays: inputs.slotDays }, { plannedMinutes: keyCatchUpShort(session, template, date, inputs, templateById)?.minutes, removeIds });

// Up to the end of the week of `session`, with room under the time budget and 48 hours to other heavy sessions.
export function findCatchUpDate(
  session: PlannedSession,
  template: SessionTemplate,
  inputs: AdviceInputs,
  templateById: Map<string, SessionTemplate>,
  fromDate: string,
  opts: { hardApart?: boolean } = {},
): string | undefined {
  const week = inputs.plannedSessions.filter((s) => s.weekStartDate === session.weekStartDate && s.id !== session.id && s.status !== 'skipped');
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  for (const date of weekDates(session.weekStartDate)) {
    if (date < fromDate || (inputs.placeFrom && date < inputs.placeFrom)) continue;
    if (awayOn(date, inputs, template)) continue;
    if (!dayHasRoomFor(date, template, week, templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf)) continue;
    // Also across the week boundary (a Sunday catch-up before a Monday leg day). A session that was itself missed
    // carries no load. The room on the day stays a matter of this week.
    const withLoad = inputs.plannedSessions.filter((other) => other.id !== session.id && other.status !== 'skipped' && (other.scheduledDate >= inputs.asOf || loggedIds.has(other.id)));
    if (!respectsHeavySpacing(date, template, withLoad, templateById, inputs.logs, session.id)) continue;
    if (opts.hardApart && !hardRunApart(date, session, template, inputs, templateById)) continue;
    if (opts.hardApart && !weekTakes(date, session, template, inputs, templateById)) continue;
    return date;
  }
  return undefined;
}

// Nearest first, with the same checks as findCatchUpDate.
export function catchUpDates(session: PlannedSession, template: SessionTemplate, inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, fromDate: string, accept: (date: string) => boolean = () => true, opts: { hardApart?: boolean } = {}): string[] {
  const out: string[] = [];
  for (let from = fromDate, n = 0; n < 7; n++) {
    const found = findCatchUpDate(session, template, inputs, templateById, from, opts);
    if (!found) break;
    if (accept(found)) out.push(found);
    from = addDays(found, 1);
  }
  return out;
}

// The first option is the proposal itself. With one day there is no choice to show.
export function moveOptions(title: string, item: PlanChangeItem, dates: string[], name: string, why: string, effectFor: (date: string) => string): { proposal: PlanChangeProposal; options?: AdviceOption[] } {
  const all = dates.slice(0, MAX_OPTIONS).map((d) => ({
    label: `${name} naar ${formatWeekdayDateNL(d)}`,
    effect: effectFor(d),
    proposal: proposal(title, [{ ...item, toDate: d }], `${name} schuift naar ${formatWeekdayDateNL(d)}.`, why),
  }));
  return { proposal: all[0].proposal, options: all.length > 1 ? all : undefined };
}

// A planned rest day today or tomorrow after a day without any training: there is nothing to recover from, so it can
// carry the missed key session. Works across the week boundary too.
export function findRestDayToUse(
  session: PlannedSession,
  template: SessionTemplate,
  inputs: AdviceInputs,
  templateById: Map<string, SessionTemplate>,
  opts: { hardApart?: boolean } = {},
): PlannedSession | undefined {
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const isRest = (s: PlannedSession) => isRestTemplate(templateById.get(s.templateId));
  const isTraining = (s: PlannedSession) => templateById.get(s.templateId)?.type !== 'recovery';
  for (const date of [inputs.asOf, addDays(inputs.asOf, 1)]) {
    const rest = inputs.plannedSessions.find((s) => s.scheduledDate === date && s.status !== 'skipped' && isRest(s) && !loggedIds.has(s.id));
    if (!rest || (inputs.placeFrom && date < inputs.placeFrom) || awayOn(date, inputs, template)) continue;
    const dayBefore = addDays(date, -1);
    const trainedDayBefore = inputs.logs.some((l) => l.completedDate === dayBefore && templateById.get(l.templateId)?.type !== 'recovery');
    if (trainedDayBefore) continue;
    // "Vandaag deed je geen training" only holds when nothing is open any more today.
    if (dayBefore === inputs.asOf && inputs.plannedSessions.some((s) => s.scheduledDate === dayBefore && s.id !== session.id && s.status !== 'skipped' && isTraining(s) && !loggedIds.has(s.id))) continue;
    const sameDay = inputs.plannedSessions.filter((s) => s.scheduledDate === date && s.id !== rest.id && s.status !== 'skipped' && isTraining(s));
    if (sameDay.length > 0) continue;
    const around = inputs.plannedSessions.filter((s) => s.id !== session.id && s.id !== rest.id && s.status !== 'skipped' && (s.scheduledDate >= inputs.asOf || loggedIds.has(s.id)));
    if (!respectsHeavySpacing(date, template, around, templateById, inputs.logs, session.id)) continue;
    if (opts.hardApart && !hardRunApart(date, session, template, inputs, templateById, [rest.id])) continue;
    if (opts.hardApart && !weekTakes(date, session, template, inputs, templateById, [rest.id])) continue;
    return rest;
  }
  return undefined;
}

// Undefined keeps the normal length. A long training caught up in the next week, which has a key session of its own,
// gets the short version: two full ones in one week, often after a week with little training, is a jump in volume.
export function catchUpMinutes(session: PlannedSession, template: SessionTemplate, toDate: string, inputs: AdviceInputs, templateById: Map<string, SessionTemplate>): number | undefined {
  const week = mondayOfWeek(toDate);
  if (week === mondayOfWeek(session.scheduledDate)) return undefined;
  const ownKey = inputs.plannedSessions.some((o) => {
    const t = templateById.get(o.templateId);
    return o.id !== session.id && o.status !== 'skipped' && mondayOfWeek(o.scheduledDate) === week && !!t && isKeySession(t);
  });
  if (!ownKey) return undefined;
  return shortOf(template);
}

const shortOf = (template: SessionTemplate) => template.durationVariants.short ?? Math.max(15, Math.round((template.durationVariants.full * 0.75) / 5) * 5);

// The short version only when the next week has a key session of the same tier. A tempo run in a week with only a
// long run stays full. `own` names that week's key session for the sentence. Undefined keeps the normal length.
export function keyCatchUpShort(session: PlannedSession, template: SessionTemplate, toDate: string, inputs: AdviceInputs, templateById: Map<string, SessionTemplate>): { minutes: number; own: string } | undefined {
  const week = mondayOfWeek(toDate);
  if (week === mondayOfWeek(session.scheduledDate)) return undefined;
  const rank = keyRank(template, inputs.keyFocus);
  if (rank === undefined) return undefined;
  const own = inputs.plannedSessions.find((o) => {
    const t = templateById.get(o.templateId);
    return o.id !== session.id && o.status !== 'skipped' && mondayOfWeek(o.scheduledDate) === week && !!t && keyRank(t, inputs.keyFocus) === rank;
  });
  const ownTemplate = own && templateById.get(own.templateId);
  return ownTemplate ? { minutes: shortOf(template), own: ownTemplate.name } : undefined;
}

// Without a focus: the long run or the mountain hike.
export function isKeySession(template: SessionTemplate, focus?: KeyFocus): boolean {
  return isKeyFor(template, focus);
}

// Moved leg strength must not leave the next hard session in the two days after it too heavy.
export function leavesNextHardFresh(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, d: string, s: PlannedSession, others: PlannedSession[]): boolean {
  const t = templateById.get(s.templateId);
  if (!t || !isLegHeavyTemplate(t)) return true;
  const hard = others.find((o) => { const ot = templateById.get(o.templateId); return !!ot && ot.type !== 'strength' && ot.type !== 'recovery' && (isHardRun(ot) || isLegHeavyTemplate(ot)) && daysBetween(d, o.scheduledDate) >= 0 && daysBetween(d, o.scheduledDate) <= 2; });
  if (!hard) return true;
  if (hard.scheduledDate === d) return false;
  return freshnessAt(hard.scheduledDate, others.filter((o) => o.id !== hard.id), templateById, inputs.logs, { id: s.id, templateId: s.templateId, date: d, plannedMinutes: s.plannedMinutes }).index <= FATIGUE_THRESHOLDS.hard.fresh;
}
