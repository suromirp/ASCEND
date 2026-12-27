// Which earlier trainings a run or trek may be compared with. A difference only counts when nothing else
// differed, so this is mostly exclusions; too little left gives the reason, no guess. The reference is the
// median. Judging what a difference is worth is insight/runInsight.ts. Pure.

import { flatChoice } from '../../data/modalities';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { DetailConditions } from '../../models/activityDetail';
import { sameCounter } from '../route/elevation';
import { isOnOwnNumbers, watchClimbTrusted } from './runClimb';
import { logSport, isIndoorLog } from '../history/sports';
import { plannedRpeTop, EASY_RPE_TOP } from '../today/coach';
import { zoneBpm, type HeartRateSettings } from '../body/heartRateZones';
import { FATIGUE_THRESHOLDS, fatigueEvents, legFatigueOn, type FatigueEvent, type LegFatigueInputs } from '../body/legFatigue';
import { isLegHeavyTemplate } from '../planning/scheduler';
import {
  LONG_RUN_EFFICIENCY_WINDOW_SEC,
  DRIFT_BLOCK,
  EFFICIENCY_BLOCK,
  climbsOf,
  descentsOf,
  driftOf,
  efficiencyOf,
  formOf,
  whyNoBlock,
  isUnavailable,
  type BlockOptions,
  type ClimbFact,
  type Unavailable,
} from './runMetrics';
import { addDays } from '../../utils/dates';
import { median } from '../../utils/stats';
export { median };

export type InsightTopic = 'efficiency' | 'drift' | 'climb' | 'descent' | 'form';

export interface ComparisonContext {
  /** All logs: the history to choose from. */
  logs: SessionLog[];
  templates: SessionTemplate[];
  program: Program | null | undefined;
  hr: HeartRateSettings | undefined;
  /** For the leg index (engine/body/legFatigue.ts). */
  legs: LegFatigueInputs;
  /** "Mijn hartslag komt van de borstband". Off: only trainings with the same sign of a strap are compared
   * (ground contact balance only comes from a strap or a pod). */
  chestStrap: boolean;
  /** Trainings set to "Niet meetellen voor hartslag" are never a comparison for a later one. */
  excludedLogIds?: ReadonlySet<string>;
  /** Leg fatigue events the caller already has, so a list does not compute them per training. */
  events?: FatigueEvent[];
}

// The numbers of the gate (own assumptions).

export const WINDOW_DAYS = 42;
export const MIN_BASELINE = 3;
export const MAX_BASELINE = 5;
/** Felt temperature: under 4 degrees apart is the same weather, over 8 another day (one small study:
 * about one beat per degree). */
export const TEMP_SAME_C = 4;
const TEMP_TOO_DIFFERENT_C = 8;
const WIND_MEAN_KMH = 25;
const WIND_GUST_KMH = 40;
const RAIN_MM = 5;
const FORM_PACE_TOLERANCE_PCT = 6;
const PACK_TOLERANCE_KG = 2;
// Without own zones: a heart rate further than this from the subject is another zone.
const ZONE_FALLBACK_BPM = 10;

type ReasonCode =
  | 'noDetail'
  | 'treadmill'
  | 'outdoor'
  | 'unavailableMetric'
  | 'legsTired'
  | 'windy'
  | 'rainy'
  | 'temperature'
  | 'heartRateSource'
  | 'otherKind'
  | 'noMatch'
  | 'otherDistance'
  | 'tooFew';

// `otherHeartRate`: without own zones, too far from the heart rate of today.
type Missing = Unavailable | 'otherHeartRate';

export interface NotComparable {
  code: ReasonCode;
  /** How many earlier trainings fell out on this, or were found (tooFew). Set: the reason is about the earlier
   * trainings. Absent: it is about this one. */
  count?: number;
  /** For legsTired (2026-12-02-comparing-after-long-run.md). */
  cause?: LegCause;
  /** Warmer (plus) or colder (minus) than the earlier ones, in degrees; absent when some were warmer and some colder. */
  diffC?: number;
  metric?: Missing;
  /** For noSteadyBlock: how long the flat piece had to be, after which minutes, and up to which when only the start is read. */
  flat?: FlatNeed;
}

interface FlatNeed {
  minutes: number;
  after: number;
  within?: number;
}

type LegCause = 'legDay' | 'descent' | 'index' | 'pain';

export type ConditionVerdict = 'same' | 'explains-worse' | 'explains-better' | 'too-different' | 'windy' | 'rainy' | 'unknown';

export interface Comparison {
  /** Newest first, at most five. */
  logs: SessionLog[];
  /** Why there is no comparison or why trainings fell out; empty when enough remain. */
  reasons: NotComparable[];
  /** What the weather says about a difference with the remaining logs. */
  verdict: ConditionVerdict;
  /** At least three. */
  enough: boolean;
  /** The heart rate the paces are converted to (efficiency). */
  referenceHr?: number;
}

// Small helpers.

/** The median of the latest values (newest first), when there are enough. */
export function baselineOf(values: number[], min = MIN_BASELINE, max = MAX_BASELINE): { median: number; n: number } | undefined {
  const used = values.filter((v) => Number.isFinite(v)).slice(0, max);
  return used.length >= min ? { median: median(used), n: used.length } : undefined;
}

const feelsLike = (c: DetailConditions | undefined): number | undefined => (c ? (c.feelsC ?? c.tempC) : undefined);

/** Wind and heavy rain decide the pace themselves: no judgement. */
export function conditionVerdict(subject: DetailConditions | undefined, baseline: (DetailConditions | undefined)[]): ConditionVerdict {
  if (!subject) return 'unknown';
  if ((subject.windKmh ?? 0) >= WIND_MEAN_KMH || (subject.gustKmh ?? 0) > WIND_GUST_KMH) return 'windy';
  if ((subject.rainMm ?? 0) >= RAIN_MM) return 'rainy';
  const own = feelsLike(subject);
  const others = baseline.map(feelsLike).filter((v): v is number => v !== undefined);
  if (own === undefined || others.length === 0) return 'unknown';
  const diff = own - median(others);
  if (Math.abs(diff) < TEMP_SAME_C) return 'same';
  if (Math.abs(diff) <= TEMP_TOO_DIFFERENT_C) return diff > 0 ? 'explains-worse' : 'explains-better';
  return 'too-different';
}

/** Planned at most RPE 4, as aerobicTrend does. */
export function isEasyPlanned(log: SessionLog, ctx: Pick<ComparisonContext, 'templates' | 'program'>): boolean {
  const template = ctx.templates.find((t) => t.id === log.templateId);
  if (!template) return false;
  const top = plannedRpeTop(template, log.completedDate, ctx.program);
  return top !== undefined && top <= EASY_RPE_TOP;
}

const packKg = (log: SessionLog) => log.outdoorData?.backpackWeightKg ?? 0;

// Heavy legs in the two days before: a leg-heavy session or much descent, else you measure the legs
// (Bontemps 2020: after downhill running oxygen cost is 4 to 7% higher for up to three days). A long
// flat run is not listed: that study is about downhill only.
function hardLegsCause(log: SessionLog, ctx: Pick<ComparisonContext, 'logs' | 'templates'>): LegCause | undefined {
  const from = addDays(log.completedDate, -2);
  let cause: LegCause | undefined;
  for (const other of ctx.logs) {
    if (other.id === log.id || other.completedDate < from || other.completedDate > log.completedDate) continue;
    if (other.completedDate === log.completedDate && other.completedAt >= log.completedAt) continue;
    const template = ctx.templates.find((t) => t.id === other.templateId);
    const data = other.cardioData ?? other.outdoorData;
    if (template && isLegHeavyTemplate(template) && !flatChoice(template.id, data?.modality)) return 'legDay';
    if ((data?.elevationLossM ?? 0) >= 300) cause = 'descent';
  }
  return cause;
}

// Undefined when the legs are rested.
function unrestedCause(log: SessionLog, ctx: Pick<ComparisonContext, 'logs' | 'templates' | 'legs'>, events: FatigueEvent[]): LegCause | undefined {
  const hard = hardLegsCause(log, ctx);
  if (hard) return hard;
  const r = legFatigueOn(log.completedDate, ctx.legs, events);
  if (r.index > FATIGUE_THRESHOLDS.test.fresh) return 'index';
  return r.painRecent ? 'pain' : undefined;
}

// The cause of the dropped trainings for the sentence, which counts them: different causes share only that the legs
// were not rested.
function causeOf(causes: LegCause[]): { cause?: LegCause } {
  if (causes.length === 0) return {};
  return { cause: causes.every((c) => c === causes[0]) ? causes[0] : 'index' };
}

// Warmer than some and colder than others has no one difference to tell.
function diffOf(diffs: number[]): { diffC?: number } {
  if (diffs.length === 0 || (diffs.some((d) => d > 0) && diffs.some((d) => d < 0))) return {};
  return { diffC: Math.round(median(diffs)) };
}

// The gate.

interface Candidate {
  log: SessionLog;
  // Felt temperature of its conditions, when known.
  conditions?: DetailConditions;
}

export function windowOf(topic: InsightTopic, movingSec: number): BlockOptions {
  // A long run is read on its first 40 minutes when those were flat.
  if (topic === 'efficiency' && movingSec >= 60 * 60) return { ...EFFICIENCY_BLOCK, untilSec: LONG_RUN_EFFICIENCY_WINDOW_SEC };
  return EFFICIENCY_BLOCK;
}

const blockFor = (topic: InsightTopic, movingSec: number): BlockOptions => (topic === 'drift' ? DRIFT_BLOCK : windowOf(topic, movingSec));

// What noSteadyBlock means for a topic, so the words name the piece that was really looked for.
function flatNeed(topic: InsightTopic, movingSec: number): FlatNeed {
  const block = blockFor(topic, movingSec);
  return { minutes: block.minSec / 60, after: block.afterSec / 60, ...(block.untilSec !== undefined ? { within: block.untilSec / 60 } : {}) };
}

function referenceHrOf(hr: HeartRateSettings | undefined, subjectBlockHr?: number): number | undefined {
  const band = zoneBpm(2, hr);
  if (band) return Math.round((band[0] + band[1]) / 2);
  return subjectBlockHr !== undefined ? Math.round(subjectBlockHr) : undefined;
}

// The metric of one training for a topic, or why there is none; used for the subject and the earlier ones.
function checkMetric(log: SessionLog, topic: InsightTopic, ctx: ComparisonContext, referenceHr: number | undefined, subjectHr: number | undefined): Missing | undefined {
  const detail = log.detail;
  const why = (u: Unavailable): Unavailable => (u === 'noSteadyBlock' && detail ? whyNoBlock(detail, blockFor(topic, detail.movingSec)) : u);
  const zone = zoneBpm(2, ctx.hr);
  switch (topic) {
    case 'efficiency': {
      if (referenceHr === undefined) return 'noHeartRate';
      const r = efficiencyOf(detail, referenceHr, zone, windowOf(topic, detail?.movingSec ?? 0));
      if (isUnavailable(r)) return why(r.unavailable);
      // Without own zones: the same heart rate as the subject.
      if (!zone && subjectHr !== undefined && Math.abs(r.blockHeartRate - subjectHr) > ZONE_FALLBACK_BPM) return 'otherHeartRate';
      return undefined;
    }
    case 'drift': {
      const r = driftOf(detail);
      return isUnavailable(r) ? why(r.unavailable) : undefined;
    }
    case 'form': {
      const r = formOf(detail);
      return isUnavailable(r) ? r.unavailable : undefined;
    }
    case 'climb': {
      const r = climbsOf(detail);
      if (isUnavailable(r)) return r.unavailable;
      return r.length === 0 ? 'noStretch' : undefined;
    }
    case 'descent': {
      const r = descentsOf(detail);
      if (isUnavailable(r)) return r.unavailable;
      return r.length === 0 ? 'noStretch' : undefined;
    }
  }
}

function sportsOf(topic: InsightTopic): (ReturnType<typeof logSport>)[] {
  return topic === 'climb' || topic === 'descent' ? ['hiking', 'running'] : ['running'];
}

function climbClasses(log: SessionLog): Set<number> {
  const r = climbsOf(log.detail);
  return new Set(isUnavailable(r) ? [] : r.map((c: ClimbFact) => c.gradeFrom));
}

interface Dropped {
  code: ReasonCode;
  n: number;
  diffs: number[];
  causes: LegCause[];
  metric?: Missing;
  flat?: FlatNeed;
}

export function comparableLogs(subject: SessionLog, topic: InsightTopic, ctx: ComparisonContext): Comparison {
  const none = (reason: NotComparable): Comparison => ({ logs: [], reasons: [reason], verdict: 'unknown', enough: false });
  if (!subject.detail) return none({ code: 'noDetail' });
  if (isIndoorLog(subject)) return none({ code: 'treadmill' });
  if (!sportsOf(topic).includes(logSport(subject))) return none({ code: 'otherKind' });

  // The subject: a steady block, zone, stretches, form.
  const subjectBlock = topic === 'efficiency' ? efficiencyOf(subject.detail, 1, undefined, windowOf(topic, subject.detail.movingSec)) : undefined;
  const subjectHr = subjectBlock && !isUnavailable(subjectBlock) ? subjectBlock.blockHeartRate : undefined;
  const referenceHr = referenceHrOf(ctx.hr, subjectHr);
  const own = checkMetric(subject, topic, ctx, referenceHr, subjectHr);
  if (own) return { ...none({ code: 'unavailableMetric', metric: own, ...(own === 'noSteadyBlock' ? { flat: flatNeed(topic, subject.detail.movingSec) } : {}) }), referenceHr };

  // Wind and heavy rain: no judgement about pace.
  const own0 = conditionVerdict(subject.detail.conditions, []);
  if (own0 === 'windy' || own0 === 'rainy') return { ...none({ code: own0 }), verdict: own0, referenceHr };

  // Rested legs, for the subject and every earlier one.
  const events = ctx.events ?? fatigueEvents(ctx.legs);
  const cause = (log: SessionLog) => unrestedCause(log, ctx, events);
  const subjectCause = cause(subject);
  if (subjectCause) return { ...none({ code: 'legsTired', cause: subjectCause }), referenceHr };

  const subjectClasses = topic === 'climb' || topic === 'descent' ? climbClassesOf(subject, topic) : undefined;
  const subjectPace = topic === 'form' ? paceOf(subject) : undefined;
  const from = addDays(subject.completedDate, -WINDOW_DAYS);
  // Counted per reason, and per measure that was missing: one short run says nothing about the hilly ones.
  const dropped = new Map<string, Dropped>();
  const drop = (code: ReasonCode, over: { diff?: number; metric?: Missing; why?: LegCause; flat?: FlatNeed } = {}) => {
    const key = `${code}:${over.metric ?? ''}`;
    const cur = dropped.get(key) ?? { code, n: 0, diffs: [], causes: [], metric: over.metric };
    cur.n += 1;
    if (over.why) cur.causes.push(over.why);
    if (over.diff !== undefined) cur.diffs.push(over.diff);
    // One long run read on its first minutes is enough to say so: of a shorter run it holds as well.
    if (over.flat && !cur.flat?.within) cur.flat = over.flat;
    dropped.set(key, cur);
  };

  const pool = ctx.logs
    .filter((l) => l.id !== subject.id && !ctx.excludedLogIds?.has(l.id) && l.completedDate >= from && l.completedDate <= subject.completedDate && l.completedAt < subject.completedAt && sportsOf(topic).includes(logSport(l)))
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));

  const kept: Candidate[] = [];
  const ownFeels = feelsLike(subject.detail.conditions);
  for (const log of pool) {
    if (!log.detail) {
      drop('noDetail');
      continue;
    }
    if (isIndoorLog(log)) {
      drop('treadmill');
      continue;
    }
    if (topic !== 'climb' && topic !== 'descent' && !isEasyPlanned(log, ctx)) {
      drop('otherKind');
      continue;
    }
    // Drift only against long runs, form against runs of about the same pace.
    const bad = checkMetric(log, topic, ctx, referenceHr, subjectHr);
    if (bad) {
      drop('unavailableMetric', { metric: bad, ...(bad === 'noSteadyBlock' ? { flat: flatNeed(topic, log.detail.movingSec) } : {}) });
      continue;
    }
    if (!ctx.chestStrap && !!log.detail.quality.chestStrapSeen !== !!subject.detail.quality.chestStrapSeen) {
      drop('heartRateSource');
      continue;
    }
    if (subjectClasses && !matchesTerrain(log, subject, topic, subjectClasses)) {
      drop('noMatch');
      continue;
    }
    if (subjectPace !== undefined) {
      const p = paceOf(log);
      if (p === undefined || (Math.abs(p - subjectPace) / subjectPace) * 100 > FORM_PACE_TOLERANCE_PCT) {
        drop('noMatch');
        continue;
      }
    }
    const theirFeels = feelsLike(log.detail.conditions);
    if (ownFeels !== undefined && theirFeels !== undefined && Math.abs(ownFeels - theirFeels) > TEMP_TOO_DIFFERENT_C) {
      drop('temperature', { diff: ownFeels - theirFeels });
      continue;
    }
    const unrested = cause(log);
    if (unrested) {
      drop('legsTired', { why: unrested });
      continue;
    }
    kept.push({ log, conditions: log.detail.conditions });
  }

  const chosen = kept.slice(0, MAX_BASELINE);
  const enough = chosen.length >= MIN_BASELINE;
  const verdict = conditionVerdict(subject.detail.conditions, chosen.map((c) => c.conditions));
  const reasons: NotComparable[] = [];
  if (!enough) {
    for (const v of [...dropped.values()].sort((a, b) => b.n - a.n)) {
      reasons.push({
        code: v.code,
        count: v.n,
        ...causeOf(v.causes),
        ...diffOf(v.diffs),
        ...(v.metric ? { metric: v.metric } : {}),
        ...(v.flat ? { flat: v.flat } : {}),
      });
    }
    reasons.push({ code: 'tooFew', count: chosen.length });
  }
  return { logs: chosen.map((c) => c.log), reasons, verdict, enough, referenceHr };
}

// Runs like this one, for "Run in detail".

// About the same distance and climb (own assumption: 15% and 5 m per km).
const SIMILAR_DISTANCE_PCT = 15;
const SIMILAR_CLIMB_M_PER_KM = 5;

// Climb per km of a log two ways: `watch` only when it can be believed (watchClimbTrusted), `own` as
// `runDetail.counter` counted, lower for logs from before 2026-11-12-climbing-metres-step-1.md.
const climbPerKm = (log: SessionLog): { watch?: number; own?: number } => {
  const rd = log.runDetail;
  if (!rd || rd.totalM <= 0) return {};
  const km = rd.totalM / 1000;
  const reported = (log.cardioData ?? log.outdoorData)?.elevationGainM;
  // Own numbers put back: the km still carry the count of the source, so only the climb you typed says something.
  if (isOnOwnNumbers(log)) return reported !== undefined ? { watch: reported / km } : {};
  return {
    ...(watchClimbTrusted(log, reported) ? { watch: reported / km } : {}),
    ...(rd.kms.some((k) => k.gainM !== undefined) ? { own: rd.kms.reduce((n, k) => n + (k.gainM ?? 0), 0) / km } : {}),
  };
};

// Climb difference per km: on the watch numbers when both are believed, so old and new logs count alike;
// else on own counts of the same counter. 'unknown' when both have a count but no common measure.
function climbDifference(a: SessionLog, b: SessionLog): number | 'unknown' | undefined {
  const x = climbPerKm(a);
  const y = climbPerKm(b);
  if (x.watch !== undefined && y.watch !== undefined) return Math.abs(x.watch - y.watch);
  if (x.own !== undefined && y.own !== undefined) return sameCounter(a.runDetail?.counter, b.runDetail?.counter) ? Math.abs(x.own - y.own) : 'unknown';
  return undefined;
}

/** The earlier runs "Run in detail" compares with: the same template, the same weather gate, rested legs
 * and enough of them, without the easy run gate on legs or heart rate. */
export function similarRuns(subject: SessionLog, ctx: ComparisonContext): Comparison {
  const none = (reason: NotComparable): Comparison => ({ logs: [], reasons: [reason], verdict: 'unknown', enough: false });
  const own = subject.runDetail;
  if (!own) return none({ code: 'noDetail' });
  if (logSport(subject) !== 'running') return none({ code: 'otherKind' });
  const indoor = isIndoorLog(subject);
  const own0 = conditionVerdict(subject.detail?.conditions, []);
  if (!indoor && (own0 === 'windy' || own0 === 'rainy')) return { ...none({ code: own0 }), verdict: own0 };
  const events = ctx.events ?? fatigueEvents(ctx.legs);
  const cause = (log: SessionLog) => unrestedCause(log, ctx, events);
  const from = addDays(subject.completedDate, -WINDOW_DAYS * 2);
  const ownFeels = feelsLike(subject.detail?.conditions);
  const dropped = new Map<ReasonCode, { n: number; diffs: number[]; causes: LegCause[] }>();
  const drop = (code: ReasonCode, diff?: number, _metric?: Unavailable, why?: LegCause) => {
    const cur = dropped.get(code) ?? { n: 0, diffs: [] as number[], causes: [] as LegCause[] };
    cur.n += 1;
    if (why) cur.causes.push(why);
    if (diff !== undefined) cur.diffs.push(diff);
    dropped.set(code, cur);
  };
  const pool = ctx.logs
    .filter((l) => l.id !== subject.id && !ctx.excludedLogIds?.has(l.id) && l.completedDate >= from && l.completedAt < subject.completedAt && l.templateId === subject.templateId && logSport(l) === 'running')
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  const kept: Candidate[] = [];
  for (const log of pool) {
    const rd = log.runDetail;
    // A run without kilometres is no candidate and no reason worth telling.
    if (!rd || log.trim) continue;
    if (isIndoorLog(log) !== indoor) {
      drop(indoor ? 'outdoor' : 'treadmill');
      continue;
    }
    if ((Math.abs(rd.totalM - own.totalM) / own.totalM) * 100 > SIMILAR_DISTANCE_PCT) {
      drop('otherDistance');
      continue;
    }
    const climbDiff = indoor ? undefined : climbDifference(subject, log);
    // Climb that cannot be compared: no candidate and no reason, the app does not know if the route differed.
    if (climbDiff === 'unknown') continue;
    if (climbDiff !== undefined && climbDiff > SIMILAR_CLIMB_M_PER_KM) {
      drop('otherDistance');
      continue;
    }
    if (!ctx.chestStrap && !!log.detail?.quality.chestStrapSeen !== !!subject.detail?.quality.chestStrapSeen) {
      drop('heartRateSource');
      continue;
    }
    const theirFeels = feelsLike(log.detail?.conditions);
    if (ownFeels !== undefined && theirFeels !== undefined && Math.abs(ownFeels - theirFeels) > TEMP_TOO_DIFFERENT_C) {
      drop('temperature', ownFeels - theirFeels);
      continue;
    }
    const unrested = cause(log);
    if (unrested) {
      drop('legsTired', undefined, undefined, unrested);
      continue;
    }
    kept.push({ log, conditions: log.detail?.conditions });
  }
  const chosen = kept.slice(0, MAX_BASELINE);
  const enough = chosen.length >= MIN_BASELINE;
  const reasons: NotComparable[] = [];
  if (!enough) {
    for (const [code, v] of [...dropped.entries()].sort((a, b) => b[1].n - a[1].n)) {
      reasons.push({ code, count: v.n, ...causeOf(v.causes), ...diffOf(v.diffs) });
    }
    reasons.push({ code: 'tooFew', count: chosen.length });
  }
  return { logs: chosen.map((c) => c.log), reasons, verdict: conditionVerdict(subject.detail?.conditions, chosen.map((c) => c.conditions)), enough };
}

// Seconds per km of a whole training.
function paceOf(log: SessionLog): number | undefined {
  const d = log.detail;
  if (!d) return undefined;
  const dist = d.slices.reduce((n, s) => n + s.distanceM, 0);
  return dist > 0 ? (d.movingSec / dist) * 1000 : undefined;
}

function climbClassesOf(log: SessionLog, topic: InsightTopic): Set<number> {
  if (topic === 'climb') return climbClasses(log);
  const r = descentsOf(log.detail);
  return new Set(isUnavailable(r) ? [] : r.map((d) => Math.floor(d.gradientPct / 4) * 4));
}

// A climb or descent of the same gradient class (4% wide) and about the same pack (2 kg), since the cost
// per vertical metre depends on both (Minetti 2002).
function matchesTerrain(log: SessionLog, subject: SessionLog, topic: InsightTopic, subjectClasses: Set<number>): boolean {
  if (Math.abs(packKg(log) - packKg(subject)) > PACK_TOLERANCE_KG) return false;
  const theirs = climbClassesOf(log, topic);
  return [...subjectClasses].some((c) => theirs.has(c));
}
