// The strength model read from the logs, for the page Kracht: per exercise what ASCEND would have advised before each
// training ("vergelijking"), next to what was done. Nothing here changes a plan or a log.

import { withExerciseSwaps } from '../session/exerciseSwaps';
import { exerciseById } from '../../../data/exercises';
import type { Exercise } from '../../../models/exercise';
import type { Program } from '../../../models/program';
import type { ExercisePrescription, SessionLog, SessionTemplate } from '../../../models/training';
import { addDays, daysBetween, formatDateNL } from '../../../utils/dates';
import { legsTiredText as text } from '../../../text/legsTired';
import { cleanExerciseName, matchExercise, normalizeExerciseName } from '../exercises/exerciseMatch';
import { significantPain } from '../../body/pain';
import { FATIGUE_THRESHOLDS, LEG_AREAS, clampFactor, fatigueEvents, fatigueWord, legFatigueOn, type FatigueEvent, type LegFatigueInputs } from '../../body/legFatigue';
import { logSport } from '../../history/sports';
import { legPainOpen, legSorenessList, soreFromNotes, type SoreSource } from '../../body/legSoreness';
import { checkDone, checkProposal, checkRow, isNear, logOrigin, summariseChecks, targetIndexOf, targetOfSlot, type CheckOrigin, type CheckSummary, type RepTarget, type RowCheck } from './prescriptionCheck';
import { analyseSessions, deriveRange, referenceWeight, topSetOf, type RepRange, type SessionInput, type SessionPoint } from './strengthModel/sessionAnalysis';
import { dumbbellTotalFor, onDumbbellBasis, onReadBasis, lastDateBefore } from './strengthModel/readBasis';
import { describePlannedSet, type Prescription } from './strengthModel/prescription';
import type { LegsTired } from './legsTired';
import { ownFatigue } from './strengthModel/setFatigue';
import { lastWeightMismatch, prescribe } from './strengthModel/prescribe';
import { estimateSet, setLoad } from './strengthModel/setEstimate';
import type { ResolvedStrengthSettings } from './strengthSettings/strengthSettingsShape';
import { loadFromExternal } from './strengthWeights';
import { SPOTTER_MIN_RIR, spotterAppliesOnLog } from '../session/spotter';
import { tiredByPartner } from '../session/supersetFatigue';
import { isWorkSet } from '../session/workSets';
import { correctionKey, effectiveStrengthData } from '../exercises/exerciseCorrection';
import { gymField } from '../exercises/gymCorrection';

// The thresholds of a mountain hike, a long run or a hard run in the 48 hours before a leg exercise. The numbers are
// choices of this file.
const HIKE_CLIMB_M = 500;
const LONG_HIKE_MINUTES = 180;
const LONG_RUN_MINUTES = 75;
export const HARD_RUN_RPE = 7;
export const HARD_RUN_MINUTES = 20;

function hardLegLabel(log: SessionLog): string | undefined {
  const sport = logSport(log);
  const data = log.outdoorData ?? log.cardioData;
  const climb = Math.max(log.outdoorData?.elevationGainM ?? 0, log.outdoorData?.elevationLossM ?? 0, data?.elevationGainM ?? 0);
  if (sport === 'hiking') {
    if (climb >= HIKE_CLIMB_M) return text.mountainHike;
    if (log.durationMinutes >= LONG_HIKE_MINUTES) return text.longHike;
  }
  if (sport === 'running') {
    if (log.durationMinutes >= LONG_RUN_MINUTES) return text.longRun;
    if ((log.rpe ?? 0) >= HARD_RUN_RPE && log.durationMinutes >= HARD_RUN_MINUTES) return text.hardRun;
  }
  return undefined;
}

export interface LegsDeps {
  logs: SessionLog[];
  templates: SessionTemplate[];
  program?: Program | null;
  bodyKg?: number;
  events?: FatigueEvent[];
  /** Muscle soreness you reported (the morning check or "Hoe voelt je lijf?") also makes the legs tired. */
  sore?: SoreSource;
  /** Your own leg index (legIndexLearning.ts). Always at least 1 here, so it is never more lenient than the model. */
  factor?: number;
  /** The real day, when a planned training is done earlier. Only for the words. */
  today?: string;
}

const indexInputs = (date: string, deps: LegsDeps): LegFatigueInputs => ({ logs: deps.logs, plannedSessions: [], templates: deps.templates, today: date, bodyKg: deps.bodyKg, program: deps.program, factor: Math.max(1, clampFactor(deps.factor)) });

function indexFor(date: string, deps: LegsDeps) {
  const inputs = { ...indexInputs(date, deps), ...(deps.sore ? { soreness: legSorenessList(deps.sore.checkIns, deps.sore.injuries) } : {}) };
  return legFatigueOn(date, inputs, deps.events ?? fatigueEvents(inputs));
}

/**
 * Whether the legs are tired on this day, from the 48 hours before (a mountain hike, a long or hard run) or by the
 * leg index. `before` is the moment of the training itself: on the same day only what came earlier counts.
 */
export function legsTiredAt(date: string, before: string | undefined, deps: LegsDeps): LegsTired | undefined {
  // The index leaves out the day itself, so after a hard run or hike of today it says nothing about these legs.
  const day = deps.today && deps.today < date ? deps.today : date;
  // For a training that is already logged, a report of soreness on that day itself does not count: it has no time and
  // can be from after the training.
  const soreOn = (on: string) => !!deps.sore && soreFromNotes(deps.sore.injuries, deps.sore.checkIns, on, !before);
  // `painRecent` leaves out the day itself.
  const painOn = (on: string) => deps.logs.some((l) => l.completedDate === on && significantPain(l).some((p) => LEG_AREAS.includes(p.area)));
  const withIndex = (because: string): LegsTired => {
    if (before || deps.logs.some((l) => l.completedDate === day && l.type !== 'strength' && hardLegLabel(l))) return { because };
    const { index, painRecent } = indexFor(day, deps);
    if (fatigueWord(index).level > 0) return { because };
    return { because, fresh: true, ...(soreOn(day) || soreOn(date) ? { reported: 'sore' } : painRecent || painOn(day) || legPainOpen(deps.sore?.injuries ?? [], day) ? { reported: 'pain' } : {}) };
  };
  for (const log of deps.logs) {
    if (log.type === 'strength') continue;
    const ago = daysBetween(log.completedDate, date);
    if (ago < 0 || ago > 2) continue;
    if (ago === 0 && before && log.completedAt >= before) continue;
    const label = hardLegLabel(log);
    if (label) return withIndex(text.when(label, daysBetween(log.completedDate, day)));
  }
  if (soreOn(date)) return withIndex(text.soreness);
  const inputs = indexInputs(date, deps);
  const events = deps.events ?? fatigueEvents(inputs);
  const result = legFatigueOn(date, inputs, events);
  if (result.index > FATIGUE_THRESHOLDS.hard.fresh) return { because: text.heavyDays };
  return undefined;
}

interface HistorySession extends SessionInput {
  logId: string;
  trainingName: string;
  templateId?: string;
  /** Where the training came from (logOrigin in prescriptionCheck.ts). */
  origin?: CheckOrigin;
  tired?: LegsTired;
}

export interface ExerciseHistory {
  key: string;
  exercise?: Exercise;
  /** Dutch name from the list, otherwise the name as it came in. */
  name: string;
  sessions: HistorySession[];
}

export function exerciseKey(exerciseId: string, exerciseName: string): { key: string; exercise?: Exercise } {
  const exercise = exerciseById(exerciseId) ?? (matchExercise(exerciseName) ? exerciseById(matchExercise(exerciseName)!) : undefined);
  return { key: exercise?.id ?? `naam:${normalizeExerciseName(exerciseName)}`, exercise };
}

// A source that logs the total of two dumbbells has only one to log here.
const ONE_ARM = /\b(single|one)[- ]arm\b/i;

/** Whether this exercise came from a source that logs the total of two dumbbells. */
export const fromTotalSource = (log: Parameters<typeof logOrigin>[0], exerciseName: string): boolean => logOrigin(log) === 'macrofactor' && !ONE_ARM.test(exerciseName);

export function exerciseHistories(logs: SessionLog[], templates: SessionTemplate[], deps: LegsDeps): ExerciseHistory[] {
  const names = new Map(templates.map((t) => [t.id, t.name]));
  const events = deps.events ?? fatigueEvents({ logs: deps.logs, plannedSessions: [], templates: deps.templates, today: '9999-12-31', program: deps.program });
  const map = new Map<string, ExerciseHistory>();
  const tiredCache = new Map<string, LegsTired | undefined>();
  for (const log of [...logs].sort((a, b) => a.completedAt.localeCompare(b.completedAt))) {
    for (const entry of effectiveStrengthData(log) ?? []) {
      if (!entry.sets.some(isWorkSet)) continue;
      const { key, exercise } = exerciseKey(entry.exerciseId, entry.exerciseName);
      let history = map.get(key);
      if (!history) {
        history = { key, exercise, name: exercise?.name ?? cleanExerciseName(entry.exerciseName), sessions: [] };
        map.set(key, history);
      }
      const partnerTired = entry.sets.some((s) => tiredByPartner(log, exercise, s));
      const existing = history.sessions.find((s) => s.logId === log.id);
      if (existing) {
        existing.sets = [...existing.sets, ...entry.sets];
        if (partnerTired) existing.partnerTired = true;
        continue;
      }
      let tired: LegsTired | undefined;
      if (exercise?.loadsLegs) {
        const ck = log.id;
        if (!tiredCache.has(ck)) tiredCache.set(ck, legsTiredAt(log.completedDate, log.completedAt, { ...deps, events }));
        tired = tiredCache.get(ck);
      }
      history.sessions.push({ date: log.completedDate, sets: [...entry.sets], logId: log.id, trainingName: names.get(log.templateId) ?? 'Krachttraining', templateId: log.templateId, ...(logOrigin(log) ? { origin: logOrigin(log) } : {}), ...(fromTotalSource(log, entry.exerciseName) ? { totalSource: true as const } : {}), legsTired: !!tired, ...(partnerTired ? { partnerTired } : {}), ...(tired ? { tired } : {}), ...gymField(log) });
    }
  }
  return [...map.values()];
}

interface LinePoint {
  label: string;
  value: number;
  /** The day of the training (ISO), so the line can be read at a date. */
  date?: string;
}

export interface ExerciseView {
  history: ExerciseHistory;
  points: SessionPoint[];
  range: RepRange;
  /**
   * What you can handle for the middle of the rep range, per training: the line of the chart. Not the estimated
   * maximum.
   */
  line: LinePoint[];
  /** The last point of the line, with the reps and reps in reserve it is for. */
  now?: { weightKg: number; reps: number; rir: number };
  next?: Prescription;
  /** The last weight is something the gym profile cannot make: no proposal. */
  weightMismatch?: boolean;
  /** The estimated strength (shown in the explanation only). */
  strengthKg?: number;
}

/** The history with two dumbbells written down in one way (`onDumbbellBasis`), so that a screen never mixes both. */
export function onOneBasis(history: ExerciseHistory, settings: ResolvedStrengthSettings): ExerciseHistory {
  const sessions = onDumbbellBasis(history.exercise, settings, history.sessions);
  return sessions === history.sessions ? history : { ...history, sessions };
}

/**
 * Your own drop per set from every exercise Forge knows before `date`, on the basis the model reads (setFatigue.ts#ownFatigue).
 * Undefined with a fixed drop.
 */
export function fatigueStartOf(histories: Iterable<ExerciseHistory>, settings: ResolvedStrengthSettings, bodyKg: number | undefined, date: string): number | undefined {
  if (settings.fatigue !== 'learned') return undefined;
  const parts = [...histories].filter((h) => h.exercise).map((h) => {
    const read = onReadBasis(h.exercise, settings, h.sessions);
    return { sessions: read.filter((s) => s.date < date), ctx: { exercise: h.exercise, bodyKg, maxToFailure: settings.estimateUpTo, dumbbellTotal: dumbbellTotalFor({ exercise: h.exercise, sessions: read, date, settings }) } };
  });
  return ownFatigue(parts, settings.workSets === 'equal').perSet;
}

// One answer for the whole history, by the same rule as for a proposal (`dumbbellTotalFor`) but over every weight
// logged.
function historyDumbbellTotal(history: ExerciseHistory, settings: ResolvedStrengthSettings): boolean {
  return dumbbellTotalFor({ exercise: history.exercise, sessions: history.sessions, date: '9999-12-31', settings });
}

export function exerciseView(raw: ExerciseHistory, settings: ResolvedStrengthSettings, bodyKg: number | undefined, today: string, tiredNow?: LegsTired, strengthDates?: string[], fatigueStart?: number): ExerciseView {
  const history = onOneBasis(raw, settings);
  // "Afvinken telt als het doel": the line reads the sets as the proposal does (assumedSets.ts).
  const ctx = { exercise: history.exercise, bodyKg, maxToFailure: settings.estimateUpTo, dumbbellTotal: historyDumbbellTotal(history, settings), ...(settings.assumedCounts ? { confirm: {} } : {}) };
  const points = analyseSessions(onReadBasis(history.exercise, settings, history.sessions), ctx);
  const range = deriveRange(points);
  const line: LinePoint[] = [];
  let now: ExerciseView['now'];
  for (const p of points) {
    if (p.smoothed === undefined) continue;
    const ref = referenceWeight(p.smoothed, range, ctx);
    if (!ref) continue;
    line.push({ label: formatDateNL(p.date), value: ref.weightKg, date: p.date });
    now = { weightKg: ref.weightKg, reps: ref.reps, rir: range.rir };
  }
  const date = lastDateOrToday(history, today);
  const lastStrengthDate = strengthDates ? lastDateBefore(strengthDates, date) : undefined;
  const input = { exercise: history.exercise, sessions: history.sessions, date, bodyKg, settings, tired: tiredNow, fatigueStart, ...(lastStrengthDate ? { lastStrengthDate } : {}) };
  const next = prescribe(input);
  const weightMismatch = !next && lastWeightMismatch(input);
  return { history, points, range, line, now, next, ...(weightMismatch ? { weightMismatch } : {}), strengthKg: [...points].reverse().find((p) => p.smoothed !== undefined)?.smoothed };
}

// A training can be today itself; the prescription is for after the last one.
function lastDateOrToday(history: ExerciseHistory, today: string): string {
  const last = history.sessions.reduce((m, s) => (s.date > m ? s.date : m), '');
  return today > last ? today : addDays(last, 1);
}

export function exerciseViews(histories: ExerciseHistory[], settings: ResolvedStrengthSettings, bodyKg: number | undefined, today: string, tiredNow?: LegsTired): ExerciseView[] {
  const strengthDates = histories.flatMap((h) => h.sessions.map((s) => s.date));
  const fatigueStart = fatigueStartOf(histories, settings, bodyKg, '9999-12-31');
  return histories
    .map((h) => exerciseView(h, settings, bodyKg, today, tiredNow, strengthDates, fatigueStart))
    .sort((a, b) => b.history.sessions.length - a.history.sessions.length || a.history.name.localeCompare(b.history.name, 'nl'));
}

export interface ComparisonRow {
  logId: string;
  date: string;
  trainingName: string;
  exerciseKey: string;
  exerciseName: string;
  prescribed: string;
  actual: string;
  prescribedKg: number;
  actualKg: number;
  withinOneStep: boolean;
  reason: string;
  /** Why the advice was what it was, in a word: 'tired' means tired legs explained it. */
  kind: Prescription['kind'];
  /**
   * "Raak" for this exercise of this training; absent without reps in reserve or without a known origin
   * (prescriptionCheck.ts).
   */
  check?: RowCheck;
  /**
   * You chose "Lichter" for this training (legDayEase.ts): a deliberately lighter training is a miss of neither the
   * proposal nor you, so it has no check and does not count in the accuracy.
   */
  eased?: boolean;
}

// The slot of this training for this exercise: of the template, or of the other exercise that stood there that day.
function slotFor(templates: SessionTemplate[] | undefined, settings: ResolvedStrengthSettings, log: { templateId?: string; date: string }, key: string): ExercisePrescription | undefined {
  const template = templates?.find((t) => t.id === log.templateId);
  if (!template?.exercises) return undefined;
  const inList = (slots: readonly ExercisePrescription[]) => slots.find((e) => exerciseKey(e.id, e.exerciseName).key === key);
  return inList(template.exercises) ?? (settings.exerciseSwaps ? inList(withExerciseSwaps(template.exercises, settings, template.id, log.date)) : undefined);
}

export function comparisonRows(histories: ExerciseHistory[], settings: ResolvedStrengthSettings, bodyKg: number | undefined, templates?: SessionTemplate[], eased?: ReadonlySet<string>): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  const strengthDates = histories.flatMap((x) => x.sessions.map((s) => s.date));
  const starts = new Map<string, number | undefined>();
  const startAt = (date: string) => {
    if (!starts.has(date)) starts.set(date, fatigueStartOf(histories, settings, bodyKg, date));
    return starts.get(date);
  };
  for (const h of histories.map((x) => onOneBasis(x, settings))) {
    const dumbbellTotal = historyDumbbellTotal(h, settings);
    const ctx = { exercise: h.exercise, bodyKg, maxToFailure: settings.estimateUpTo, dumbbellTotal };
    for (let i = 1; i < h.sessions.length; i++) {
      const s = h.sessions[i];
      const slot = slotFor(templates, settings, s, h.key);
      const plan0 = targetOfSlot(slot);
      // Without a spotter Forge prescribes at least 1 in reserve (spotter.ts). A proposal with that deliberate 1,
      // where the plan asked 0, is tested against its own target and is no miss; what you did yourself is still
      // tested against what the plan asked. The gym and the date are those of this log, so an old training counts as
      // it did then (SPOTTER_SINCE), and a log from a gym with safety arms got no 1.
      const spotter = spotterAppliesOnLog(h.exercise, settings, s.date, s.gymProfileId);
      const raisedFromPlan = spotter && plan0?.rir !== undefined && plan0.rir < SPOTTER_MIN_RIR;
      const plan = raisedFromPlan && plan0 ? { ...plan0, rir: SPOTTER_MIN_RIR } : plan0;
      const planned = plan && plan.low !== undefined && plan.high !== undefined ? { plan } : {};
      const lastStrengthDate = lastDateBefore(strengthDates, s.date);
      const rx = prescribe({ exercise: h.exercise, sessions: h.sessions.slice(0, i), date: s.date, bodyKg, settings, tired: s.tired, fatigueStart: startAt(s.date), ...planned, ...(lastStrengthDate ? { lastStrengthDate } : {}) });
      const top = topSetOf(s.sets, ctx);
      if (!rx || !top) continue;
      // The same set on both sides: the work set the target belongs to (the first that is not to failure; back-off
      // sets with another target are skipped), against the proposal for that same set. Without it, the heaviest set.
      const workSets = s.sets.filter((x) => isWorkSet(x) && x.reps > 0 && setLoad(x, ctx) !== undefined);
      const index = targetIndexOf(slot);
      const measuredSet = workSets[index];
      const proposed = rx.sets[index] ?? rx.sets[0];
      const done = measuredSet ?? { weightKg: top.weightKg, reps: top.reps, rir: top.rir };
      const doneKg = done.weightKg ?? 0;
      if (proposed.weightKg === 0 && doneKg === 0) continue;
      const actualSet = { weightKg: doneKg, repsLow: done.reps, repsHigh: done.reps, rir: done.rir ?? 0 };
      const actual = done.rir === undefined ? describeActual(h.exercise, doneKg, done.reps) : describePlannedSet(h.exercise, actualSet);
      const withinOneStep = Math.abs(doneKg - proposed.weightKg) <= rx.stepKg + 1e-6;
      // Only an exercise that loads the legs was done lighter; upper body and trunk stayed as prescribed.
      const easedLog = !!eased?.has(s.logId) && !!h.exercise?.loadsLegs;
      let check: RowCheck | undefined;
      if (!easedLog && s.origin && measuredSet && done.rir !== undefined) {
        const target: RepTarget = { low: rx.range.low, high: rx.range.high, rir: rx.range.rir };
        // The strength of the day: the best work set (a pyramid or a top set with back-offs: the heaviest effort, not
        // one lucky or tired set between).
        const strengths = s.sets.map((x) => estimateSet(x, ctx)?.strengthKg).filter((v): v is number => v !== undefined);
        const strengthKg = strengths.length > 0 ? Math.max(...strengths) : undefined;
        const doneLoad = setLoad(done, ctx);
        const proposedLoad = loadFromExternal(h.exercise, proposed.weightKg, bodyKg, dumbbellTotal);
        if (strengthKg !== undefined && doneLoad !== undefined) {
          // A log made by hand counts as measured only when it followed the proposal.
          const measured = s.origin === 'forge' && withinOneStep;
          const didTarget: RepTarget = raisedFromPlan && plan0?.rir !== undefined ? { ...target, rir: plan0.rir } : target;
          // Your side is always tested against what the plan asked (didTarget), that of ASCEND against its own
          // target.
          const doneSide = measured ? checkDone(done, didTarget) : checkProposal(strengthKg, doneLoad, didTarget);
          const proposalSide = proposedLoad !== undefined ? checkProposal(strengthKg, proposedLoad, target) : undefined;
          check = checkRow(s.origin, target, doneSide, proposalSide, measured, proposedLoad !== undefined && isNear(proposedLoad, doneLoad));
          // The target of your side is added as soon as it differs from that of ASCEND.
          if (check && didTarget.rir !== target.rir) {
            const ownSide = measured ? checkDone(done, target) : undefined;
            check = { ...check, didTarget, ...(ownSide ? { ascend: { ...ownSide, measured: true } } : {}) };
          }
        }
      }
      rows.push({
        logId: s.logId,
        date: s.date,
        trainingName: s.trainingName,
        exerciseKey: h.key,
        exerciseName: h.name,
        prescribedKg: proposed.weightKg,
        prescribed: describePlannedSet(h.exercise, proposed),
        actualKg: doneKg,
        actual,
        withinOneStep,
        reason: easedLog ? 'Bewust lichter gedaan. Dit telt niet mee voor raak.' : rx.reason,
        kind: rx.kind,
        ...(check ? { check } : {}),
        ...(easedLog ? { eased: true } : {}),
      });
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.exerciseName.localeCompare(b.exerciseName, 'nl'));
}

function describeActual(exercise: Exercise | undefined, weightKg: number, reps: number): string {
  return describePlannedSet(exercise, { weightKg, repsLow: reps, repsHigh: reps, rir: 0 }).replace(/, tot het uiterste$/, '');
}

/** Raak per source, over everything and since the start date. */
export function checkSummary(rows: ComparisonRow[], from: string): CheckSummary {
  return summariseChecks(rows, from);
}

/** Raak for the settings and the block on Forge, from the stored logs. */
export function quietCheck(logs: SessionLog[], templates: SessionTemplate[], deps: LegsDeps, settings: ResolvedStrengthSettings, eased?: ReadonlySet<string>): CheckSummary {
  const strengthLogs = logs.filter((l) => (effectiveStrengthData(l)?.length ?? 0) > 0);
  const rows = comparisonRows(exerciseHistories(strengthLogs, templates, deps), settings, deps.bodyKg, templates, eased);
  return checkSummary(rows, settings.checkFrom);
}

/**
 * Why there is no estimate when the sets themselves are the reason: no reps in reserve, or no help written down on an
 * assisted machine. Both come in by reading the MacroFactor export again: "Alles verwerken" fills empty fields.
 */
export type MissingData = 'rir' | 'help' | 'rir_and_help';

export function missingData(history: ExerciseHistory): MissingData | undefined {
  const work = history.sessions.flatMap((s) => s.sets.filter(isWorkSet));
  if (work.length === 0) return undefined;
  const noRir = work.every((s) => s.rir === undefined);
  const noHelp = history.exercise?.resistance === 'assisted_bodyweight' && work.every((s) => s.weightKg === undefined);
  if (noRir && noHelp) return 'rir_and_help';
  if (noHelp) return 'help';
  if (noRir) return 'rir';
  return undefined;
}

/**
 * A cheap fingerprint of the stored data that "raak" is made from. It does not change when the app only reloads the
 * same data into new arrays, so a screen can keep the result of `quietCheck` while a setting is switched.
 */
export function checkDataKey(logs: SessionLog[], templates: SessionTemplate[], program: Program | null | undefined, bodyKg: number | undefined): string {
  const parts: string[] = [];
  for (const l of logs) {
    // Every log counts a little (tired legs come from hikes and runs), a strength log with its sets.
    const data = effectiveStrengthData(l);
    const sets = data ? data.reduce((n, e) => n + e.sets.length, 0) : 0;
    // The correction "Dit was eigenlijk" changes which exercise a set is, so it belongs in the key.
    const fixed = correctionKey(l);
    parts.push(`${l.id}|${l.completedDate}|${l.type}|${l.source}|${l.templateId}|${l.durationMinutes}|${l.rpe ?? ''}|${l.manualMeasured?.strength ? 'm' : ''}|${sets}${fixed ? `|${fixed}` : ''}`);
  }
  const tpl = templates.filter((t) => t.type === 'strength').map((t) => JSON.stringify([t.id, t.exercises]));
  return JSON.stringify([parts, tpl, program ? [program.startDate, program.phases] : null, bodyKg]);
}
