// "Hoe goed kent Forge je": Forge measures itself against your own trainings. The outcome is only text and never
// changes a plan or a log. Only work sets whose log kept what Forge asked count; an older log is left out, never
// guessed.

import type { Exercise, MovementPattern } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { addDays, daysBetween } from '../../../utils/dates';
import { logOrigin, REPS_ROOM } from '../program/prescriptionCheck';
import { estimateSet, sessionStrength, type LoadContext } from '../program/strengthModel/setEstimate';
import { FATIGUE_PER_SET, learnFatigue, ownFatigue, type LearnedFatigue } from '../program/strengthModel/setFatigue';
import type { SessionInput } from '../program/strengthModel/sessionAnalysis';
import { exerciseKey } from '../program/strengthHistory';
import { tiredByPartner } from './supersetFatigue';
import { isWorkSet } from './workSets';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { gymField } from '../exercises/gymCorrection';
import { leftTargetAnswers, readLeftAsOwn } from './assumedSets';

const CALIBRATION_WEEKS = 4;
export const MIN_SETS = 6;
// The share of hits from which the prediction is good, and the share of changed sets below which adjusting is good.
const PREDICTION_GOAL = 0.7;
const ADJUST_LIMIT = 0.1;
// The trend looks 56 days back and needs 42 days between the first and the last training.
const TREND_DAYS = 56;
const TREND_MIN_SPAN_DAYS = 42;
const TREND_MIN_SESSIONS = 3;
// A change over the window within this share is called "gelijk".
const TREND_FLAT = 0.02;
const MAIN_LIFTS = 4;

const COMPOUND: ReadonlySet<MovementPattern> = new Set<MovementPattern>(['squat', 'hinge', 'push_horizontal', 'push_vertical', 'pull_horizontal', 'pull_vertical']);

type Verdict = 'goed' | 'nog_niet' | 'te_weinig';
export type Trend = 'stijgt' | 'gelijk' | 'daalt';

interface PredictionTally {
  // Sets with an own RIR on the proposed weight, and how many of those were a hit.
  sets: number;
  hit: number;
  // In reps, with a sign: above zero means prescribed too light, below zero too heavy.
  meanDeviation?: number;
}

interface AdjustTally {
  sets: number;
  adjusted: number;
}

export interface ExerciseCalibration {
  key: string;
  name: string;
  // All work sets with a prescription of Forge and an outcome.
  sets: number;
  enough: boolean;
  prediction: PredictionTally;
  adjust: AdjustTally;
  // The learned loss per set, only to read: it changes nothing in the prescription. Present only with
  // `learnedFatigue` in the input and enough sets.
  fatigue?: LearnedFatigue;
}

export interface TrendReading {
  key: string;
  name: string;
  trend: Trend;
  // The change over the window as a share of the mean, with a sign.
  change: number;
  sessions: number;
}

export interface Calibration {
  from: string;
  to: string;
  perExercise: ExerciseCalibration[];
  // Together: only exercises with enough sets.
  prediction: PredictionTally & { verdict: Verdict };
  adjust: AdjustTally & { verdict: Verdict };
  strength: { readings: TrendReading[]; verdict: Verdict };
  allGood: boolean;
  lines: CalibrationLines;
}

interface CalibrationLines {
  prediction: string;
  adjust: string;
  strength: string;
  // About the side Forge errs on, only when it is clearly one-sided.
  bias?: string;
}

export interface CalibrationInput {
  logs: SessionLog[];
  today: string;
  bodyKg?: number;
  maxToFailure?: number;
  weeks?: number;
  minSets?: number;
  // Present when learning per exercise is on. `equalSets` as in the prescription.
  learnedFatigue?: { equalSets: boolean };
  // "Gelaten doel telt als antwoord": a set you changed while leaving the target counts as an own RIR, in the
  // prediction and in the learned loss per set (`leftTargetAnswers`).
  leftCounts?: boolean;
}

const near = (a: number | undefined, b: number | undefined): boolean => a !== undefined && b !== undefined && Math.abs(a - b) < 1e-6;

interface AskedSet {
  set: SetLog;
  // The weight Forge had in the row when you ticked it.
  forgeKg: number | undefined;
}

// Whether the set has a prescription of Forge and an outcome. A hold or a set with a band says nothing here.
function asked(set: SetLog): AskedSet | undefined {
  if (!isWorkSet(set) || set.reps <= 0 || set.seconds !== undefined || set.band !== undefined) return undefined;
  // Without `rirAsked` it is an older log, in which only ticked sets kept what Forge asked. Counting those would give
  // a one-sided sample.
  if (set.rirAsked === undefined || (set.repsAsked === undefined && set.weightKgAsked === undefined)) return undefined;
  return { set, forgeKg: set.forgeKg ?? set.weightKgAsked };
}

// Without a known weight (body weight) this counts as yes.
const followedWeight = (a: AskedSet): boolean => a.forgeKg === undefined || near(a.set.weightKg ?? 0, a.forgeKg);

function wasAdjusted(a: AskedSet): boolean {
  if (!followedWeight(a)) return true;
  // In a ticked set without an own RIR you filled in the reps yourself; with an own RIR they are the outcome.
  return !!a.set.rirAssumed && a.set.repsAsked !== undefined && a.set.reps !== a.set.repsAsked;
}

/**
 * The reps off from the prediction, or undefined when the set is no measurement: the reps you got, converted to the
 * asked RIR, minus the asked reps. With `leftOn` a ticked set with the target as RIR counts too. When you changed it,
 * it is a real outcome; when everything is Forge's own number it confirms the prediction (0 off).
 */
export function predictionDeviation(a: AskedSet, leftOn = false): number | undefined {
  const s = a.set;
  // On a measuring set Forge only had an estimate from elsewhere. The calibration set needs no check: Forge asks no
  // number of reps there, so it has no `repsAsked`.
  if (s.measure) return undefined;
  // More reps than asked with the target left in place is no measurement.
  if (leftOn && s.rirAssumed && !leftTargetAnswers(s) && s.reps !== s.repsAsked) return undefined;
  if ((s.rirAssumed && !leftOn) || s.rir === undefined || s.rirAsked === undefined || s.repsAsked === undefined) return undefined;
  if (!followedWeight(a)) return undefined;
  return s.reps + s.rir - s.rirAsked - s.repsAsked;
}

function tallyPrediction(devs: number[]): PredictionTally {
  const hit = devs.filter((d) => Math.abs(d) <= REPS_ROOM + 1e-9).length;
  return { sets: devs.length, hit, ...(devs.length > 0 ? { meanDeviation: devs.reduce((a, b) => a + b, 0) / devs.length } : {}) };
}

function windowStart(today: string, weeks = CALIBRATION_WEEKS): string {
  return addDays(today, -7 * weeks);
}

function logsInWindow(logs: SessionLog[], from: string, to: string): SessionLog[] {
  return logs.filter((l) => (effectiveStrengthData(l)?.length ?? 0) > 0 && logOrigin(l) === 'forge' && l.completedDate > from && l.completedDate <= to);
}

// The learned loss per set over all your logs, as the prescription learns it, not only over the window. Nothing for a
// name Forge does not know. The way dumbbells are counted and "Afvinken telt als het doel" are left out, because this
// is only a reading.
function fatigueReader(input: CalibrationInput): (key: string) => LearnedFatigue | undefined {
  const learned = input.learnedFatigue;
  if (!learned) return () => undefined;
  const byKey = new Map<string, { exercise: Exercise; sessions: SessionInput[] }>();
  for (const log of input.logs) {
    const today = new Map<string, SetLog[]>();
    for (const entry of effectiveStrengthData(log) ?? []) {
      const { key, exercise } = exerciseKey(entry.exerciseId, entry.exerciseName);
      if (!exercise) continue;
      if (!byKey.has(key)) byKey.set(key, { exercise, sessions: [] });
      today.set(key, [...(today.get(key) ?? []), ...readLeftAsOwn(entry.sets, !!input.leftCounts)]);
    }
    for (const [key, sets] of today) if (sets.length > 0) byKey.get(key)?.sessions.push({ date: log.completedDate, sets, ...gymField(log) });
  }
  const parts = new Map([...byKey].map(([key, x]) => [key, { sessions: x.sessions, ctx: { exercise: x.exercise, bodyKg: input.bodyKg, maxToFailure: input.maxToFailure } }]));
  const start = ownFatigue([...parts.values()], learned.equalSets).perSet;
  return (key) => {
    const part = parts.get(key);
    return part && learnFatigue(part.sessions, part.ctx, learned.equalSets, start);
  };
}

function exerciseCalibration(input: CalibrationInput): ExerciseCalibration[] {
  const to = input.today;
  const from = windowStart(to, input.weeks);
  const min = input.minSets ?? MIN_SETS;
  const fatigueOf = fatigueReader(input);
  const byKey = new Map<string, { name: string; sets: AskedSet[] }>();
  for (const log of logsInWindow(input.logs, from, to)) {
    for (const entry of effectiveStrengthData(log) ?? []) {
      const { key, exercise } = exerciseKey(entry.exerciseId, entry.exerciseName);
      let g = byKey.get(key);
      if (!g) byKey.set(key, (g = { name: exercise?.name ?? entry.exerciseName, sets: [] }));
      for (const s of entry.sets) {
        // In a superset for the same muscles you do fewer reps than Forge asks for a loose exercise.
        const a = tiredByPartner(log, exercise, s) ? undefined : asked(s);
        if (a) g.sets.push(a);
      }
    }
  }
  return [...byKey.entries()]
    .filter(([, g]) => g.sets.length > 0)
    .map(([key, g]) => {
      const devs = g.sets.map((a) => predictionDeviation(a, !!input.leftCounts)).filter((d): d is number => d !== undefined);
      const enough = g.sets.length >= min;
      const fatigue = enough ? fatigueOf(key) : undefined;
      return {
        key,
        name: g.name,
        sets: g.sets.length,
        enough,
        prediction: tallyPrediction(devs),
        adjust: { sets: g.sets.length, adjusted: g.sets.filter(wasAdjusted).length },
        ...(fatigue ? { fatigue } : {}),
      };
    })
    .sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name, 'nl'));
}

// A least squares line through day and strength; the change over the window as a share of the mean.
function relativeChange(points: { day: number; value: number }[]): number {
  const n = points.length;
  const mx = points.reduce((a, p) => a + p.day, 0) / n;
  const my = points.reduce((a, p) => a + p.value, 0) / n;
  const sxx = points.reduce((a, p) => a + (p.day - mx) ** 2, 0);
  if (sxx === 0 || my === 0) return 0;
  const slope = points.reduce((a, p) => a + (p.day - mx) * (p.value - my), 0) / sxx;
  const span = Math.max(...points.map((p) => p.day)) - Math.min(...points.map((p) => p.day));
  return (slope * span) / my;
}

export const trendOf = (change: number): Trend => (change > TREND_FLAT ? 'stijgt' : change < -TREND_FLAT ? 'daalt' : 'gelijk');

// The estimated maximum per main exercise. Main exercises are the compound movements with the most trainings.
function strengthTrends(input: CalibrationInput): TrendReading[] {
  const to = input.today;
  const from = addDays(to, -TREND_DAYS);
  const groups = new Map<string, { name: string; exercise?: Exercise; points: { day: number; value: number }[] }>();
  for (const log of [...logsInWindow(input.logs, from, to)].sort((a, b) => a.completedAt.localeCompare(b.completedAt))) {
    for (const entry of effectiveStrengthData(log) ?? []) {
      const { key, exercise } = exerciseKey(entry.exerciseId, entry.exerciseName);
      if (!exercise || !COMPOUND.has(exercise.pattern) || exercise.measure === 'hold') continue;
      const ctx: LoadContext = { exercise, bodyKg: input.bodyKg, maxToFailure: input.maxToFailure };
      if (!entry.sets.some((s) => estimateSet(s, ctx)) || entry.sets.some((s) => tiredByPartner(log, exercise, s))) continue;
      const value = sessionStrength(entry.sets, ctx);
      if (value === undefined) continue;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { name: exercise.name, exercise, points: [] }));
      g.points.push({ day: daysBetween(from, log.completedDate), value });
    }
  }
  const eligible = [...groups.entries()]
    .filter(([, g]) => g.points.length >= TREND_MIN_SESSIONS && Math.max(...g.points.map((p) => p.day)) - Math.min(...g.points.map((p) => p.day)) >= TREND_MIN_SPAN_DAYS)
    .sort((a, b) => b[1].points.length - a[1].points.length || a[1].name.localeCompare(b[1].name, 'nl'))
    .slice(0, MAIN_LIFTS);
  return eligible.map(([key, g]) => {
    const change = relativeChange(g.points);
    return { key, name: g.name, trend: trendOf(change), change, sessions: g.points.length };
  });
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}`;
}

export function strengthLine(readings: TrendReading[]): string {
  if (readings.length === 0) return 'Sterker: nog te weinig gegevens';
  const parts: string[] = [];
  const group = (t: Trend, one: string, many: string) => {
    const names = readings.filter((r) => r.trend === t).map((r) => r.name);
    if (names.length > 0) parts.push(`${listNames(names)} ${names.length === 1 ? one : many}`);
  };
  group('stijgt', 'stijgt', 'stijgen');
  group('gelijk', 'blijft gelijk', 'blijven gelijk');
  group('daalt', 'daalt', 'dalen');
  return `Sterker: ${parts.join(', ')}`;
}

const nl = (n: number): string => String(Math.round(n * 10) / 10).replace('.', ',');

export function biasLine(mean: number | undefined): string | undefined {
  if (mean === undefined || Math.abs(mean) < 0.5) return undefined;
  const reps = nl(Math.abs(mean));
  const unit = reps === '1' ? 'herhaling' : 'herhalingen';
  return mean < 0 ? `Forge schreef gemiddeld ${reps} ${unit} te zwaar voor.` : `Forge schreef gemiddeld ${reps} ${unit} te licht voor.`;
}

export function calibrate(input: CalibrationInput): Calibration {
  const to = input.today;
  const from = windowStart(to, input.weeks);
  const min = input.minSets ?? MIN_SETS;
  const perExercise = exerciseCalibration(input);
  const counted = perExercise.filter((e) => e.enough);

  // The prediction only counts measurements, and those must also be enough on their own.
  const devs = counted.flatMap((e) => (e.prediction.sets > 0 ? [e] : []));
  const predSets = devs.reduce((a, e) => a + e.prediction.sets, 0);
  const predHit = devs.reduce((a, e) => a + e.prediction.hit, 0);
  const predMean = predSets > 0 ? devs.reduce((a, e) => a + (e.prediction.meanDeviation ?? 0) * e.prediction.sets, 0) / predSets : undefined;
  const predEnough = predSets >= min;
  const prediction = {
    sets: predSets,
    hit: predHit,
    ...(predMean !== undefined ? { meanDeviation: predMean } : {}),
    verdict: (!predEnough ? 'te_weinig' : predHit / predSets >= PREDICTION_GOAL - 1e-9 ? 'goed' : 'nog_niet') as Verdict,
  };

  const adjSets = counted.reduce((a, e) => a + e.adjust.sets, 0);
  const adjusted = counted.reduce((a, e) => a + e.adjust.adjusted, 0);
  const adjust = {
    sets: adjSets,
    adjusted,
    verdict: (adjSets < min ? 'te_weinig' : adjusted / adjSets < ADJUST_LIMIT ? 'goed' : 'nog_niet') as Verdict,
  };

  const readings = strengthTrends(input);
  const strength = {
    readings,
    verdict: (readings.length === 0 ? 'te_weinig' : readings.some((r) => r.trend === 'daalt') ? 'nog_niet' : 'goed') as Verdict,
  };

  const lines: CalibrationLines = {
    prediction: prediction.verdict === 'te_weinig' ? 'Voorspelling: nog te weinig gegevens' : `Voorspelling: ${predHit} van de ${predSets} sets raak`,
    adjust: adjust.verdict === 'te_weinig' ? 'Bijgestuurd: nog te weinig gegevens' : adjusted === 0 ? `Bijgestuurd: geen van de ${adjSets} sets` : `Bijgestuurd: ${adjusted} op de ${adjSets} sets`,
    strength: strengthLine(readings),
    ...(prediction.verdict !== 'te_weinig' && biasLine(predMean) ? { bias: biasLine(predMean) } : {}),
  };

  return { from, to, perExercise, prediction, adjust, strength, allGood: prediction.verdict === 'goed' && adjust.verdict === 'goed' && strength.verdict === 'goed', lines };
}

/**
 * Says which exercises count, what the threshold is and why the prediction and the adjusting count different numbers
 * of sets. The head lines do not tell that.
 */
export function scopeLines(c: Calibration, minSets = MIN_SETS, jargon = false, leftCounts = false): string[] {
  if (c.perExercise.length === 0) return [];
  const weeks = 'in de laatste vier weken';
  const counted = c.perExercise.filter((e) => e.enough).map((e) => e.name);
  const out = [counted.length === 0 ? `Nog geen oefening met minstens ${minSets} sets ${weeks}.` : `Telt alleen ${listNames(counted)}: minstens ${minSets} sets ${weeks}.`];
  if (c.prediction.sets > 0 && c.adjust.sets > 0 && c.prediction.sets !== c.adjust.sets) {
    const own = jargon ? 'je eigen RIR' : 'wat je zelf over had';
    out.push(`Voorspelling telt de ${c.prediction.sets} sets met ${leftCounts ? `${own}, ook waar je het doel liet staan` : own}, bijgestuurd alle ${c.adjust.sets} sets.`);
  }
  return out;
}

export function fatigueLine(e: ExerciseCalibration): string | undefined {
  if (!e.fatigue) return undefined;
  const std = nl(FATIGUE_PER_SET * 100);
  if (e.fatigue.pairs === 0) return `Vermoeidheid per set: ${nl(e.fatigue.perSet * 100)}%, nog te weinig sets van deze oefening om te leren`;
  return `Vermoeidheid per set: ${nl(e.fatigue.perSet * 100)}%, standaard ${std}%`;
}

export function exerciseLine(e: ExerciseCalibration, minSets = MIN_SETS): string {
  if (!e.enough) return `Nog te weinig sets (${e.sets} van ${minSets})`;
  const p = e.prediction.sets >= 1 ? `${e.prediction.hit} van de ${e.prediction.sets} sets raak` : 'geen meting op het gewicht van Forge';
  const a = e.adjust.adjusted === 0 ? 'niet bijgestuurd' : `${e.adjust.adjusted} bijgestuurd`;
  return `${p}, ${a}`;
}

export const hasAnyData = (c: Calibration): boolean => c.perExercise.length > 0 || c.strength.readings.length > 0;
