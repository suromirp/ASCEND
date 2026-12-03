// ASCEND — what a 5 km test says about your race.
//
// Riegel's formula, T2 = T1 x (D2 / D1)^1.06: in 2,303 recreational runners
// it was well calibrated from 5 km up to the half marathon, and only went
// wrong for the marathon (Vickers & Vertosick 2016, BMC Sports Sci Med
// Rehabil). A 5 km test itself varies about 3 to 4% from one time to the
// next in recreational runners (Brazilian track study, n = 31), so two
// tests closer than that are "the same". Both in docs/onderzoek,
// Tussendoel hardloopwedstrijd.
//
// Pure: no React, no IndexedDB.

import type { BestEffort, SessionLog } from '../models/training';
import type { TestJudgment } from '../models/testJudgment';
import { isStaleEffort, isUsableBestEffort, testTotals } from './bestEffort';
import { TEST_TEMPLATE_ID } from './raceBlock';
import { logSport } from './sports';
import { idHasRole, idIsTestOrRace, type RoleCarrier } from './templateRoles';
import { middlePace } from './recentRunPace';
import { addDays } from '../utils/dates';

const RIEGEL_EXPONENT = 1.06;
// Beyond this, Riegel underestimates the time (the marathon).
export const RIEGEL_MAX_KM = 21.1;
export const TEST_NOISE = 0.035;
// The distance of the test (tpl_test_run).
export const TEST_DISTANCE_KM = 5;
// The prediction as a range, not one time: a test itself varies 1 to 3.5%
// and Riegel adds its own error (docs/onderzoek, Trainingsvormen en
// varianten: about 2 to 3% either way).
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
  // The log this result comes from: what a debrief or a proposal after the
  // test hangs on.
  logId?: string;
  // What the result is made of: the fastest unbroken stretch of the test distance
  // read from the watch's series ('effort'), or the whole log ('whole', also when
  // absent). The totals of the log are kept in wholeKm and wholeMinutes.
  basis?: 'effort' | 'whole';
  wholeKm?: number;
  wholeMinutes?: number;
  // Stops inside the fastest stretch, when it was read with stops left out (basis 'effort').
  stops?: number;
  stoppedSec?: number;
  // Set on a test that waits because it was not faster than your own runs (countedTests).
  // 'runs': not faster than your own runs; 'fast': unlikely fast for them (wrong distance, a bike ride).
  doubt?: 'runs' | 'fast';
}

// The totals of a test log live in bestEffort.ts (the leg index reads them too, without the scheduler).
export { testTotals };

// The best effort of a log as it may count: usable, accepted (see BestEffort.accepted), read for
// the totals the log has now, and the log not cut. Undefined otherwise: the whole log counts.
function countingEffort(l: SessionLog): BestEffort | undefined {
  const { km, minutes } = testTotals(l);
  const b = l.bestEffort;
  if (l.trim || !isUsableBestEffort(b) || b.accepted !== true || b.km > km + 0.05 || isStaleEffort(b, km, minutes)) return undefined;
  return b;
}

// One result per test log. A log whose best effort has been accepted (engine/bestEffort.ts) counts
// with that stretch; without one, or when the log was cut or corrected afterwards, the whole log counts.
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

// Minutes per km over 5 km, the way two tests are compared.
function testPacePerKm(t: TestResult): number {
  return riegel(t.minutes, t.km, 5) / 5;
}

// Two tests are compared on the same basis: when one counts with its best stretch and the other
// with the whole run, both are read as the whole run, so a different basis never makes a doubt.
function comparablePaces(a: TestResult, b: TestResult): [number, number] {
  if (a.basis === b.basis || !a.wholeKm || !a.wholeMinutes || !b.wholeKm || !b.wholeMinutes) return [testPacePerKm(a), testPacePerKm(b)];
  return [riegel(a.wholeMinutes, a.wholeKm, 5) / 5, riegel(b.wholeMinutes, b.wholeKm, 5) / 5];
}

// A test clearly slower than the one before it (more than the normal spread).
export function isSlowerTest(t: TestResult, previous: TestResult | undefined): boolean {
  if (!previous) return false;
  const [now, before] = comparablePaces(t, previous);
  return now / before - 1 > TEST_NOISE;
}

// The runs a test is held against: the last three of at least 3 km in the 90 days before it, no test or
// race, as you logged them (the same window as engine/recentRunPace.ts).
const RUNS_BACK_DAYS = 90;
const RUNS_COUNTED = 3;
const RUN_MIN_KM = 3;
// The check applies only to tests from this date on. A test that already counted before I-249 keeps counting,
// so an update never moves someone's paces or watch workouts without an Akkoord (Warden ronde 6).
const RUNS_DOUBT_FROM = '2026-12-04';

// Seconds per km of each run that may serve as a yardstick, newest first. `steady` (the fast side) keeps only runs
// at a steady pace: a walk-jog, an interval or hill session and a trail run say nothing about your running pace
// over the whole log (I-298, Warden).
const NOT_STEADY_ROLES = ['start_only', 'hard_run', 'blocks', 'hills', 'hard_load'] as const;
// A run with this much climbing per km is a trail or hill run, not a flat run (a flat run stays under 10 m/km).
const TRAIL_CLIMB_M_PER_KM = 20;

function isSteadyRun(l: SessionLog, templates?: Iterable<RoleCarrier>): boolean {
  // Own templates (a loop-wandel, interval or hill template you made) carry their roles in `templates` (I-303).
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

// A test that is not faster than the middle of your own recent runs (I-249). A full 5 km effort sits near
// 95% of what VDOT stands for and an easy run at 59 to 74% (Daniels; racePaces.ts), so a real test is always
// clearly faster than your normal runs. Not faster means: no full effort, or the time or distance is off
// (45 minutes typed for 5 km). Without runs before it, nothing to compare.
export function isSlowerThanRuns(t: TestResult, runs: { date: string; pace: number }[]): boolean {
  const since = addDays(t.date, -RUNS_BACK_DAYS);
  const paces = runs.filter((r) => r.date < t.date && r.date >= since).slice(0, RUNS_COUNTED).map((r) => r.pace);
  // With fewer than three runs one odd run (a GPS slip) would decide alone.
  if (paces.length < RUNS_COUNTED) return false;
  return testPacePerKm(t) * 60 >= middlePace(paces);
}

// The other side of the same question (I-298): a test unlikely fast for your own runs. A 5 km effort sits near 95%
// of what VDOT stands for and an easy run at 59% at the slowest (Daniels; racePaces.ts), so the fastest a real
// test can be against an easy run is 0.95 / 0.59 = 1.61 times as fast, a pace of 0.62 times. Held against the
// fastest of your last steady runs it is stricter still, so 0.6 is just past that: only a test that no real effort
// explains (a wrong distance, a bike ride) waits for "Klopt dit?". Fewer than three steady runs: no check.
export const FAST_TEST_PACE_RATIO = 0.6;
export function isFasterThanRuns(t: TestResult, steadyRuns: { date: string; pace: number }[]): boolean {
  const since = addDays(t.date, -RUNS_BACK_DAYS);
  const paces = steadyRuns.filter((r) => r.date < t.date && r.date >= since).slice(0, RUNS_COUNTED).map((r) => r.pace);
  if (paces.length < RUNS_COUNTED) return false;
  return testPacePerKm(t) * 60 < Math.min(...paces) * FAST_TEST_PACE_RATIO;
}

export interface TestJudgmentOptions {
  judgments?: TestJudgment[];
  // "Twijfeltest eerst vragen" (AppSettings.askDoubtTest, default on): a test that came out
  // slower than the one before it, or not faster than your own runs, waits for your answer. Off: the latest test counts, as it
  // did before. A test you marked "Telt niet mee" is left out in both cases.
  ask?: boolean;
  // Your own templates, so a loop-wandel, interval or hill template of your own drops out of the yardstick too (I-303).
  templates?: Iterable<RoleCarrier>;
}

export interface CountedTests {
  // The tests that count for paces and prediction, oldest first.
  tests: TestResult[];
  // The newest slower test that waits for an answer (its paces are not in yet).
  pending?: TestResult;
  // Every test that was held back for an answer, oldest first: also one an even newer test
  // waits behind, or one a later test has passed.
  waiting: TestResult[];
  // The tests you marked "Telt niet mee".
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
  predictedMinutes?: number; // undefined beyond RIEGEL_MAX_KM
  // Against the test before, as a share: negative = faster. Undefined
  // with one test; |change| < TEST_NOISE is within the normal spread.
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
