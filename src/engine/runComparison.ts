// ASCEND: which earlier trainings a run or tocht may be compared with.
//
// A difference is only a difference when the two trainings differed in nothing
// but what you want to know. So this is mostly a list of exclusions
// (docs/onderzoek/Loopgegevens en vooruitgang.md, hoofdstuk 2): the same kind,
// outdoors, a flat steady block, the same heart rate zone, about the same
// weather, rested legs, the same source of the heart rate, and enough of them.
// What does not pass is left out, and when too little is left the answer says why
// in plain words ("niet te vergelijken") instead of guessing. The reference is the
// middle value (median), so one odd day does not weigh.
//
// It only chooses and judges the material. What a difference is worth is for
// engine/runInsight.ts. Pure: no React, no IndexedDB.

import type { SessionLog, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import type { DetailConditions } from '../models/activityDetail';
import { sameCounter } from './elevation';
import { watchClimbTrusted } from './runClimb';
import { logSport, isIndoorLog } from './sports';
import { plannedRpeTop, EASY_RPE_TOP } from './coach';
import { zoneBpm, type HeartRateSettings } from './heartRateZones';
import { FATIGUE_THRESHOLDS, fatigueEvents, legFatigueOn, type FatigueEvent, type LegFatigueInputs } from './legFatigue';
import { isLegHeavyTemplate } from './scheduler';
import {
  LONG_RUN_EFFICIENCY_WINDOW_SEC,
  EFFICIENCY_BLOCK,
  climbsOf,
  descentsOf,
  driftOf,
  efficiencyOf,
  formOf,
  isUnavailable,
  type BlockOptions,
  type ClimbFact,
  type Unavailable,
} from './runMetrics';
import { addDays } from '../utils/dates';
import { median } from '../utils/stats';
export { median };

export type InsightTopic = 'efficiency' | 'drift' | 'climb' | 'descent' | 'form';

export interface ComparisonContext {
  // All logs: the history to choose from.
  logs: SessionLog[];
  templates: SessionTemplate[];
  program: Program | null | undefined;
  hr: HeartRateSettings | undefined;
  // For the leg index (engine/legFatigue.ts).
  legs: LegFatigueInputs;
  // "Mijn hartslag komt van de borstband". On: the heart rate always came from
  // the same source. Off: only trainings with the same sign of a strap are
  // compared (the ground contact balance only comes from a strap or a pod).
  chestStrap: boolean;
  // Trainings you set to "Niet meetellen voor hartslag" (engine/influence.ts): they are
  // never a comparison for a later one. Everything else about them counts as before.
  excludedLogIds?: ReadonlySet<string>;
  // The leg fatigue events when the caller already has them, so a list of many
  // trainings does not work them out again for each one.
  events?: FatigueEvent[];
}

// --- the numbers of the gate (own assumptions, to be tuned on own data) ---------------------

export const WINDOW_DAYS = 42;
export const MIN_BASELINE = 3;
export const MAX_BASELINE = 5;
// Feels-like temperature: under 4 degrees apart is the same weather, 4 to 8 can
// explain a difference, over 8 is another day (one small study: about one beat
// per degree).
export const TEMP_SAME_C = 4;
const TEMP_TOO_DIFFERENT_C = 8;
const WIND_MEAN_KMH = 25;
const WIND_GUST_KMH = 40;
const RAIN_MM = 5;
const FORM_PACE_TOLERANCE_PCT = 6;
const PACK_TOLERANCE_KG = 2;
// Without zones of the owner's own: another heart rate than this many beats
// from the one of the subject is no same zone.
const ZONE_FALLBACK_BPM = 10;

type ReasonCode =
  | 'noDetail'
  | 'treadmill'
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

export interface NotComparable {
  code: ReasonCode;
  // How many earlier trainings fell out on this, or were found (tooFew).
  count?: number;
  // For legsTired: what kept the legs from being rested (docs/beslissingen/2026-12-02-vergelijken-na-lange-duurloop.md).
  cause?: LegCause;
  // Warmer (plus) or colder (minus) than the earlier ones, in degrees.
  diffC?: number;
  metric?: Unavailable;
}

export type LegCause = 'legDay' | 'descent' | 'index' | 'pain';

export type ConditionVerdict = 'same' | 'explains-worse' | 'explains-better' | 'too-different' | 'windy' | 'rainy' | 'unknown';

export interface Comparison {
  // Newest first, at most five.
  logs: SessionLog[];
  // Why there is no comparison, or why trainings fell out; empty when enough remain.
  reasons: NotComparable[];
  // What the weather says about a difference with the logs that remain.
  verdict: ConditionVerdict;
  // At least three.
  enough: boolean;
  // The heart rate the paces are converted to (efficiency).
  referenceHr?: number;
}

// --- small helpers -------------------------------------------------------------------------------------

// The middle of the latest few values (newest first), when there are enough.
export function baselineOf(values: number[], min = MIN_BASELINE, max = MAX_BASELINE): { median: number; n: number } | undefined {
  const used = values.filter((v) => Number.isFinite(v)).slice(0, max);
  return used.length >= min ? { median: median(used), n: used.length } : undefined;
}

const feelsLike = (c: DetailConditions | undefined): number | undefined => (c ? (c.feelsC ?? c.tempC) : undefined);

// What the weather says about a difference between this training and the
// earlier ones. Wind and heavy rain decide the pace themselves: no judgement.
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

// Does this training count as an easy one (planned at most RPE 4, as aerobicTrend does)?
export function isEasyPlanned(log: SessionLog, ctx: Pick<ComparisonContext, 'templates' | 'program'>): boolean {
  const template = ctx.templates.find((t) => t.id === log.templateId);
  if (!template) return false;
  const top = plannedRpeTop(template, log.completedDate, ctx.program);
  return top !== undefined && top <= EASY_RPE_TOP;
}

const packKg = (log: SessionLog) => log.outdoorData?.backpackWeightKg ?? 0;

// Heavy legs in the two days before: a leg-heavy session or a day with a lot of descent. Without
// rested legs you measure the legs, not the heart (Bontemps 2020: after downhill running the oxygen
// cost at the same speed is 4 to 7 percent higher for up to three days). A long flat run is not on
// the list: the study is about downhill running only, and the leg index and pain gate below still
// catch what a long run did to the legs (I-267).
function hardLegsCause(log: SessionLog, ctx: Pick<ComparisonContext, 'logs' | 'templates'>): LegCause | undefined {
  const from = addDays(log.completedDate, -2);
  let cause: LegCause | undefined;
  for (const other of ctx.logs) {
    if (other.id === log.id || other.completedDate < from || other.completedDate > log.completedDate) continue;
    if (other.completedDate === log.completedDate && other.completedAt >= log.completedAt) continue;
    const template = ctx.templates.find((t) => t.id === other.templateId);
    if (template && isLegHeavyTemplate(template)) return 'legDay';
    const data = other.cardioData ?? other.outdoorData;
    if ((data?.elevationLossM ?? 0) >= 300) cause = 'descent';
  }
  return cause;
}

// What keeps the legs of this day from being rested, or undefined when they are.
function unrestedCause(log: SessionLog, ctx: Pick<ComparisonContext, 'logs' | 'templates' | 'legs'>, events: FatigueEvent[]): LegCause | undefined {
  const hard = hardLegsCause(log, ctx);
  if (hard) return hard;
  const r = legFatigueOn(log.completedDate, ctx.legs, events);
  if (r.index > FATIGUE_THRESHOLDS.test.fresh) return 'index';
  return r.painRecent ? 'pain' : undefined;
}

// The cause most of the dropped trainings had, for the sentence.
function causeOf(causes: LegCause[]): { cause?: LegCause } {
  if (causes.length === 0) return {};
  const count = (c: LegCause) => causes.filter((x) => x === c).length;
  return { cause: [...new Set(causes)].sort((a, b) => count(b) - count(a))[0]! };
}

// --- the gate -------------------------------------------------------------------------------------------------

interface Candidate {
  log: SessionLog;
  // Feels-like of its conditions, when known.
  conditions?: DetailConditions;
}

export function windowOf(topic: InsightTopic, movingSec: number): BlockOptions {
  // A long run is read on its first 40 minutes when those were flat.
  if (topic === 'efficiency' && movingSec >= 60 * 60) return { ...EFFICIENCY_BLOCK, untilSec: LONG_RUN_EFFICIENCY_WINDOW_SEC };
  return EFFICIENCY_BLOCK;
}

function referenceHrOf(hr: HeartRateSettings | undefined, subjectBlockHr?: number): number | undefined {
  const band = zoneBpm(2, hr);
  if (band) return Math.round((band[0] + band[1]) / 2);
  return subjectBlockHr !== undefined ? Math.round(subjectBlockHr) : undefined;
}

// The metric of one training for a topic, or why there is none. Used by the gate
// for the subject and for every earlier training.
function checkMetric(log: SessionLog, topic: InsightTopic, ctx: ComparisonContext, referenceHr: number | undefined, subjectHr: number | undefined): Unavailable | undefined {
  const detail = log.detail;
  const zone = zoneBpm(2, ctx.hr);
  switch (topic) {
    case 'efficiency': {
      if (referenceHr === undefined) return 'noHeartRate';
      const r = efficiencyOf(detail, referenceHr, zone, windowOf(topic, detail?.movingSec ?? 0));
      if (isUnavailable(r)) return r.unavailable;
      // Without zones of his own: the same heart rate as the subject.
      if (!zone && subjectHr !== undefined && Math.abs(r.blockHeartRate - subjectHr) > ZONE_FALLBACK_BPM) return 'outsideZone';
      return undefined;
    }
    case 'drift': {
      const r = driftOf(detail);
      return isUnavailable(r) ? r.unavailable : undefined;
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

export function comparableLogs(subject: SessionLog, topic: InsightTopic, ctx: ComparisonContext): Comparison {
  const none = (reason: NotComparable): Comparison => ({ logs: [], reasons: [reason], verdict: 'unknown', enough: false });
  if (!subject.detail) return none({ code: 'noDetail' });
  if (isIndoorLog(subject)) return none({ code: 'treadmill' });
  if (!sportsOf(topic).includes(logSport(subject))) return none({ code: 'otherKind' });

  // The subject itself: a steady block, zone, stretches, form.
  const subjectBlock = topic === 'efficiency' ? efficiencyOf(subject.detail, 1, undefined, windowOf(topic, subject.detail.movingSec)) : undefined;
  const subjectHr = subjectBlock && !isUnavailable(subjectBlock) ? subjectBlock.blockHeartRate : undefined;
  const referenceHr = referenceHrOf(ctx.hr, subjectHr);
  const own = checkMetric(subject, topic, ctx, referenceHr, subjectHr);
  if (own) return { ...none({ code: 'unavailableMetric', metric: own }), referenceHr };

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
  const dropped = new Map<ReasonCode, { n: number; diffs: number[]; causes: LegCause[]; metric?: Unavailable }>();
  const drop = (code: ReasonCode, diff?: number, metric?: Unavailable, why?: LegCause) => {
    const cur = dropped.get(code) ?? { n: 0, diffs: [] as number[], causes: [] as LegCause[], metric };
    cur.n += 1;
    if (why) cur.causes.push(why);
    if (diff !== undefined) cur.diffs.push(diff);
    dropped.set(code, cur);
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
      drop('unavailableMetric', undefined, bad);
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
      drop('temperature', ownFeels - theirFeels);
      continue;
    }
    const unrested = cause(log);
    if (unrested) {
      drop('legsTired', undefined, undefined, unrested);
      continue;
    }
    kept.push({ log, conditions: log.detail.conditions });
  }

  const chosen = kept.slice(0, MAX_BASELINE);
  const enough = chosen.length >= MIN_BASELINE;
  const verdict = conditionVerdict(subject.detail.conditions, chosen.map((c) => c.conditions));
  const reasons: NotComparable[] = [];
  if (!enough) {
    for (const [code, v] of [...dropped.entries()].sort((a, b) => b[1].n - a[1].n)) {
      reasons.push({
        code,
        count: v.n,
        ...causeOf(v.causes),
        ...(v.diffs.length > 0 ? { diffC: Math.round(median(v.diffs)) } : {}),
        ...(v.metric ? { metric: v.metric } : {}),
      });
    }
    reasons.push({ code: 'tooFew', count: chosen.length });
  }
  return { logs: chosen.map((c) => c.log), reasons, verdict, enough, referenceHr };
}

// --- runs like this one, for "Run in detail" ------------------------------------------------------------

// A run is like this one with about the same distance and climb (own assumption: 15 percent
// and 5 metres per kilometre), the same kind of training, outdoors, with kilometres stored.
const SIMILAR_DISTANCE_PCT = 15;
const SIMILAR_CLIMB_M_PER_KM = 5;

// Of het getal van het horloge te geloven is: engine/runClimb.ts#watchClimbTrusted, dezelfde regel
// als het ene getal van een loop (I-77).

// Stijging per km van een log, op twee manieren. `watch` is het getal van het horloge op het log,
// alleen als het te geloven is: dat verandert niet met de teller. `own` is de eigen optelling van
// de bewaarde kilometers, geteld zoals `runDetail.counter` zegt; die is bij logs van
// voor 12 november 2026 lager dan bij latere (besluit 2026-11-12-hoogtemeters-stap-1.md).
const climbPerKm = (log: SessionLog): { watch?: number; own?: number } => {
  const rd = log.runDetail;
  if (!rd || rd.totalM <= 0) return {};
  const km = rd.totalM / 1000;
  const reported = (log.cardioData ?? log.outdoorData)?.elevationGainM;
  return {
    ...(watchClimbTrusted(log, reported) ? { watch: reported / km } : {}),
    ...(rd.kms.some((k) => k.gainM !== undefined) ? { own: rd.kms.reduce((n, k) => n + (k.gainM ?? 0), 0) / km } : {}),
  };
};

// Het verschil in stijging per km tussen twee logs. Op het getal van het horloge als dat op beide
// te geloven is, zodat een oud en een nieuw log van dezelfde route gelijk tellen. Anders op de
// eigen optelling van beide, maar alleen als ze met dezelfde teller geteld zijn. Hebben beide een
// eigen telling en is er toch geen gelijke maat, dan is het antwoord 'unknown': de stijging is er
// wel maar valt niet te vergelijken. Zonder hoogte op een van beide valt er niets te zeggen.
function climbDifference(a: SessionLog, b: SessionLog): number | 'unknown' | undefined {
  const x = climbPerKm(a);
  const y = climbPerKm(b);
  if (x.watch !== undefined && y.watch !== undefined) return Math.abs(x.watch - y.watch);
  if (x.own !== undefined && y.own !== undefined) return sameCounter(a.runDetail?.counter, b.runDetail?.counter) ? Math.abs(x.own - y.own) : 'unknown';
  return undefined;
}

// The earlier runs "Run in detail" compares with: the same template (so a test with tests,
// a long run with long runs), not the leg or heart rate gate of an easy run, but the same
// weather gate, rested legs and enough of them. The reasons use the same words.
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
    // A run without kilometres is no candidate; it is not a reason worth telling either.
    if (!rd || log.trim) continue;
    if (isIndoorLog(log) !== indoor) {
      drop('treadmill');
      continue;
    }
    if ((Math.abs(rd.totalM - own.totalM) / own.totalM) * 100 > SIMILAR_DISTANCE_PCT) {
      drop('otherDistance');
      continue;
    }
    const climbDiff = indoor ? undefined : climbDifference(subject, log);
    // Stijging die niet te vergelijken is (een oude tegen een nieuwe telling, zonder betrouwbaar
    // horlogegetal): geen kandidaat, en ook geen reden om te noemen, want of de route anders was
    // weet de app niet.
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
      reasons.push({ code, count: v.n, ...causeOf(v.causes), ...(v.diffs.length > 0 ? { diffC: Math.round(median(v.diffs)) } : {}) });
    }
    reasons.push({ code: 'tooFew', count: chosen.length });
  }
  return { logs: chosen.map((c) => c.log), reasons, verdict: conditionVerdict(subject.detail?.conditions, chosen.map((c) => c.conditions)), enough };
}

// The pace of a whole training, seconds per kilometre.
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

// A climb or descent of the same gradient class (four percent wide) and about
// the same pack (plus or minus 2 kg), because the cost per vertical metre
// depends on both (Minetti 2002).
function matchesTerrain(log: SessionLog, subject: SessionLog, topic: InsightTopic, subjectClasses: Set<number>): boolean {
  if (Math.abs(packKg(log) - packKg(subject)) > PACK_TOLERANCE_KG) return false;
  const theirs = climbClassesOf(log, topic);
  return [...subjectClasses].some((c) => theirs.has(c));
}
