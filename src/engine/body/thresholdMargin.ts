// How sure the threshold heart rate is. The margin rests on the best measurement that agrees with the number: it grows
// with the months and after a long stop or illness, and a counted test makes it smaller. It never changes the number, it
// only says when a test is worth it (engine/today/adviceTestDue.ts). All spreads are in beats and are our own estimates.

import type { AnchorEntry } from '../../models/heartAnchor';
import type { IllnessEpisode } from '../../models/illness';
import type { SessionLog } from '../../models/training';
import { logSport } from '../history/sports';
import { isStaleRunDetail, isUsableRunDetail } from '../running/detail/buildRunDetail';
import { countedTests, testTotals, type TestJudgmentOptions } from '../running/racePrediction';
import { idIsTestOrRace } from '../planning/templateRoles';
import { daysBetween } from '../../utils/dates';
import { currentAnchor, type AnchorSettings } from './heartAnchors';
import { combinedLthr, LTHR_FACTOR, type CombinedLthr, type LthrFactorChoice, type NoStrapChoice } from './thresholdEstimate';
import { MIN_LTHR_CHANGE, thresholdEstimates } from './zoneUpdate';

const MARGIN_RULES = {
  // One test, two and three together; a value from a lab.
  tests: [3.5, 2.5, 2.4],
  lab: 3.5,
  wrist: 8,
  typed: 6,
  // A race flat out.
  race: 4.5,
  // An estimate of a watch or another source.
  watch: 8,
  // Added to the square of the spread.
  perMonth: 1,
  stop: 16,
  illness: 9,
  // A stop or illness counts when it lasts longer than this many days.
  stopDays: 28,
  illnessDays: 7,
  // The real threshold lies within 1.28 times the spread in about four out of five cases.
  shown: 1.28,
  // From more than this many beats either way a test is worth it.
  wide: 5,
  // A fresh race is already wider than a test, and needs no test at once.
  wideAfterRace: 6,
  // A solid stretch of an ordinary run: this long, over before drift starts, not in the heat.
  floorSec: 20 * 60,
  floorEndSec: 45 * 60,
  floorMaxC: 25,
  // Two such runs within this many days say that the threshold may be higher.
  floorDays: 28,
} as const;

/** How long two hard ordinary runs may lie apart. */
export const RUNS_WINDOW_DAYS = MARGIN_RULES.floorDays;

const MONTH_DAYS = 365.25 / 12;

export interface TrainingBreak {
  kind: 'stop' | 'illness';
  from: string;
  /** The first day back; absent while it lasts. */
  end?: string;
}

/**
 * Long stops without a run and long illnesses, oldest first. With `since` only what lies after that day counts, also of a
 * break that began before it. An illness inside such a stop is the same break.
 */
export function trainingBreaks(logs: readonly SessionLog[], episodes: readonly IllnessEpisode[] | undefined, today: string, since = ''): TrainingBreak[] {
  return breaksOf(runDays(logs, today), episodes, today, since);
}

const runDays = (logs: readonly SessionLog[], today: string): string[] =>
  [...new Set(logs.filter((l) => l.completedDate <= today && logSport(l) === 'running').map((l) => l.completedDate))].sort();

function breaksOf(runs: readonly string[], episodes: readonly IllnessEpisode[] | undefined, today: string, since: string): TrainingBreak[] {
  const lasts = (from: string, end: string | undefined, days: number) => daysBetween(from > since ? from : since, end ?? today) > days;
  const stops = runs.flatMap((from, i): TrainingBreak[] => {
    const end = runs[i + 1];
    return lasts(from, end, MARGIN_RULES.stopDays) ? [{ kind: 'stop', from, ...(end ? { end } : {}) }] : [];
  });
  const ill = (episodes ?? [])
    .filter((e) => e.startDate <= today && lasts(e.startDate, e.endDate, MARGIN_RULES.illnessDays))
    .map((e): TrainingBreak => ({ kind: 'illness', from: e.startDate, ...(e.endDate ? { end: e.endDate } : {}) }))
    .filter((e) => !stops.some((s) => e.from < (s.end ?? '9999') && (e.end ?? '9999') > s.from));
  return [...stops, ...ill].sort((x, y) => x.from.localeCompare(y.from));
}

interface Measurement {
  spread: number;
  /** Absent: the day is unknown, so nothing can be said about what came after it. */
  on?: string;
}

type BreaksSince = (day: string) => TrainingBreak[];

function varianceNow(m: Measurement, breaksSince: BreaksSince, today: string): number {
  if (!m.on) return m.spread ** 2;
  const months = Math.max(0, daysBetween(m.on, today)) / MONTH_DAYS;
  return m.spread ** 2 + months * MARGIN_RULES.perMonth + breaksSince(m.on).reduce((sum, b) => sum + MARGIN_RULES[b.kind], 0);
}

const newest = (c: CombinedLthr): string => c.used[c.used.length - 1].date;
const spreadOf = (c: CombinedLthr): number => (c.used.some((e) => e.strap === 'wrist') ? MARGIN_RULES.wrist : MARGIN_RULES.tests[c.used.length - 1]);

export interface MarginInput {
  settings: AnchorSettings & { illnessEpisodes?: IllnessEpisode[]; lthrFactor?: LthrFactorChoice; noStrapTest?: NoStrapChoice; strapWorn?: string[] };
  logs: SessionLog[];
  options: TestJudgmentOptions;
  today: string;
}

export interface ThresholdMargin {
  value: number;
  low: number;
  high: number;
  /** Beats either way, whole and rounded up. */
  margin: number;
  /** More than `MARGIN_RULES.wide`. */
  wide: boolean;
  /** The day the number was measured or filled in, when known. */
  since?: string;
  /** It rests on a test, a race or a lab, or on tests that agree with it. Without that the number is a rough guess. */
  sound: boolean;
  lab: boolean;
  /**
   * A new test can make you surer: there is none yet, or your last one measured the threshold with a strap and agrees.
   * One that points elsewhere already had its say. After two hard ordinary runs, which only prove "at least", it helps too.
   */
  testHelps: boolean;
}

/** Undefined without a threshold. */
export function thresholdMargin({ settings, logs, options, today }: MarginInput): ThresholdMargin | undefined {
  const value = settings.heartRate?.lthr;
  if (value === undefined) return undefined;
  const entry = currentAnchor(settings, 'lthr');
  // Read from the kilometres, without the stream of each test: enough to say whether the tests agree with the number.
  const all = thresholdEstimates(logs, countedTests(logs, options).tests.filter((t) => t.date <= today), { factor: settings.lthrFactor, noStrap: settings.noStrapTest, strapWorn: settings.strapWorn });
  const tests = all.filter((e) => e.ok);
  const own = (e: AnchorEntry | undefined): Measurement => {
    if (!e || e.baseline) return { spread: MARGIN_RULES.typed };
    const on = e.measuredOn ?? e.changedOn;
    if (e.source === 'labtest') return { spread: MARGIN_RULES.lab, on };
    if (e.source === 'zelf') return { spread: MARGIN_RULES.typed, on };
    if (e.source === 'wedstrijd') return { spread: MARGIN_RULES.race, on };
    if (e.source !== 'testloop') return { spread: MARGIN_RULES.watch, on };
    // Accepted from a test at the wrist: that stays so when tests without a strap no longer count.
    if (all.some((t) => !t.ok && t.date === on && (t.reason === 'noStrap' || t.reason === 'strapLost'))) return { spread: MARGIN_RULES.wrist, on };
    const then = combinedLthr(tests, on);
    return { spread: then && newest(then) === on ? spreadOf(then) : MARGIN_RULES.tests[0], on };
  };
  // Tests that agree with the number make it surer, whatever its origin. Every moment at which they agreed counts, with
  // and without the ones at the wrist, so that a later test does not make the margin wider. Tests that point elsewhere
  // say nothing here: those give a proposal for another number (zoneUpdate.ts).
  const strapped = tests.filter((e) => e.strap !== 'wrist');
  const agreeing = [tests, strapped].flatMap((set) => set.flatMap((e): Measurement[] => {
    const c = combinedLthr(set, e.date);
    return c && Math.abs(c.lthr - value) < MIN_LTHR_CHANGE ? [{ spread: spreadOf(c), on: newest(c) }] : [];
  }));
  const runs = runDays(logs, today);
  const breaksSince: BreaksSince = (day) => breaksOf(runs, settings.illnessEpisodes, today, day);
  const variance = Math.min(...[own(entry), ...agreeing].map((m) => varianceNow(m, breaksSince, today)));
  const margin = Math.ceil(MARGIN_RULES.shown * Math.sqrt(variance));
  const wide = margin > (entry?.source === 'wedstrijd' ? MARGIN_RULES.wideAfterRace : MARGIN_RULES.wide);
  const last = all.at(-1);
  const lately = last && combinedLthr(strapped, last.date);
  return {
    value, low: value - margin, high: value + margin, margin, wide, sound: agreeing.length > 0 || entry?.source === 'testloop' || entry?.source === 'wedstrijd' || entry?.source === 'labtest', lab: entry?.source === 'labtest', ...(entry && !entry.baseline ? { since: entry.measuredOn ?? entry.changedOn } : {}),
    testHelps: entry?.source === 'eigen logs' || !last || (last.ok && last.strap !== 'wrist' && !!lately && Math.abs(lately.lthr - value) < MIN_LTHR_CHANGE),
  };
}

/**
 * The lowest threshold that fits an ordinary run: the highest average heart rate over a flat stretch of at least 20
 * minutes without a pause, times the factor of a test. Half an hour flat out cannot come out lower. Only with a strap,
 * before minute 45 and with a known temperature that is not hot, because drift and heat push the heart rate up by themselves.
 */
export function runFloor(log: SessionLog, factor: LthrFactorChoice = 'careful'): number | undefined {
  const rd = log.runDetail;
  const { km, minutes } = testTotals(log);
  const conditions = log.detail?.conditions;
  const warm = conditions?.feelsC ?? conditions?.tempC;
  if (log.trim || logSport(log) !== 'running' || !isUsableRunDetail(rd) || isStaleRunDetail(rd, km, minutes)) return undefined;
  if (log.detail?.quality?.chestStrapSeen !== true || warm === undefined || warm >= MARGIN_RULES.floorMaxC) return undefined;
  let best: number | undefined;
  let before = 0;
  for (let i = 0; i < rd.kms.length; i++) {
    let sec = 0;
    let beats = 0;
    for (const k of rd.kms.slice(i)) {
      // A pace for the slope is only there with 10 metres of climb or descent in the kilometre.
      if (!k.hrAvg || k.pauseSec || k.gapSecKm !== undefined) break;
      sec += k.sec;
      beats += k.hrAvg * k.sec;
      if (before + sec > MARGIN_RULES.floorEndSec) break;
      if (sec < MARGIN_RULES.floorSec) continue;
      best = Math.max(best ?? 0, beats / sec);
      break;
    }
    before += rd.kms[i].sec + (rd.kms[i].pauseSec ?? 0);
  }
  return best === undefined ? undefined : Math.round(best * LTHR_FACTOR[factor]);
}

/** The days since `after` on which an ordinary run went clearly above the threshold. Two of them are worth a test. */
export function runsAboveThreshold({ settings, logs, options, today }: MarginInput, after?: string): string[] {
  const value = settings.heartRate?.lthr;
  if (value === undefined) return [];
  const templates = new Map([...(options.templates ?? [])].map((t) => [t.id, t]));
  const days = logs
    .filter((l) => l.completedDate <= today && daysBetween(l.completedDate, today) <= MARGIN_RULES.floorDays && (!after || l.completedDate > after) && !idIsTestOrRace(l.templateId, templates))
    .filter((l) => (runFloor(l, settings.lthrFactor) ?? 0) >= value + MIN_LTHR_CHANGE)
    .map((l) => l.completedDate);
  return [...new Set(days)].sort();
}
