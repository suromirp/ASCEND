// What a recorded reason does with your morning numbers and trainings, each time against your own normal swing in
// the 28 days before. The swing is a median with a band from the median absolute deviation: one night of heavy
// drinking or fever blows up a mean and a standard deviation, and hardly touches these. Mornings you noted stay out
// of the band, so that a reason does not pollute its own. Nights and runs you left out for heart rate do count
// here, because they are the point.

import type { AlcoholAmount, InfluenceEntry, InfluenceReason, InfluenceReasonNote } from '../../models/influence';
import type { RecoveryMetric } from '../../models/metrics';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { AMOUNT_LABEL, REASON_LABEL } from '../../data/influenceReasons';
import { addDays } from '../../utils/dates';
import { affectedMorning, derivedFactEntries, excludedLogIds, excludedMornings } from './influence';
import type { IllnessEpisode } from '../../models/illness';
import type { NightJudgment } from '../../models/checkIn';
import { ignoredNightDates } from '../body/shortNight';
import { plannedRpeTop } from '../today/coach';
import { heartRateFor, zoneBpm, type HeartRateBasis } from '../body/heartRateZones';
import { fatigueEvents, type FatigueEvent, type LegFatigueInputs } from '../body/legFatigue';
import { baselineOf, comparableLogs, isEasyPlanned, median, windowOf, type ComparisonContext } from '../running/runComparison';
import { NOISE, STRENGTH_FOR_A_LINE, efficiencyOf, isUnavailable } from '../running/runMetrics';
import { BASELINE_DAYS, MIN_BASELINE_DAYS } from '../body/wellnessCheck';

/** From this many times on there is a number; below it only the name and the count. */
export const MIN_TIMES = 3;
// How many trainings the four weeks before must hold to compare effort.
const MIN_BASELINE_TRAININGS = 4;
// The band is the median plus and minus this many times the scaled MAD, as wide as two standard deviations for
// normally distributed values.
const BAND_SIGMAS = 2;
const MAD_TO_SIGMA = 1.4826;
// A band is never narrower than this, or a very flat series would put every difference outside it.
const BAND_FLOOR = {
  // Beats per minute.
  restingHr: 2,
  // Share of the median, as in the morning check.
  hrvShare: 0.07,
  // Minutes.
  sleep: 20,
  // Points on the RPE scale.
  effort: 1,
} as const;
// A reason only reaches the headline when at least this share of the times fell outside the band.
const CLEAR_SHARE = 0.5;

export type InfluenceMeasure = 'restingHr' | 'hrv' | 'paceHr' | 'sleep' | 'effort';

/** In the order of the chips. */
export const MEASURES: InfluenceMeasure[] = ['restingHr', 'hrv', 'paceHr', 'sleep', 'effort'];

export const morningOf = affectedMorning;

export interface ReasonGroup {
  key: string;
  reason: InfluenceReason;
  amount?: AlcoholAmount;
  label?: string;
  name: string;
}

export function groupOf(note: InfluenceReasonNote): ReasonGroup {
  if (note.reason === 'alcohol') {
    return {
      key: `alcohol:${note.amount ?? ''}`,
      reason: 'alcohol',
      amount: note.amount,
      name: note.amount ? `Alcohol, ${AMOUNT_LABEL[note.amount]} glazen` : 'Alcohol, hoeveelheid onbekend',
    };
  }
  if (note.reason === 'anders') {
    const label = (note.label ?? '').trim();
    return { key: `anders:${label.toLowerCase()}`, reason: 'anders', label: label || undefined, name: label || REASON_LABEL.anders };
  }
  return { key: note.reason, reason: note.reason, name: REASON_LABEL[note.reason] };
}

export function groupsOf(entry: InfluenceEntry): ReasonGroup[] {
  const seen = new Map<string, ReasonGroup>();
  for (const note of entry.reasons) {
    const g = groupOf(note);
    if (!seen.has(g.key)) seen.set(g.key, g);
  }
  return [...seen.values()];
}

export interface Occurrence {
  group: ReasonGroup;
  morning: string;
  entryId: string;
}

/** Each reason once per morning, also when you noted it both on the day and at the training. */
export function occurrencesOf(entries: InfluenceEntry[]): Occurrence[] {
  const seen = new Set<string>();
  const out: Occurrence[] = [];
  for (const entry of entries) {
    const morning = morningOf(entry);
    for (const group of groupsOf(entry)) {
      const id = `${group.key}|${morning}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ group, morning, entryId: entry.id });
    }
  }
  return out;
}

export function recordedCounts(entries: InfluenceEntry[]): { group: ReasonGroup; count: number }[] {
  const counts = new Map<string, { group: ReasonGroup; count: number }>();
  for (const o of occurrencesOf(entries)) {
    const cur = counts.get(o.group.key) ?? { group: o.group, count: 0 };
    cur.count += 1;
    counts.set(o.group.key, cur);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.group.name.localeCompare(b.group.name, 'nl'));
}

export interface EffectsInput {
  entries: InfluenceEntry[];
  metrics: RecoveryMetric[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  program: Program | null | undefined;
  // Nights that were not measured well do not count in the band of sleep and HRV.
  nightJudgments?: readonly NightJudgment[];
  // Known facts, which count without a note.
  illness?: readonly IllnessEpisode[];
  // The facts as notes that are never stored, when the caller has them ready. Otherwise the calculator works them
  // out.
  facts?: InfluenceEntry[];
  // Needed for the heart rate at a pace. Without it that measurement is not there.
  run?: { hr: HeartRateBasis; legs: LegFatigueInputs; chestStrap: boolean };
}

export interface EffectPoint {
  // The morning, or the day of the training.
  date: string;
  value: number;
  // The middle of your own swing, and the band around it.
  center: number;
  low: number;
  high: number;
  diff: number;
  outside: boolean;
}

export interface ReasonEffect {
  group: ReasonGroup;
  measure: InfluenceMeasure;
  // Oldest first.
  points: EffectPoint[];
  count: number;
  enough: boolean;
  meanDiff: number;
  meanValue: number;
  meanCenter: number;
  outsideCount: number;
  // Half of the band, on average: how large your normal swing was.
  halfBand: number;
  // Clearly outside the band: enough times, mostly outside, and the mean outside too.
  clear: boolean;
}

function robustBand(values: number[], floor: (center: number) => number): { center: number; half: number } | undefined {
  if (values.length === 0) return undefined;
  const center = median(values);
  const mad = median(values.map((v) => Math.abs(v - center)));
  return { center, half: Math.max(BAND_SIGMAS * MAD_TO_SIGMA * mad, floor(center)) };
}

function pointOf(date: string, value: number, band: { center: number; half: number }): EffectPoint {
  const diff = value - band.center;
  return { date, value, center: band.center, low: band.center - band.half, high: band.center + band.half, diff, outside: Math.abs(diff) > band.half };
}

type Picker = (m: RecoveryMetric) => number | undefined;
const PICK: Record<'restingHr' | 'hrv' | 'sleep', Picker> = {
  restingHr: (m) => m.restingHeartRate,
  hrv: (m) => m.hrv,
  sleep: (m) => m.sleepMinutes,
};

function valueOnDay(metrics: RecoveryMetric[], date: string, pick: Picker): number | undefined {
  for (const m of metrics) {
    if (m.date !== date) continue;
    const v = pick(m);
    if (v !== undefined && Number.isFinite(v)) return v;
  }
  return undefined;
}

// The 28 days before `date`, without the mornings in `skip`.
function baselineDays(metrics: RecoveryMetric[], date: string, pick: Picker, skip: ReadonlySet<string>): number[] {
  const from = addDays(date, -BASELINE_DAYS);
  const byDate = new Map<string, number>();
  for (const m of metrics) {
    if (m.date < from || m.date >= date || skip.has(m.date) || byDate.has(m.date)) continue;
    const v = pick(m);
    if (v !== undefined && Number.isFinite(v)) byDate.set(m.date, v);
  }
  return [...byDate.values()];
}

const FEEL_SCORE = { better: -1, normal: 0, worse: 2 } as const;

// How hard a training was: your RPE minus the top of what was planned. Without an RPE or a plan the feeling counts,
// with worse as +2 because the coach also calls two points above plan heavy. That keeps all trainings on one scale.
function effortScore(log: SessionLog, templateById: Map<string, SessionTemplate>, program: Program | null | undefined, cache: Map<string, number | null>): number | undefined {
  const cached = cache.get(log.id);
  if (cached !== undefined) return cached ?? undefined;
  let score: number | undefined;
  const template = templateById.get(log.templateId);
  if (log.rpe !== undefined && template) {
    const top = plannedRpeTop(template, log.completedDate, program);
    if (top !== undefined) score = log.rpe - top;
  }
  if (score === undefined && log.subjectiveFeel) score = FEEL_SCORE[log.subjectiveFeel];
  cache.set(log.id, score ?? null);
  return score;
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** Remembers what it worked out per morning and measurement, so make one per set of input. */
export class InfluenceCalculator {
  private readonly recorded: Set<string>;
  private readonly templateById: Map<string, SessionTemplate>;
  private readonly effortCache = new Map<string, number | null>();
  private readonly memo = new Map<string, EffectPoint | null>();

  private readonly input: EffectsInput;
  // Your notes and the known facts together. A fact has the same place as a note, so a confirmed and a derived
  // reason count once there.
  readonly entries: InfluenceEntry[];
  // What you left out without giving a reason stays out of the bands. With a reason it does count, as a point.
  private readonly skipMornings: ReadonlySet<string>;
  private readonly skipNights: ReadonlySet<string>;
  private readonly skipLogs: ReadonlySet<string>;
  private events: FatigueEvent[] | undefined;

  constructor(input: EffectsInput) {
    this.input = input;
    const facts = input.facts ?? derivedFactEntries({ logs: input.logs, templates: input.templates, recovery: input.metrics, illness: input.illness, judgments: input.nightJudgments });
    this.entries = [...input.entries, ...facts];
    // Only your own notes keep a morning out of the bands. A heavy leg day or a short night is part of your normal
    // week, so a fact gets its own row but stays in the bands.
    this.recorded = new Set(input.entries.filter((e) => e.reasons.length > 0).map(morningOf));
    const plain = input.entries.filter((e) => e.reasons.length === 0);
    this.skipMornings = new Set([...this.recorded, ...excludedMornings(plain)]);
    this.skipNights = new Set([...this.skipMornings, ...ignoredNightDates(input.nightJudgments, input.metrics)]);
    this.skipLogs = excludedLogIds(plain);
    this.templateById = new Map(input.templates.map((t) => [t.id, t]));
  }

  get recordedMornings(): ReadonlySet<string> {
    return this.recorded;
  }

  // An ordinary day for the other side of "lijkt op": no reason, nothing left out, and no night that was measured
  // badly.
  isPlain(date: string, measure: InfluenceMeasure): boolean {
    if (measure === 'effort' || measure === 'paceHr') return !this.skipMornings.has(date);
    return !(measure === 'restingHr' ? this.skipMornings : this.skipNights).has(date);
  }

  pointAt(measure: InfluenceMeasure, date: string): EffectPoint | undefined {
    const key = `${measure}|${date}`;
    const cached = this.memo.get(key);
    if (cached !== undefined) return cached ?? undefined;
    const point = this.compute(measure, date);
    this.memo.set(key, point ?? null);
    return point;
  }

  private compute(measure: InfluenceMeasure, date: string): EffectPoint | undefined {
    if (measure === 'effort') return this.effort(date);
    if (measure === 'paceHr') return this.paceHr(date);
    const pick = PICK[measure];
    const value = valueOnDay(this.input.metrics, date, pick);
    if (value === undefined) return undefined;
    const base = baselineDays(this.input.metrics, date, pick, measure === 'restingHr' ? this.skipMornings : this.skipNights);
    if (base.length < MIN_BASELINE_DAYS) return undefined;
    const floor = measure === 'restingHr' ? () => BAND_FLOOR.restingHr : measure === 'sleep' ? () => BAND_FLOOR.sleep : (c: number) => c * BAND_FLOOR.hrvShare;
    const band = robustBand(base, floor);
    return band ? pointOf(date, value, band) : undefined;
  }

  private effort(date: string): EffectPoint | undefined {
    const { logs, program } = this.input;
    const mine = logs.filter((l) => l.completedDate === date).map((l) => effortScore(l, this.templateById, program, this.effortCache)).filter((v): v is number => v !== undefined);
    if (mine.length === 0) return undefined;
    const from = addDays(date, -BASELINE_DAYS);
    const base = logs
      .filter((l) => l.completedDate >= from && l.completedDate < date && !this.skipMornings.has(l.completedDate) && !this.skipLogs.has(l.id))
      .map((l) => effortScore(l, this.templateById, program, this.effortCache))
      .filter((v): v is number => v !== undefined);
    if (base.length < MIN_BASELINE_TRAININGS) return undefined;
    const band = robustBand(base, () => BAND_FLOOR.effort);
    return band ? pointOf(date, mean(mine), band) : undefined;
  }

  // The existing comparison with your earlier easy runs, without the runs on mornings you noted. The difference in
  // pace at the same heart rate becomes beats at the same pace. The band is as wide as the limit of the sign in the
  // logbook, or one run could be normal there and outside the band here.
  private paceHr(date: string): EffectPoint | undefined {
    const { run, logs, templates, program } = this.input;
    if (!run) return undefined;
    const diffs: { diff: number; center: number }[] = [];
    // The numbers of that day, as in the sign and the run insight.
    const hr = heartRateFor(run.hr, date);
    for (const subject of logs.filter((l) => l.completedDate === date && l.detail)) {
      const ctx: ComparisonContext = {
        logs: logs.filter((l) => l.id === subject.id || (!this.skipMornings.has(l.completedDate) && !this.skipLogs.has(l.id))),
        templates,
        program,
        hr,
        legs: run.legs,
        chestStrap: run.chestStrap,
        events: (this.events ??= fatigueEvents(run.legs)),
      };
      if (!isEasyPlanned(subject, ctx)) continue;
      const cmp = comparableLogs(subject, 'efficiency', ctx);
      if (!cmp.enough || cmp.referenceHr === undefined) continue;
      const zone = zoneBpm(2, hr);
      const value = (l: SessionLog) => {
        const r = efficiencyOf(l.detail, cmp.referenceHr as number, zone, windowOf('efficiency', l.detail?.movingSec ?? 0));
        return isUnavailable(r) ? undefined : r;
      };
      const mine = value(subject);
      const earlier = cmp.logs.map(value).filter((v): v is NonNullable<typeof v> => !!v);
      const base = baselineOf(earlier.map((v) => v.paceAtRefSec));
      if (!mine || !base) continue;
      const centerHr = median(earlier.map((v) => v.blockHeartRate));
      diffs.push({ diff: centerHr * (mine.paceAtRefSec / base.median - 1), center: centerHr });
    }
    if (diffs.length === 0) return undefined;
    const center = mean(diffs.map((d) => d.center));
    const diff = mean(diffs.map((d) => d.diff));
    return pointOf(date, center + diff, { center, half: (center * NOISE.efficiencyPct * STRENGTH_FOR_A_LINE) / 100 });
  }
}

/** Warmth happens during the training, so it says nothing about the morning numbers or the sleep. */
export function appliesTo(group: Pick<ReasonGroup, 'reason'>, measure: InfluenceMeasure): boolean {
  return group.reason !== 'warm' || measure === 'paceHr' || measure === 'effort';
}

function summarize(group: ReasonGroup, measure: InfluenceMeasure, points: EffectPoint[]): ReasonEffect {
  const count = points.length;
  const meanDiff = mean(points.map((p) => p.diff));
  const outsideCount = points.filter((p) => p.outside).length;
  const halfBand = mean(points.map((p) => p.high - p.center));
  const enough = count >= MIN_TIMES;
  return {
    group,
    measure,
    points,
    count,
    enough,
    meanDiff,
    meanValue: mean(points.map((p) => p.value)),
    meanCenter: mean(points.map((p) => p.center)),
    outsideCount,
    halfBand,
    clear: enough && outsideCount / count >= CLEAR_SHARE && Math.abs(meanDiff) > halfBand,
  };
}

/** Everything that can be worked out, also below MIN_TIMES, with its count. */
export function influenceEffects(input: EffectsInput, calc: InfluenceCalculator = new InfluenceCalculator(input)): ReasonEffect[] {
  const out: ReasonEffect[] = [];
  const occurrences = occurrencesOf(calc.entries);
  const groups = new Map<string, ReasonGroup>();
  for (const o of occurrences) groups.set(o.group.key, o.group);
  for (const group of groups.values()) {
    const mornings = occurrences.filter((o) => o.group.key === group.key).map((o) => o.morning).sort();
    for (const measure of MEASURES.filter((m) => appliesTo(group, m))) {
      const points = mornings.map((m) => calc.pointAt(measure, m)).filter((p): p is EffectPoint => !!p);
      if (points.length > 0) out.push(summarize(group, measure, points));
    }
  }
  return out;
}

/** The largest difference first. */
export function shownFor(effects: ReasonEffect[], measure: InfluenceMeasure): ReasonEffect[] {
  return effects
    .filter((e) => e.measure === measure && e.enough)
    .sort((a, b) => Math.abs(b.meanDiff) - Math.abs(a.meanDiff) || a.group.name.localeCompare(b.group.name, 'nl'));
}

/** False when no reason has enough times for any measurement, and then the card shows its empty state. */
export function hasAnythingToShow(effects: ReasonEffect[]): boolean {
  return effects.some((e) => e.enough);
}

export function effectsOfGroup(effects: ReasonEffect[], key: string): Map<InfluenceMeasure, ReasonEffect> {
  return new Map(effects.filter((e) => e.group.key === key).map((e) => [e.measure, e]));
}

export function alcoholAmounts(entries: InfluenceEntry[]): { amount: AlcoholAmount; count: number }[] {
  const counts = new Map<AlcoholAmount, number>();
  for (const o of occurrencesOf(entries)) {
    if (o.group.reason === 'alcohol' && o.group.amount) counts.set(o.group.amount, (counts.get(o.group.amount) ?? 0) + 1);
  }
  return (['weinig', 'matig', 'veel'] as AlcoholAmount[]).map((amount) => ({ amount, count: counts.get(amount) ?? 0 }));
}

const LOOKS_LIKE_MIN = 4;

export interface LooksLike {
  group: ReasonGroup;
  measure: InfluenceMeasure;
  // How often the reason was recorded with a number, and how many ordinary times stand against it.
  times: number;
  otherTimes: number;
}

export interface LooksLikeInput extends EffectsInput {
  // Only 'patroon', or absent, gives an answer.
  cause: 'uit' | 'weet' | 'patroon' | undefined;
  measure: InfluenceMeasure;
  // The morning of now, or the day for effort and for heart rate at a pace.
  date: string;
}

const rangeOf = (values: number[]) => ({ low: Math.min(...values), high: Math.max(...values) });

/**
 * Names a reason only when it was recorded at least LOOKS_LIKE_MIN times with a number, your ordinary days count as
 * many, the two ranges do not touch, and the value of now lies inside the range of the reason and outside the
 * ordinary one. Only from your own times, never from research.
 */
export function looksLike(input: LooksLikeInput): LooksLike | undefined {
  if (input.cause === 'uit' || input.cause === 'weet') return undefined;
  const calc = new InfluenceCalculator(input);
  const now = calc.pointAt(input.measure, input.date);
  if (!now) return undefined;
  // Only reasons you noted yourself, never a fact ASCEND knows.
  const occurrences = occurrencesOf(input.entries).filter((o) => o.morning !== input.date);
  const groups = new Map<string, ReasonGroup>();
  for (const o of occurrences) groups.set(o.group.key, o.group);
  const diffOf = (morning: string) => calc.pointAt(input.measure, morning)?.diff;
  // The ordinary days: a measurement, and nothing noted.
  const days = new Set(
    (input.measure === 'effort' || input.measure === 'paceHr' ? input.logs.map((l) => l.completedDate) : input.metrics.map((m) => m.date))
      .filter((d) => d !== input.date && calc.isPlain(d, input.measure)),
  );
  const plainDiffs = [...days].map(diffOf).filter((v): v is number => v !== undefined);
  if (plainDiffs.length < LOOKS_LIKE_MIN) return undefined;
  const b = rangeOf(plainDiffs);
  if (now.diff >= b.low && now.diff <= b.high) return undefined;
  let best: (LooksLike & { gap: number }) | undefined;
  for (const group of groups.values()) {
    if (!appliesTo(group, input.measure)) continue;
    const own = new Set(occurrences.filter((o) => o.group.key === group.key).map((o) => o.morning));
    const ownDiffs = [...own].map(diffOf).filter((v): v is number => v !== undefined);
    if (ownDiffs.length < LOOKS_LIKE_MIN) continue;
    const a = rangeOf(ownDiffs);
    if (!(a.high < b.low || b.high < a.low)) continue;
    if (now.diff < a.low || now.diff > a.high) continue;
    const gap = a.high < b.low ? b.low - a.high : a.low - b.high;
    if (!best || ownDiffs.length > best.times || (ownDiffs.length === best.times && gap > best.gap)) {
      best = { group, measure: input.measure, times: ownDiffs.length, otherTimes: plainDiffs.length, gap };
    }
  }
  if (!best) return undefined;
  return { group: best.group, measure: best.measure, times: best.times, otherTimes: best.otherTimes };
}
