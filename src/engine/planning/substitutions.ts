import { passedMinutes } from './passedLengths';
import type { SessionTemplate, ExercisePrescription, SessionVariant } from '../../models/training';
import { scaledMinutes, trainingKindOf } from './trainingKind';
import type { KindAmountMap } from '../../data/trainingKinds';
import type { Program } from '../../models/program';
import { ambitionFactor, type Ambition } from '../goals/ambitionLevels';
import { addDays, daysBetween, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { PHASE_WAVE_START, START_STAND_INS } from './programLayout';
import { hikeMinutesOn, progressionTarget, readRunBuild, stepUp, type ProgressionTarget, shortRaceLongCap } from './programProgression';
import { SHORT_HIKE_MINUTES } from '../../data/trekLadder';
import { START_PLANNED_MINUTES } from '../../data/beginnerLadder';
import { raceReturnOn, taperLongCap, type RaceReturn } from '../running/raceBuildUp';
import { longRunCapAfterRace } from '../running/runGrowth';
import { applyStartLadder, lastRung, startLadderMinutes, startLadderWalkJog, walkJogMinutes } from './beginnerPlan';
import type { WalkJog } from '../../data/beginnerLadder';
import type { StartBuild } from './beginnerStart';
import { calmLongRunAfter, calmStrengthCap, currentCalmStart, currentRaceLadder, nearRaceLadder, raceLadderMinutes, raceLadderWalkJog, setCalmStart, type RaceLadder } from '../today/calmStart';
import { easedLongMinutes } from '../running/easedLong';
import { answeredLongest, answeredRun } from '../running/ownRunStart';
import { ladderLongRunCap, ladderWalkAfterTrek } from '../running/ladderLongRun';
import { racePrepLongCap } from '../running/racePrep';
import { runMeasure, type RunLog, type RunMeasure } from '../running/backToRunning';
import { idHasRole, isTestOrRace } from './templateRoles';
import { templateSport } from '../history/sports';
import { currentRaceLeadIn, setRaceLeadIn, type RaceLeadIn } from '../running/raceLeadIn';
import { cappedMinutes, currentSessionCap, setSessionCap } from './sessionCap';
import { setsOf, type CapBudget } from '../forge/session/forgeTimeCap';
import { trimByBudget } from '../forge/muscles/muscleBudget';

// The short version drops the optional exercises. Without those the tail goes until about 75% of the sets is left,
// and every core exercise stays. The minimum keeps the core, or else the first exercise, so it is never empty.
export const SHORT_SETS_SHARE = 0.75;

function shortExercises(exercises: ExercisePrescription[]): ExercisePrescription[] {
  const withoutExtra = exercises.filter((e) => e.priority !== 'optional');
  if (withoutExtra.length < exercises.length) return withoutExtra;
  if (exercises.length < 2) return exercises;
  // Without a core the first exercise stays, the same one the minimum keeps.
  const hasCore = exercises.some((e) => e.priority === 'core');
  const droppable = (e: ExercisePrescription, i: number) => (hasCore ? e.priority !== 'core' : i > 0);
  let sets = setsOf(exercises);
  const target = Math.round(sets * SHORT_SETS_SHARE);
  const kept = [...exercises];
  const drop = (i: number) => {
    sets -= setsOf([kept[i]]);
    kept.splice(i, 1);
  };
  for (let i = kept.length - 1; i >= 0; i--) {
    if (droppable(kept[i], i) && sets - setsOf([kept[i]]) >= target) drop(i);
  }
  // A short version is always shorter than the full one, also with few sets.
  if (kept.length === exercises.length) {
    const last = kept.map((e, i) => (droppable(e, i) ? i : -1)).filter((i) => i >= 0).at(-1);
    if (last !== undefined) drop(last);
  }
  return kept;
}

/**
 * The older rules for short and minimum, only to read what was logged then. `shortTraining.ts` checks an old log
 * against what was planned at the time, so its result must not shift.
 */
export function legacyExercisesForVariant(template: SessionTemplate, variant: SessionVariant): ExercisePrescription[] {
  if (!template.exercises) return [];
  if (variant === 'full' || variant === 'custom') return template.exercises;
  if (variant === 'short') return template.exercises.filter((e) => e.priority !== 'optional');
  return template.exercises.filter((e) => e.priority === 'core');
}

export function exercisesForVariant(template: SessionTemplate, variant: SessionVariant, budget?: CapBudget): ExercisePrescription[] {
  if (!template.exercises) return [];
  if (variant === 'full' || variant === 'custom') return template.exercises;
  if (variant === 'short' && budget) {
    const maxSets = setsOf(shortExercises(template.exercises));
    return trimByBudget({ slots: template.exercises, maxSets, targets: budget.targets, weekSoFar: budget.weekSoFar, whenStuck: budget.whenStuck, ...(budget.order ? { order: budget.order } : {}), ...(budget.keep ? { keep: budget.keep } : {}) }).slots;
  }
  if (variant === 'short') return shortExercises(template.exercises);
  const core = template.exercises.filter((e) => e.priority === 'core');
  return core.length > 0 ? core : template.exercises.slice(0, 1);
}

// In minutes, for trainings without a weekly progression: your own estimate or what was learned from the logs. Set
// on every refresh; without it the value of the template counts.
let learnedDurations: Record<string, number> = {};
export function setLearnedDurations(durations: Record<string, number>): void {
  learnedDurations = durations;
}

/** Reads the lengths of the plan itself, without what the logs taught. */
export function withoutLearnedDurations<T>(fn: () => T): T {
  const saved = learnedDurations;
  learnedDurations = {};
  try {
    return fn();
  } finally {
    learnedDurations = saved;
  }
}

function fullDuration(template: SessionTemplate): number {
  return learnedDurations[template.id] ?? template.durationVariants.full;
}

export function durationForVariant(template: SessionTemplate, variant: SessionVariant): number {
  const full = fullDuration(template);
  if (variant === 'short') return Math.min(full, template.durationVariants.short ?? full);
  if (variant === 'minimum') return Math.min(full, template.durationVariants.minimum ?? template.durationVariants.short ?? full);
  return full;
}

// Temporary volume by date, such as building back after an illness. Set on every refresh; empty means the plain
// length.
export interface DurationAdjustment {
  from: string;
  until: string;
  factor: number;
}
let durationAdjustments: DurationAdjustment[] = [];
export function setDurationAdjustments(adjustments: DurationAdjustment[]): void {
  durationAdjustments = adjustments;
}

/**
 * The longest logged minutes per template in 30 days, set on every refresh. A session in the next two weeks never
 * asks more than 110% of it, because more than that raised the injury rate (Frandsen et al. 2025). Later weeks keep
 * their number, since newer logs will exist by then.
 */
export interface RecentSessionMaxima {
  asOf: string;
  minutesByTemplate: Record<string, number>;
  // The long run in the days after a race is at most half that race. The race itself never counts as the longest
  // run.
  afterRace?: { date: string; durationMinutes: number }[];
  // The longest walking and jogging of the beginner's start, under the run whose place it had. The first run after
  // the start grows from what was really done, not from nothing.
  fromStart?: Record<string, number>;
  // Your running as a whole: no run goes further than one step above it.
  run?: RunMeasure;
  // What this was read from, for the days before a return.
  from?: { logs: readonly RunLog[]; raceDates?: ReadonlySet<string> };
}
let recentMaxima: RecentSessionMaxima = { asOf: '', minutesByTemplate: {} };
export function setRecentSessionMaxima(maxima: RecentSessionMaxima): void {
  recentMaxima = maxima;
}
// The races the long run still comes back from (raceBuildUp.ts). Empty without the consent.
let returning: readonly RaceReturn[] = [];
export function setRaceReturns(returns: readonly RaceReturn[]): void {
  returning = returns;
}
/** Reads the lengths with the logs of another day. */
export function withRecentMaxima<T>(maxima: RecentSessionMaxima, fn: () => T): T {
  const saved = recentMaxima;
  recentMaxima = maxima;
  try {
    return fn();
  } finally {
    recentMaxima = saved;
  }
}
const SESSION_SPIKE_LIMIT = 1.1;
const LONG_RUN_ID = 'tpl_long_run';
const EASY_RUN_ID = 'tpl_easy_run';
const SPIKE_CAP_DAYS = 13;

/**
 * `raceDates` are the dates of running goals. A run on such a date is the race too, also when a watch logged it
 * under another template.
 */
export function recentSessionMaxima(
  logs: readonly RunLog[],
  asOf: string,
  raceDates?: ReadonlySet<string>,
): RecentSessionMaxima {
  const from = addDays(asOf, -30);
  const minutesByTemplate: Record<string, number> = {};
  const afterRace: { date: string; durationMinutes: number }[] = [];
  const fromStart: Record<string, number> = {};
  for (const l of logs) {
    if (l.completedDate < from || l.completedDate > asOf || !(l.durationMinutes > 0)) continue;
    // A race was run at race pace, so it is not the longest run to measure the next one against.
    const onRaceDay = !!raceDates?.has(l.completedDate) && l.type !== 'strength' && (l.sport === undefined || l.sport === 'running');
    if (idHasRole(l.templateId, 'race') || onRaceDay) {
      afterRace.push({ date: l.completedDate, durationMinutes: l.durationMinutes });
      continue;
    }
    minutesByTemplate[l.templateId] = Math.max(minutesByTemplate[l.templateId] ?? 0, l.durationMinutes);
    const standInFor = START_STAND_INS[l.templateId];
    if (standInFor) fromStart[standInFor] = Math.max(fromStart[standInFor] ?? 0, l.durationMinutes);
  }
  const run = runMeasure(logs, asOf, raceDates);
  return { asOf, minutesByTemplate, from: { logs, raceDates }, ...(run ? { run } : {}), ...(afterRace.length > 0 ? { afterRace } : {}), ...(Object.keys(fromStart).length > 0 ? { fromStart } : {}) };
}

const beforeReturns = new WeakMap<RecentSessionMaxima, Map<string, RecentSessionMaxima>>();

// The short weeks of a return are a share of what you did before the pause. Measured against the short runs of the
// return itself every week would be a share of a share.
function maximaBefore(day: string): RecentSessionMaxima {
  const { from } = recentMaxima;
  if (!from) return recentMaxima;
  let known = beforeReturns.get(recentMaxima);
  if (!known) beforeReturns.set(recentMaxima, known = new Map());
  let found = known.get(day);
  if (!found) {
    const logs = from.logs.filter((l) => l.completedDate < day);
    // The last real training: a recovery walk during the break is no end of it.
    const last = logs.reduce((d, l) => (l.type !== 'recovery' && l.completedDate > d ? l.completedDate : d), '');
    found = last ? recentSessionMaxima(logs, last, from.raceDates) : recentMaxima;
    known.set(day, found);
  }
  return found;
}

// The first day of the return an adjusted day belongs to: its weeks follow each other without a gap.
function returnStart(adjustment: DurationAdjustment): string {
  let { from } = adjustment;
  for (let before = adjustment as DurationAdjustment | undefined; before;) {
    const day = addDays(from, -1);
    // A shorter week after a longer one is a new return.
    const { factor }: DurationAdjustment = before;
    before = durationAdjustments.find((a) => a.until === day && a.from < from && a.factor <= factor);
    if (before) from = before.from;
  }
  return from;
}

// The most minutes a run may ask by your running as a whole.
const runCeiling = (run: RunMeasure | undefined, answered: number, limit: number): number =>
  (run && 'longest' in run ? afterStartStep(Math.max(run.longest, answered), limit) : run ? (answered > 0 ? afterStartStep(answered, limit) : run.start) : Infinity);

// The build of the beginner's start. After the start it also says what the last week planned, for a run without
// logs. Set on every refresh; a proposal passes its own.
let startBuild: StartBuild = 'gewoon';
export function setStartBuild(build: StartBuild): void {
  startBuild = build;
}

// One step of the cap after the start: 110% rounded to 5 minutes, and at least 5 more, because 110% of 20 rounds
// back to 20.
export const afterStartStep = (minutes: number, limit = SESSION_SPIKE_LIMIT) => stepUp(minutes, limit);

// Without a log that counts, the plan itself is the measure: what the last week of the start planned, plus one step
// per week. Otherwise the first week after a start that was never logged asks the full plan at once.
function plannedAfterStart(template: SessionTemplate, scheduledDate: string, program: Program | null | undefined, limit: number): number | undefined {
  if (!program || !Object.values(START_STAND_INS).includes(template.id)) return undefined;
  let weeksBefore = 0;
  for (const phase of program.phases) {
    if (phase.id !== PHASE_WAVE_START) { weeksBefore += phase.weekCount; continue; }
    const end = addDays(mondayOfWeek(program.startDate), (weeksBefore + phase.weekCount) * 7);
    if (scheduledDate < end) return undefined;
    // The last rung with the ladder, walking and jogging as planned for the older light build, and otherwise the
    // run itself on the same weekday of the last week.
    const last = startBuild === 'ladder'
      ? walkJogMinutes(template.id, lastRung())
      : startBuild === 'licht' ? START_PLANNED_MINUTES[template.id] : progressionTarget(template, program, addDays(end, isoWeekday(scheduledDate) - 8))?.minutes;
    if (!last) return undefined;
    let cap = last;
    for (let week = Math.floor(daysBetween(end, mondayOfWeek(scheduledDate)) / 7); week >= 0; week--) cap = afterStartStep(cap, limit);
    return cap;
  }
  return undefined;
}

// "Minder" or "Meer" per kind of training, set on every refresh.
let kindAmounts: KindAmountMap = {};
export function setKindAmounts(map: KindAmountMap | undefined): void {
  kindAmounts = map ?? {};
}

// Set on every refresh.
let currentAmbition: Ambition = 'standaard';
export function setAmbition(ambition: Ambition): void {
  currentAmbition = ambition;
}

// The registers as a change that is not stored yet would set them, for the preview of a proposal.
// `withDurationScope` puts them back before anything else can run, so no other reader sees a value you did not
// accept.
export interface DurationScope {
  ambition?: Ambition;
  durationAdjustments?: DurationAdjustment[];
  learnedDurations?: Record<string, number>;
  kindAmounts?: KindAmountMap;
  startBuild?: StartBuild;
  // Read by the planning run of a preview, like the ones below.
  hardSameDay?: boolean;
  longRunThenLegs?: boolean;
  weekendBlock?: boolean;
  // In hours. The race block reads it.
  testRest?: 48 | 72;
  // Never below 1. With it the preview matches what the planning does after "Akkoord".
  legFactor?: number;
  // The Monday it starts, or null without a calm start.
  calmStart?: string | null;
  // The ladder toward a race; read together with `calmStart`.
  raceLadder?: RaceLadder | null;
  // Null without a lead-in.
  raceLeadIn?: RaceLeadIn | null;
  // In minutes, 0 without a limit.
  sessionCap?: number;
  raceReturns?: readonly RaceReturn[];
}

export function withDurationScope<T>(scope: DurationScope | undefined, fn: () => T): T {
  if (!scope) return fn();
  const saved = { ambition: currentAmbition, adjustments: durationAdjustments, learned: learnedDurations, kinds: kindAmounts, build: startBuild, calm: currentCalmStart(), ladder: currentRaceLadder(), lead: currentRaceLeadIn(), cap: currentSessionCap(), returning };
  if (scope.calmStart !== undefined) setCalmStart(scope.calmStart, scope.raceLadder);
  if (scope.raceLeadIn !== undefined) setRaceLeadIn(scope.raceLeadIn);
  if (scope.sessionCap !== undefined) setSessionCap(scope.sessionCap);
  if (scope.raceReturns !== undefined) returning = scope.raceReturns;
  if (scope.startBuild !== undefined) startBuild = scope.startBuild;
  if (scope.ambition !== undefined) currentAmbition = scope.ambition;
  if (scope.durationAdjustments !== undefined) durationAdjustments = scope.durationAdjustments;
  if (scope.learnedDurations !== undefined) learnedDurations = scope.learnedDurations;
  if (scope.kindAmounts !== undefined) kindAmounts = scope.kindAmounts;
  try {
    const out = fn();
    // An async callback would read the registers after they are put back.
    if (out && typeof (out as { then?: unknown }).then === 'function') throw new Error('withDurationScope: alleen een synchrone functie');
    return out;
  } finally {
    currentAmbition = saved.ambition;
    durationAdjustments = saved.adjustments;
    learnedDurations = saved.learned;
    kindAmounts = saved.kinds;
    startBuild = saved.build;
    setCalmStart(saved.calm, saved.ladder);
    setRaceLeadIn(saved.lead);
    setSessionCap(saved.cap);
    returning = saved.returning;
  }
}

// Sessions with a fixed length, by template and date, so every screen shows the same minutes. Set on every refresh.
let fixedMinutes = new Map<string, number>();
export function setFixedSessionMinutes(sessions: readonly { templateId: string; scheduledDate: string; plannedMinutes?: number; status?: string }[]): void {
  fixedMinutes = new Map(sessions.filter((s) => s.plannedMinutes && s.status !== 'skipped').map((s) => [`${s.templateId}|${s.scheduledDate}`, s.plannedMinutes!]));
}

// How much longer a training gets by an exercise that comes back in it (engine/history/sessionMerge.ts#leftOutMinutes).
// It comes on top of the length the plan gives, never of a length that was fixed. Per template and day, like the fixed
// lengths above. Set on every refresh.
let extraMinutes = new Map<string, number>();
export function setExtraSessionMinutes(rows: readonly { templateId: string; scheduledDate: string; minutes: number }[]): void {
  extraMinutes = new Map(rows.map((r) => [`${r.templateId}|${r.scheduledDate}`, r.minutes]));
}

// The lengths found while one length is worked out. An earlier week asks for the weeks before it again, and with many
// races that would double at every step.
let taperLengths: Map<string, number | undefined> | undefined;

// The most minutes of the long run in the taper of a race and in the week after one that is still ahead. Its measure is
// the long run of the weeks before: what was logged, and what the plan gives in the weeks to come.
function aroundRaces(template: SessionTemplate, date: string, program: Program | null | undefined): number | undefined {
  const races = program ? readRunBuild(program.runBuild)?.races : undefined;
  if (!program || !races?.length) return undefined;
  const loggedLongest = recentMaxima.minutesByTemplate[template.id];
  const outer = taperLengths;
  const lengths = outer ?? new Map<string, number | undefined>();
  taperLengths = lengths;
  let taper: number | undefined;
  try {
    taper = taperLongCap(date, races, (before) => {
      if (before < recentMaxima.asOf) return loggedLongest;
      if (!lengths.has(before)) lengths.set(before, progressionTarget(template, program, before) ? resolveEffectiveFullDuration(template, before, program) : undefined);
      return lengths.get(before);
    });
  } finally {
    taperLengths = outer;
  }
  const after = races.flatMap((r) => longRunCapAfterRace({ completedDate: r.date, durationMinutes: r.minutes }, date) ?? []);
  return taper === undefined && after.length === 0 ? undefined : Math.min(taper ?? Infinity, ...after);
}

/** Reads the lengths of another plan than the stored one: a row that lost its fixed length has none there. */
export function withFixedMinutesOf<T>(sessions: Parameters<typeof setFixedSessionMinutes>[0], fn: () => T): T {
  const saved = fixedMinutes;
  setFixedSessionMinutes(sessions);
  try {
    return fn();
  } finally {
    fixedMinutes = saved;
  }
}

const steadyCache = new Map<string, Map<number, number | undefined>>();
const STEADY_CACHE_SIZE = 8;

// The upper limit of the long run after the ladder, from what the plan itself asks in the weeks before. Without the
// logs, because those have their own limit.
function steadyLongRun(template: SessionTemplate, program: Program | null | undefined, date: string, limit: number): number | undefined {
  const ladder = currentRaceLadder();
  if (template.id !== LONG_RUN_ID || !program || !ladder?.steady || date < ladder.start) return undefined;
  const key = JSON.stringify([ladder.start, ladder.races, isoWeekday(date), limit, currentAmbition, kindAmounts, program]);
  let weeks = steadyCache.get(key);
  if (!weeks) {
    weeks = new Map();
    if (steadyCache.size >= STEADY_CACHE_SIZE) steadyCache.clear();
    steadyCache.set(key, weeks);
  }
  const week = Math.floor(daysBetween(ladder.start, date) / 7);
  if (!weeks.has(week)) weeks.set(week, ladderLongRunCap(ladder, date, (day) => plannedAroundTreks(template, program, day), (m) => afterStartStep(m, limit)));
  return weeks.get(week);
}

// The days before a trek and those of the trek itself have less than the build-up asks, or nothing.
function plannedAroundTreks(template: SessionTemplate, program: Program, date: string): number | undefined {
  const planned = plannedByBuild(template, program, date);
  if (!planned || !program.trekDays) return planned;
  const hike = hikeMinutesOn(program, date);
  return Math.min(planned, hike ?? planned, easedLongMinutes(date, [], program.trekDays, hike === undefined ? template.durationVariants.short ?? planned : SHORT_HIKE_MINUTES.value));
}

function walkAfterTrek(template: SessionTemplate, program: Program | null | undefined, date: string, minutes: number, step: (minutes: number) => number): number {
  const ladder = currentRaceLadder();
  const treks = program?.trekDays ?? [];
  if (START_STAND_INS[template.id] !== LONG_RUN_ID || !program || !ladder?.steady || !treks.some((d) => d < date)) return minutes;
  return Math.min(minutes, ladderWalkAfterTrek(ladder, date, (day) => {
    const set = raceLadderMinutes(template.id, day, step);
    const walk = set && 'set' in set ? set.set : minutes;
    return Math.min(walk, hikeMinutesOn(program, day) ?? walk, easedLongMinutes(day, ladder.races, treks, template.durationVariants.short ?? walk));
  }, step));
}

// The build-up of the plan with your ambition and "Minder" or "Meer", before anything that lowers it.
function plannedByBuild(template: SessionTemplate, program: Program, date: string): number | undefined {
  const target = progressionTarget(template, program, date);
  return target && withKindAmount(template, withAmbition(target.minutes, target));
}

const withAmbition = (minutes: number, target: ProgressionTarget): number => (currentAmbition === 'standaard'
  ? minutes
  : Math.max(15, Math.round((minutes * ambitionFactor(currentAmbition, /rust/i.test(target.step.note ?? ''))) / 5) * 5));

function withKindAmount(template: SessionTemplate, minutes: number, longest?: number): number {
  const kind = trainingKindOf(template);
  const amount = kind ? kindAmounts[kind] : undefined;
  return amount ? scaledMinutes(minutes, amount, longest) : minutes;
}

export function resolveEffectiveFullDuration(
  template: SessionTemplate,
  scheduledDate: string,
  program: Program | null | undefined,
  // The fixed length of the row itself. The register leaves out skipped rows, so pass it to keep the length of a
  // skipped row.
  ownMinutes?: number,
): number {
  const fixed = ownMinutes || fixedMinutes.get(`${template.id}|${scheduledDate}`);
  // A training behind you keeps the length it had, whatever the program became.
  const passed = fixed ? undefined : passedMinutes(template.id, scheduledDate);
  if (passed !== undefined) return passed;
  const target = progressionTarget(template, program, scheduledDate);
  let base = fixed ?? target?.minutes ?? fullDuration(template);
  // Only for a session that follows the build-up. The cap of 110% below still applies.
  if (!fixed && target) base = withAmbition(base, target);
  const adjustment = durationAdjustments.filter((a) => scheduledDate >= a.from && scheduledDate <= a.until).sort((a, b) => a.factor - b.factor)[0];
  const measured = adjustment ? maximaBefore(returnStart(adjustment)) : recentMaxima;
  const own = measured.minutesByTemplate[template.id];
  const start = measured.fromStart?.[template.id];
  const logged = Math.max(own ?? 0, start ?? 0) || undefined;
  // What you said at the start you ran before it stands beside the logs, which begin at the start.
  const longest = logged && Math.max(logged, answeredLongest(program, template.id, recentMaxima.asOf));
  // While the start lies in the last 30 days the floor of the first week does not count, not even when your own
  // first run was longer. Otherwise the week after it jumps to that floor.
  const afterStart = start !== undefined;
  // A log only measures the next two weeks.
  const inWindow = scheduledDate >= recentMaxima.asOf && scheduledDate <= addDays(recentMaxima.asOf, SPIKE_CAP_DAYS);
  // A session without a build-up is held to 110% of its longest here; one with a build-up by the cap below.
  if (!fixed) base = withKindAmount(template, base, !target && logged ? Math.round((logged * SESSION_SPIKE_LIMIT) / 5) * 5 : undefined);
  // The ladder goes before the amount per kind, so the proposal and Week show the same number.
  if (!fixed) base = applyStartLadder(base, startLadderMinutes(template, scheduledDate, program, startBuild));
  // In a calm start strength takes at most the minutes of the beginner's ladder.
  const calmStrength = fixed ? undefined : calmStrengthCap(template.type, scheduledDate);
  if (calmStrength !== undefined) base = Math.min(base, calmStrength);
  // Only the setting "Sneller dan het onderzoek" lifts the 110% of the long run.
  const limit = template.id === LONG_RUN_ID ? readRunBuild(program?.runBuild)?.spikeLimit ?? SESSION_SPIKE_LIMIT : SESSION_SPIKE_LIMIT;
  // The measure of the plan itself after a beginner's or calm start, one step per week. Otherwise the long run
  // jumps from the last step straight to the plan.
  const startPlanned = !fixed && target ? plannedAfterStart(template, scheduledDate, program, limit) : undefined;
  const calmPlanned = !fixed && target ? calmLongRunAfter(template.id, scheduledDate, (m) => afterStartStep(m, limit)) : undefined;
  const planned = startPlanned !== undefined && calmPlanned !== undefined ? Math.min(startPlanned, calmPlanned) : startPlanned ?? calmPlanned;
  const back = !fixed && target && template.id === LONG_RUN_ID ? raceReturnOn(scheduledDate, returning, recentMaxima.asOf) : undefined;
  if (!fixed && target && longest && inWindow) {
    // Never below the first step of the build, because one short session must not pull the whole plan down. After a
    // start never above the measure of the plan either, or an unlogged start jumps to that floor.
    const easeIn = (target.phaseSteps.find((s) => s.weekInPhase === 1) ?? target.step).targetMinutes;
    const floor = afterStart ? 0 : Math.min(easeIn, planned ?? easeIn);
    // On such a small base minutes say more than a percentage. From 25 minutes on this is the same step as 110%.
    const cap = Math.max(floor, back?.lifts ? back.minutes : 0, afterStart ? afterStartStep(longest, limit) : Math.round((longest * limit) / 5) * 5);
    base = Math.min(base, cap);
  } else if (planned !== undefined) {
    base = Math.min(base, planned);
  }
  if (back?.holds) base = Math.min(base, back.minutes);
  // In the first week after a race.
  if (!fixed && target && template.id === LONG_RUN_ID) {
    for (const race of recentMaxima.afterRace ?? []) {
      const cap = longRunCapAfterRace({ completedDate: race.date, durationMinutes: race.durationMinutes }, scheduledDate);
      if (cap !== undefined) base = Math.min(base, cap);
    }
  }
  if (!fixed && target && template.id === LONG_RUN_ID) base = Math.min(base, aroundRaces(template, scheduledDate, program) ?? base);
  // The ladder toward a race holds whatever the logs say, because a log with walking breaks is no measure for a
  // run without them.
  const raceLadder = fixed ? undefined : raceLadderMinutes(template.id, scheduledDate, (m) => afterStartStep(m, limit));
  if (!fixed) base = Math.min(base, steadyLongRun(template, program, scheduledDate, limit) ?? base);
  if (!fixed) base = Math.min(base, racePrepLongCap(template.id, scheduledDate) ?? base, shortRaceLongCap(template.id, scheduledDate, program) ?? base);
  // The ladder counts per 5 minutes, so the runs right after it do too. The long run goes down, because it has an upper limit.
  if (!fixed && target && nearRaceLadder(scheduledDate)) {
    if (template.id === EASY_RUN_ID) base = Math.round(base / 5) * 5;
    else if (template.id === LONG_RUN_ID && !target.limit) base = Math.floor(base / 5) * 5;
  }
  // The floor above holds against one short training, never against all your running together.
  const measuredRun = !fixed && inWindow && !(raceLadder && 'set' in raceLadder) && templateSport(template) === 'running' && !isTestOrRace(template);
  const answered = measuredRun ? answeredRun(program, recentMaxima.asOf) : 0;
  const ceiling = (run: RunMeasure | undefined) => (measuredRun ? Math.max(runCeiling(run, answered, limit), back?.lifts ? back.minutes : 0) : Infinity);
  if (adjustment) base = Math.min(base, ceiling(measured.run));
  if (raceLadder) base = 'set' in raceLadder ? walkAfterTrek(template, program, scheduledDate, raceLadder.set, (m) => afterStartStep(m, limit)) : Math.min(base, raceLadder.cap);
  // The hike of a beginner has its upper limit in the build-up itself, also with "Meer" or a high ambition.
  if (!fixed && target?.limit) base = Math.min(base, target.minutes);
  // Rounded to 5 minutes and never below 15.
  const eased = adjustment ? Math.max(15, Math.round((base * adjustment.factor) / 5) * 5) : base;
  const adjusted = Math.min(eased, ceiling(recentMaxima.run));
  // A fixed length of your own is your choice, so the limit does not touch it.
  return fixed ? adjusted : cappedMinutes(adjusted, template) + (extraMinutes.get(`${template.id}|${scheduledDate}`) ?? 0);
}

/**
 * The length of a row that does not exist yet, so a proposal shows the same number as Week after "Akkoord".
 * Undefined outside the ladder of the start: saying nothing is better than a wrong number.
 */
export function ladderMinutesOf(template: SessionTemplate, scheduledDate: string, program: Program | null | undefined): number | undefined {
  if (!startLadderMinutes(template, scheduledDate, program, startBuild) && !raceLadderMinutes(template.id, scheduledDate, (m) => m) && !progressionTarget(template, program, scheduledDate)?.limit) return undefined;
  return resolveEffectiveFullDuration(template, scheduledDate, program);
}

/** How many minutes to jog and to walk in turn on this day. Undefined outside a ladder. */
export function walkJogOn(template: SessionTemplate, scheduledDate: string, program: Program | null | undefined): WalkJog | undefined {
  return raceLadderWalkJog(template.id, scheduledDate) ?? startLadderWalkJog(template, scheduledDate, program, startBuild);
}

/**
 * The planned minutes as Week shows them. Any text that names the minutes of a planned training must read them here
 * and never from the bare step of the plan. For a row that does not exist yet, pass only the date.
 */
export function plannedMinutesOf(
  session: { scheduledDate: string; plannedMinutes?: number },
  template: SessionTemplate,
  program: Program | null | undefined,
): number {
  return session.plannedMinutes ?? resolveEffectiveFullDuration(template, session.scheduledDate, program);
}

/** 'full' follows the weekly progression; short and minimum are always the fixed lengths of the template. */
export function resolveVariantDuration(
  template: SessionTemplate,
  variant: SessionVariant,
  scheduledDate: string,
  program: Program | null | undefined,
): number {
  if (variant === 'full') return resolveEffectiveFullDuration(template, scheduledDate, program);
  return durationForVariant(template, variant);
}

/**
 * Drops the range in minutes from a note, because the real minutes grow and would contradict it: "Rustweek (35-45
 * min, D+ ook lager)" becomes "Rustweek, D+ ook lager".
 */
export function withoutMinuteRange(note: string): string {
  return note.replace(/\s*\(\d+\s*-\s*\d+ min(?:, ([^)]*))?\)/g, (_m, rest: string | undefined) => (rest ? `, ${rest}` : '')).trim();
}

export function weeklyProgressionNote(
  template: SessionTemplate,
  scheduledDate: string,
  program: Program | null | undefined,
): string | undefined {
  const note = progressionTarget(template, program, scheduledDate)?.step.note;
  return note ? withoutMinuteRange(note) || undefined : note;
}

// Off, so only the full session is offered. The data and the trimming stay in place, and turning this on brings the
// buttons for short and minimum back.
const SESSION_VARIANTS_ENABLED = false;

export function availableVariants(template: SessionTemplate): SessionVariant[] {
  const variants: SessionVariant[] = ['full'];
  if (!SESSION_VARIANTS_ENABLED || template.type !== 'strength') return variants;
  if (template.durationVariants.short) variants.push('short');
  if (template.durationVariants.minimum) variants.push('minimum');
  return variants;
}
