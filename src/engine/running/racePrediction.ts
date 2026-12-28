// What a 5 km test says about a race: Riegel, T2 = T1 x (D2 / D1)^1.06, well calibrated from 5 km to the
// half marathon (Vickers and Vertosick 2016). A 5 km test varies 3 to 4% (Brazilian track study, n = 31),
// so closer tests are the same. Pure.

import type { SaidRaceTime } from './saidRaceTime';
import type { SessionLog } from '../../models/training';
import type { BestEffort } from '../../models/sessionMeasures';
import type { TestJudgment } from '../../models/testJudgment';
import { isStaleEffort, isUsableBestEffort, testTotals } from './bestEffort';
import { TEST_TEMPLATE_ID } from './raceBlock';
import { logSport } from '../history/sports';
import { idHasRole, idIsTestOrRace, type RoleCarrier } from '../planning/templateRoles';
import { median } from '../../utils/stats';
import { addDays } from '../../utils/dates';

const RIEGEL_EXPONENT = 1.06;
/** Beyond this Riegel underestimates the time (the marathon). */
export const RIEGEL_MAX_KM = 21.1;
export const TEST_NOISE = 0.035;
/** The distance of the test (tpl_test_run). */
export const TEST_DISTANCE_KM = 5;
/** A range, not one time: the test varies and Riegel adds error. */
export const PREDICTION_SPREAD = 0.025;

export function predictionRange(minutes: number): [number, number] {
  return [minutes * (1 - PREDICTION_SPREAD), minutes * (1 + PREDICTION_SPREAD)];
}

export function riegel(minutes: number, fromKm: number, toKm: number): number {
  return minutes * Math.pow(toKm / fromKm, RIEGEL_EXPONENT);
}

export interface TestResult {
  date: string;
  km: number;
  minutes: number;
  /** The log this result comes from. */
  logId?: string;
  /** 'effort': the fastest stretch from the series; 'whole' (also when absent): the whole log; 'said': the time you gave at the start. */
  basis?: 'effort' | 'whole' | 'said';
  wholeKm?: number;
  wholeMinutes?: number;
  /** Stops inside the fastest stretch, when left out. */
  stops?: number;
  stoppedSec?: number;
  /** Set on a test that waits (countedTests). 'runs': not faster than your own runs; 'fast': unlikely fast
   * for them (wrong distance, a bike ride). */
  doubt?: 'runs' | 'fast';
}

// The totals live in bestEffort.ts; the leg index reads them without the scheduler.
export { testTotals };

// The best effort as it may count: usable, accepted, read for the totals the log has now, log not cut.
function countingEffort(l: SessionLog): BestEffort | undefined {
  const { km, minutes } = testTotals(l);
  const b = l.bestEffort;
  if (l.trim || !isUsableBestEffort(b) || b.accepted !== true || b.km > km + 0.05 || isStaleEffort(b, km, minutes)) return undefined;
  return b;
}

/** Without such an effort, or when the log was cut or corrected, the whole log counts. */
export function testResults(logs: SessionLog[]): TestResult[] {
  return logs
    .filter((l) => l.templateId === TEST_TEMPLATE_ID)
    .flatMap((l): TestResult[] => {
      const { km, minutes } = testTotals(l);
      if (!(km >= 3 && minutes > 0)) return [];
      const effort = countingEffort(l);
      return [
        effort
          ? { date: l.completedDate, km: effort.km, minutes: effort.minutes, logId: l.id, basis: 'effort', wholeKm: km, wholeMinutes: minutes, ...(effort.stops ? { stops: effort.stops, stoppedSec: effort.stoppedSec } : {}) }
          : { date: l.completedDate, km, minutes, logId: l.id, basis: 'whole', wholeKm: km, wholeMinutes: minutes },
      ];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Minutes per km over 5 km, for comparing tests.
function testPacePerKm(t: TestResult): number {
  return riegel(t.minutes, t.km, 5) / 5;
}

// Same basis for both: a whole run against a best stretch would make a doubt.
function comparablePaces(a: TestResult, b: TestResult): [number, number] {
  if (a.basis === b.basis || !a.wholeKm || !a.wholeMinutes || !b.wholeKm || !b.wholeMinutes) return [testPacePerKm(a), testPacePerKm(b)];
  return [riegel(a.wholeMinutes, a.wholeKm, 5) / 5, riegel(b.wholeMinutes, b.wholeKm, 5) / 5];
}

/** Clearly slower than the one before it. */
export function isSlowerTest(t: TestResult, previous: TestResult | undefined): boolean {
  if (!previous) return false;
  const [now, before] = comparablePaces(t, previous);
  return now / before - 1 > TEST_NOISE;
}

// The window of runs a test is held against (as recentRunPace.ts).
const RUNS_BACK_DAYS = 90;
const RUNS_COUNTED = 3;
const RUN_MIN_KM = 3;
// Only tests from this date on, so an update never moves paces or watch workouts without an Akkoord.
const RUNS_DOUBT_FROM = '2026-12-04';

// Seconds per km per run that may serve as a yardstick. `steady` keeps only steady runs: walk-jog,
// interval, hill and trail runs say nothing about your running pace over the whole log.
const NOT_STEADY_ROLES = ['start_only', 'hard_run', 'blocks', 'hills', 'hard_load'] as const;
// This much climb per km makes a trail or hill run; a flat run stays under 10.
const TRAIL_CLIMB_M_PER_KM = 20;

function isSteadyRun(l: SessionLog, templates?: Iterable<RoleCarrier>): boolean {
  // Own templates carry their roles in `templates`.
  if (NOT_STEADY_ROLES.some((r) => idHasRole(l.templateId, r, templates))) return false;
  const gain = (l.cardioData ?? l.outdoorData)?.elevationGainM ?? 0;
  const { km } = testTotals(l);
  return !(km > 0 && gain / km >= TRAIL_CLIMB_M_PER_KM);
}

function yardstickRuns(logs: SessionLog[], steady = false, templates?: Iterable<RoleCarrier>): { date: string; pace: number }[] {
  return logs
    .filter((l) => logSport(l) === 'running' && !idIsTestOrRace(l.templateId) && (!steady || isSteadyRun(l, templates)))
    .flatMap((l) => {
      const { km, minutes } = testTotals(l);
      return km >= RUN_MIN_KM && minutes > 0 ? [{ date: l.completedDate, pace: (minutes * 60) / km }] : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

// A test not faster than the middle of your own runs: a full 5 km sits near 95% of VDOT and an easy run at
// 59 to 74% (Daniels), so not faster means no full effort or a wrong time or distance.
function isSlowerThanRuns(t: TestResult, runs: { date: string; pace: number }[]): boolean {
  const since = addDays(t.date, -RUNS_BACK_DAYS);
  const paces = runs.filter((r) => r.date < t.date && r.date >= since).slice(0, RUNS_COUNTED).map((r) => r.pace);
  // With fewer than three runs one odd run would decide alone.
  if (paces.length < RUNS_COUNTED) return false;
  return testPacePerKm(t) * 60 >= median(paces);
}

/** The other side: a test unlikely fast. Against an easy run at most 0.95 / 0.59 = 1.61 times as fast (pace
 * 0.62); against the fastest steady run stricter, so 0.6. Fewer than three steady runs: no check. */
export const FAST_TEST_PACE_RATIO = 0.6;
function isFasterThanRuns(t: TestResult, steadyRuns: { date: string; pace: number }[]): boolean {
  const since = addDays(t.date, -RUNS_BACK_DAYS);
  const paces = steadyRuns.filter((r) => r.date < t.date && r.date >= since).slice(0, RUNS_COUNTED).map((r) => r.pace);
  if (paces.length < RUNS_COUNTED) return false;
  return testPacePerKm(t) * 60 < Math.min(...paces) * FAST_TEST_PACE_RATIO;
}

export interface TestJudgmentOptions {
  judgments?: TestJudgment[];
  /** Setting "Twijfeltest eerst vragen" (AppSettings.askDoubtTest, default on). A test marked "Telt niet mee"
   * is left out either way. */
  ask?: boolean;
  /** Your own templates, so they drop out of the yardstick too. */
  templates?: Iterable<RoleCarrier>;
  /** The time you gave at the start. Only the paces and the expected time read it (testsOrSaid), never the tests. */
  said?: SaidRaceTime;
}

export interface CountedTests {
  /** Oldest first. */
  tests: TestResult[];
  /** The newest slower test that waits for an answer. */
  pending?: TestResult;
  /** Every test held back, oldest first. */
  waiting: TestResult[];
  /** Marked "Telt niet mee". */
  ignored: TestResult[];
}

export function countedTests(logs: SessionLog[], options: TestJudgmentOptions = {}): CountedTests {
  const verdict = new Map((options.judgments ?? []).map((j) => [j.logId, j.verdict]));
  const ask = options.ask !== false;
  const tests: TestResult[] = [];
  const ignored: TestResult[] = [];
  const waiting: TestResult[] = [];
  let pending: TestResult | undefined;
  const runs = ask ? yardstickRuns(logs) : [];
  const steadyRuns = ask ? yardstickRuns(logs, true, options.templates) : [];
  for (const t of testResults(logs)) {
    const v = t.logId ? verdict.get(t.logId) : undefined;
    if (v === 'ignore') {
      ignored.push(t);
      continue;
    }
    if (ask && v !== 'counts' && isSlowerTest(t, tests.at(-1))) {
      pending = t;
      waiting.push(t);
      continue;
    }
    const doubt = ask && v !== 'counts' && t.date >= RUNS_DOUBT_FROM ? (isSlowerThanRuns(t, runs) ? 'runs' : isFasterThanRuns(t, steadyRuns) ? 'fast' : undefined) : undefined;
    if (doubt) {
      const held: TestResult = { ...t, doubt };
      pending = held;
      waiting.push(held);
      continue;
    }
    pending = undefined;
    tests.push(t);
  }
  return { tests, pending, waiting, ignored };
}

export interface RacePrediction {
  latest: TestResult;
  predictedMinutes?: number; // Undefined beyond RIEGEL_MAX_KM.
  // Against the test before, as a share; negative is faster. Undefined with one test; below TEST_NOISE is
  // the normal spread.
  change?: number;
}

export function predictRace(logs: SessionLog[], raceKm: number, options?: TestJudgmentOptions): RacePrediction | undefined {
  const tests = options ? countedTests(logs, options).tests : testResults(logs);
  const latest = tests.at(-1);
  if (!latest) return undefined;
  const prev = tests.at(-2);
  return {
    latest,
    predictedMinutes: raceKm <= RIEGEL_MAX_KM ? riegel(latest.minutes, latest.km, raceKm) : undefined,
    change: prev ? (([a, b]) => a / b - 1)(comparablePaces(latest, prev)) : undefined,
  };
}

export function formatRaceTime(minutes: number): string {
  const total = Math.round(minutes * 60);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}
