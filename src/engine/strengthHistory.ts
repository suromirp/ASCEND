// ASCEND: the strength model read from the logs, for the page Kracht. Pure.
//
// This is the quiet part: ASCEND counts along with the strength trainings that
// come in through the MacroFactor export, per exercise, and says what it would
// have advised before each of them ("vergelijking"). Nothing here changes a
// plan or a log.

import { exerciseById } from '../data/exercises';
import type { Exercise } from '../models/exercise';
import type { Program } from '../models/program';
import type { ExercisePrescription, SessionLog, SessionTemplate } from '../models/training';
import { addDays, daysBetween, formatDateNL } from '../utils/dates';
import { cleanExerciseName, matchExercise, normalizeExerciseName } from './exerciseMatch';
import { FATIGUE_THRESHOLDS, clampFactor, fatigueEvents, legFatigueOn, type FatigueEvent, type LegFatigueInputs } from './legFatigue';
import { logSport } from './sports';
import { soreFromNotes, type SoreSource } from './legSoreness';
import { checkDone, checkProposal, checkRow, isNear, logOrigin, summariseChecks, targetIndexOf, targetOfSlot, type CheckOrigin, type CheckSummary, type RepTarget, type RowCheck } from './prescriptionCheck';
import {
  analyseSessions,
  dumbbellTotalFor,
  onTotalBasis,
  deriveRange,
  describePlannedSet,
  lastDateBefore,
  lastWeightMismatch,
  estimateSet,
  prescribe,
  referenceWeight,
  setLoad,
  topSetOf,
  type Prescription,
  type RepRange,
  type SessionInput,
  type SessionPoint,
} from './strengthModel';
import type { ResolvedStrengthSettings } from './strengthSettings';
import { loadFromExternal } from './strengthWeights';
import { SPOTTER_MIN_RIR, spotterAppliesOnLog } from './spotter';
import { isWorkSet } from './workSets';
import { correctionKey, effectiveStrengthData } from './exerciseCorrection';
import { gymField } from './gymCorrection';

// --- tired legs --------------------------------------------------------------------------

export interface LegsTired {
  // "een bergtocht gisteren": what the legs are tired from, in words.
  because: string;
}

// The thresholds of "a mountain hike, a long run or a hard run" in the 48
// hours before a leg exercise. Choices of this file (the report names the three
// but not the numbers).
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
    if (climb >= HIKE_CLIMB_M) return 'een bergtocht';
    if (log.durationMinutes >= LONG_HIKE_MINUTES) return 'een lange tocht';
  }
  if (sport === 'running') {
    if (log.durationMinutes >= LONG_RUN_MINUTES) return 'een lange duurloop';
    if ((log.rpe ?? 0) >= HARD_RUN_RPE && log.durationMinutes >= HARD_RUN_MINUTES) return 'een harde loop';
  }
  return undefined;
}

const dayWord = (ago: number) => (ago <= 0 ? 'eerder vandaag' : ago === 1 ? 'gisteren' : 'eergisteren');

export interface LegsDeps {
  logs: SessionLog[];
  templates: SessionTemplate[];
  program?: Program | null;
  bodyKg?: number;
  events?: FatigueEvent[];
  // Spierpijn die je meldde (ochtendcheck of Hoe voelt je lijf?): ook dat maakt je benen moe.
  sore?: SoreSource;
  // Je eigen beenindex (engine/legIndexLearning.ts). Hier altijd minstens 1: dit beslist mee, nooit soepeler dan het model.
  factor?: number;
}

// Are the legs tired on this day, from what happened in the 48 hours before
// (a mountain hike, a long or hard run) or because the leg index says so?
// `before` is the moment of the training itself: on the same day only what came
// earlier counts.
export function legsTiredAt(date: string, before: string | undefined, deps: LegsDeps): LegsTired | undefined {
  for (const log of deps.logs) {
    if (log.type === 'strength') continue;
    const ago = daysBetween(log.completedDate, date);
    if (ago < 0 || ago > 2) continue;
    if (ago === 0 && before && log.completedAt >= before) continue;
    const label = hardLegLabel(log);
    if (label) return { because: `${label} ${dayWord(ago)}` };
  }
  // Spierpijn in de benen die dag (van een training die al gelogd is: een melding van die dag zelf telt niet,
  // want ze heeft geen tijdstip en kan van na de training zijn): de benen zijn moe, het gewicht blijft gelijk en een herhaling minder is normaal.
  if (deps.sore && soreFromNotes(deps.sore.injuries, deps.sore.checkIns, date, !before)) return { because: 'spierpijn' };
  const inputs: LegFatigueInputs = { logs: deps.logs, plannedSessions: [], templates: deps.templates, today: date, bodyKg: deps.bodyKg, program: deps.program, factor: Math.max(1, clampFactor(deps.factor)) };
  const events = deps.events ?? fatigueEvents(inputs);
  const result = legFatigueOn(date, inputs, events);
  if (result.index > FATIGUE_THRESHOLDS.hard.fresh) return { because: 'de zware dagen ervoor' };
  return undefined;
}

// --- per exercise ---------------------------------------------------------------------------

interface HistorySession extends SessionInput {
  logId: string;
  trainingName: string;
  templateId?: string;
  // Where the training came from (engine/prescriptionCheck.ts#logOrigin).
  origin?: CheckOrigin;
  tired?: LegsTired;
}

export interface ExerciseHistory {
  key: string;
  exercise?: Exercise;
  // Dutch name from the list, otherwise the name as it came in.
  name: string;
  sessions: HistorySession[];
}

export function exerciseKey(exerciseId: string, exerciseName: string): { key: string; exercise?: Exercise } {
  const exercise = exerciseById(exerciseId) ?? (matchExercise(exerciseName) ? exerciseById(matchExercise(exerciseName)!) : undefined);
  return { key: exercise?.id ?? `naam:${normalizeExerciseName(exerciseName)}`, exercise };
}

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
      const existing = history.sessions.find((s) => s.logId === log.id);
      if (existing) {
        existing.sets = [...existing.sets, ...entry.sets];
        continue;
      }
      let tired: LegsTired | undefined;
      if (exercise?.loadsLegs) {
        const ck = log.id;
        if (!tiredCache.has(ck)) tiredCache.set(ck, legsTiredAt(log.completedDate, log.completedAt, { ...deps, events }));
        tired = tiredCache.get(ck);
      }
      history.sessions.push({ date: log.completedDate, sets: [...entry.sets], logId: log.id, trainingName: names.get(log.templateId) ?? 'Krachttraining', templateId: log.templateId, ...(logOrigin(log) ? { origin: logOrigin(log) } : {}), ...(logOrigin(log) === 'macrofactor' ? { totalSource: true as const } : {}), legsTired: !!tired, ...(tired ? { tired } : {}), ...gymField(log) });
    }
  }
  return [...map.values()];
}

// --- the view of one exercise ---------------------------------------------------------------------

interface LinePoint {
  label: string;
  value: number;
  // The day of the training (ISO), so the line can be read at a date.
  date?: string;
}

export interface ExerciseView {
  history: ExerciseHistory;
  points: SessionPoint[];
  range: RepRange;
  // What you can handle for the middle of the rep range, per training: the
  // line of the chart. Not the estimated maximum.
  line: LinePoint[];
  // The last point of the line, with the reps and reps in reserve it is for.
  now?: { weightKg: number; reps: number; rir: number };
  next?: Prescription;
  // The last weight is something the gym profile cannot make: no proposal.
  weightMismatch?: boolean;
  // The estimated strength (shown in the explanation only).
  strengthKg?: number;
}

// Is the weight in this whole history the total of two dumbbells? One answer for
// the history, from the setting and every weight logged (the same rule as for a
// proposal, `dumbbellTotalFor`, but over all of it).
function historyDumbbellTotal(history: ExerciseHistory, settings: ResolvedStrengthSettings): boolean {
  return dumbbellTotalFor({ exercise: history.exercise, sessions: history.sessions, date: '9999-12-31', settings });
}

export function exerciseView(history: ExerciseHistory, settings: ResolvedStrengthSettings, bodyKg: number | undefined, today: string, tiredNow?: LegsTired, strengthDates?: string[]): ExerciseView {
  // "Afvinken telt als het doel": de lijn leest de sets zoals het voorstel (engine/assumedSets.ts).
  const ctx = { exercise: history.exercise, bodyKg, maxToFailure: settings.estimateUpTo, dumbbellTotal: historyDumbbellTotal(history, settings), ...(settings.assumedCounts ? { confirm: {} } : {}) };
  const points = analyseSessions(onTotalBasis(history.exercise, settings, history.sessions), ctx);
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
  const input = { exercise: history.exercise, sessions: history.sessions, date, bodyKg, settings, tired: tiredNow, ...(lastStrengthDate ? { lastStrengthDate } : {}) };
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
  return histories
    .map((h) => exerciseView(h, settings, bodyKg, today, tiredNow, strengthDates))
    .sort((a, b) => b.history.sessions.length - a.history.sessions.length || a.history.name.localeCompare(b.history.name, 'nl'));
}

// --- the comparison: what ASCEND would have said, next to what was done ---------------------------------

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
  // Why the advice was what it was, in a word: 'tired' means tired legs explained it.
  kind: Prescription['kind'];
  // "Raak" for this exercise of this training; absent without reps in reserve
  // or without a known origin (engine/prescriptionCheck.ts).
  check?: RowCheck;
  // You chose "Lichter" for this training (engine/legDayEase.ts): a deliberately lighter training is not a
  // miss of the proposal and not a miss of you, so it has no check and does not count in the accuracy.
  eased?: boolean;
}

// The slot of the template of this training for this exercise.
function slotFor(templates: SessionTemplate[] | undefined, templateId: string | undefined, key: string): ExercisePrescription | undefined {
  const template = templates?.find((t) => t.id === templateId);
  return template?.exercises?.find((e) => exerciseKey(e.id, e.exerciseName).key === key);
}

export function comparisonRows(histories: ExerciseHistory[], settings: ResolvedStrengthSettings, bodyKg: number | undefined, templates?: SessionTemplate[], eased?: ReadonlySet<string>): ComparisonRow[] {
  const rows: ComparisonRow[] = [];
  const strengthDates = histories.flatMap((x) => x.sessions.map((s) => s.date));
  for (const h of histories) {
    const dumbbellTotal = historyDumbbellTotal(h, settings);
    const ctx = { exercise: h.exercise, bodyKg, maxToFailure: settings.estimateUpTo, dumbbellTotal };
    for (let i = 1; i < h.sessions.length; i++) {
      const s = h.sessions[i];
      const slot = slotFor(templates, s.templateId, h.key);
      const plan0 = targetOfSlot(slot);
      // Zonder spotter schrijft Forge minstens 1 over voor (engine/spotter.ts). Een voorstel van ASCEND met
      // die bewuste 1 waar de planning 0 vroeg wordt aan zijn eigen doel getoetst en telt niet als misser;
      // wat je zelf deed blijft getoetst aan wat de planning vroeg
      // (docs/beslissingen/2026-10-28-zonder-spotter.md).
      // De sportschool en de datum zijn die van dit log: een oude training telt niet anders dan toen
      // (spotter.ts#SPOTTER_SINCE), en een log uit een sportschool met veiligheidsarmen kreeg geen 1.
      const spotter = spotterAppliesOnLog(h.exercise, settings, s.date, s.gymProfileId);
      const raisedFromPlan = spotter && plan0?.rir !== undefined && plan0.rir < SPOTTER_MIN_RIR;
      const plan = raisedFromPlan && plan0 ? { ...plan0, rir: SPOTTER_MIN_RIR } : plan0;
      const planned = plan && plan.low !== undefined && plan.high !== undefined ? { plan } : {};
      const lastStrengthDate = lastDateBefore(strengthDates, s.date);
      const rx = prescribe({ exercise: h.exercise, sessions: h.sessions.slice(0, i), date: s.date, bodyKg, settings, tired: s.tired, ...planned, ...(lastStrengthDate ? { lastStrengthDate } : {}) });
      const top = topSetOf(s.sets, ctx);
      if (!rx || !top) continue;
      // The same set on both sides: the work set the target belongs to (the first
      // that is not to failure; back-off sets with another target are skipped),
      // against the proposal for that same set. Without it, the heaviest set.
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
      // Alleen een oefening die de benen belast is lichter gedaan; bovenlichaam en romp bleven zoals voorgeschreven.
      const easedLog = !!eased?.has(s.logId) && !!h.exercise?.loadsLegs;
      let check: RowCheck | undefined;
      if (!easedLog && s.origin && measuredSet && done.rir !== undefined) {
        const target: RepTarget = { low: rx.range.low, high: rx.range.high, rir: rx.range.rir };
        // The strength of the day: the best work set (a pyramid or a top set with
        // back-offs: the heaviest effort, not one lucky or tired set between).
        const strengths = s.sets.map((x) => estimateSet(x, ctx)?.strengthKg).filter((v): v is number => v !== undefined);
        const strengthKg = strengths.length > 0 ? Math.max(...strengths) : undefined;
        const doneLoad = setLoad(done, ctx);
        const proposedLoad = loadFromExternal(h.exercise, proposed.weightKg, bodyKg, dumbbellTotal);
        if (strengthKg !== undefined && doneLoad !== undefined) {
          // A hand-made log counts as measured only when it followed the proposal.
          const measured = s.origin === 'forge' && withinOneStep;
          const didTarget: RepTarget = raisedFromPlan && plan0?.rir !== undefined ? { ...target, rir: plan0.rir } : target;
          // Jouw kant altijd aan wat de planning vroeg (didTarget), ASCEND aan zijn eigen doel (target).
          const doneSide = measured ? checkDone(done, didTarget) : checkProposal(strengthKg, doneLoad, didTarget);
          const proposalSide = proposedLoad !== undefined ? checkProposal(strengthKg, proposedLoad, target) : undefined;
          check = checkRow(s.origin, target, doneSide, proposalSide, measured, proposedLoad !== undefined && isNear(proposedLoad, doneLoad));
          // Het doel van jouw kant staat erbij zodra het van dat van ASCEND verschilt.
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

// The quiet measuring: raak per source, everything and since the start date.
export function checkSummary(rows: ComparisonRow[], from: string): CheckSummary {
  return summariseChecks(rows, from);
}

// Raak for the settings and the block on Forge, from the stored logs. Pure.
export function quietCheck(logs: SessionLog[], templates: SessionTemplate[], deps: LegsDeps, settings: ResolvedStrengthSettings, eased?: ReadonlySet<string>): CheckSummary {
  const strengthLogs = logs.filter((l) => (effectiveStrengthData(l)?.length ?? 0) > 0);
  const rows = comparisonRows(exerciseHistories(strengthLogs, templates, deps), settings, deps.bodyKg, templates, eased);
  return checkSummary(rows, settings.checkFrom);
}

export interface Accuracy {
  total: number;
  within: number;
  sentence: string;
}

// The one honest sentence above the comparison.
const MIN_COMPARISONS = 5;

export function accuracy(all: ComparisonRow[]): Accuracy {
  const rows = all.filter((r) => !r.eased);
  const total = rows.length;
  const within = rows.filter((r) => r.withinOneStep).length;
  if (total === 0) return { total, within, sentence: 'Er is nog geen training met een voorstel vooraf. Daarvoor zijn minstens twee trainingen van dezelfde oefening nodig, met herhalingen in reserve.' };
  if (total < MIN_COMPARISONS) {
    return { total, within, sentence: `Nog te weinig om iets over te zeggen: pas ${total} keer was er vooraf een voorstel. Vanaf ${MIN_COMPARISONS} keer staat hier hoe vaak het klopte.` };
  }
  return { total, within, sentence: `${within} van de ${total} keer zat het voorstel hooguit één stap naast het gewicht dat je pakte.` };
}

// Why there is no estimate when the sets themselves are the reason: no reps in
// reserve, or (on an assisted machine) no help written down. Both come in by
// reading the MacroFactor export again: "Alles verwerken" fills empty fields.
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

// A cheap fingerprint of what "raak" is made from in the stored data: the logs
// (which, when, from where, how long, how many sets), the templates and the program. It
// does not change when the app only reloads the same data into new arrays, so a
// screen can keep the result of `quietCheck` while a setting is switched.
export function checkDataKey(logs: SessionLog[], templates: SessionTemplate[], program: Program | null | undefined, bodyKg: number | undefined): string {
  const parts: string[] = [];
  for (const l of logs) {
    // Every log counts a little (tired legs come from hikes and runs), a strength log with its sets.
    const data = effectiveStrengthData(l);
    const sets = data ? data.reduce((n, e) => n + e.sets.length, 0) : 0;
    // Een correctie "Dit was eigenlijk" verandert welke oefening een set is: die hoort in de sleutel.
    const fixed = correctionKey(l);
    parts.push(`${l.id}|${l.completedDate}|${l.type}|${l.source}|${l.templateId}|${l.durationMinutes}|${l.rpe ?? ''}|${l.manualMeasured?.strength ? 'm' : ''}|${sets}${fixed ? `|${fixed}` : ''}`);
  }
  const tpl = templates.filter((t) => t.type === 'strength').map((t) => JSON.stringify([t.id, t.exercises]));
  return JSON.stringify([parts, tpl, program ? [program.startDate, program.phases] : null, bodyKg]);
}
