// A race run flat out counts like a test run for the threshold heart rate, never for the paces. The limits are our own
// estimates (decision 2026-12-24-heart-rate-adjusts-itself.md). What cannot be proven to be flat out can only raise.

import type { StreamSet } from '../../models/activityDetail';
import type { SessionLog } from '../../models/training';
import { logSport } from '../history/sports';
import { idHasRole } from '../planning/templateRoles';
import { countedTests, riegel, TEST_NOISE, testTotals, type TestJudgmentOptions, type TestResult } from '../running/racePrediction';
import { lthrFromEffort, monthsBefore, THRESHOLD_RULES, type EffortEstimate, type LthrFactorChoice } from './thresholdEstimate';

const RACE_RULES = {
  // The effort you filled in yourself.
  minRpe: 8,
  // More climb per kilometre than this makes a hilly race: its heart rate says less about half an hour flat out.
  hillyMPerKm: 20,
  hotC: 25,
  minKm: 3,
} as const;

export interface RaceEffort {
  estimate: EffortEstimate;
  /** You filled in a high effort on a flat course: enough for a first number. */
  hard: boolean;
  /** Hard, with a known climb and temperature, and not clearly slower than your last test predicts: enough to lower the threshold too. */
  proven: boolean;
}

/** The races on the plan, as a result over the whole run. */
export function racesRun(logs: readonly SessionLog[], options: TestJudgmentOptions): { log: SessionLog; result: TestResult }[] {
  const templates = [...(options.templates ?? [])];
  return logs.flatMap((log) => {
    const { km, minutes } = testTotals(log);
    if (logSport(log) !== 'running' || !idHasRole(log.templateId, 'race', templates) || !(km >= RACE_RULES.minKm && minutes > 0)) return [];
    return [{ log, result: { date: log.completedDate, km, minutes, logId: log.id, basis: 'whole' as const } }];
  });
}

interface RaceContext {
  streams?: ReadonlyMap<string, StreamSet>;
  factor?: LthrFactorChoice;
  strapWorn?: readonly string[];
}

/** The races that say something about the threshold, oldest first. Always with a strap; a race at the wrist never counts. */
export function raceEfforts(logs: SessionLog[], options: TestJudgmentOptions, ctx: RaceContext = {}): RaceEffort[] {
  const tests = countedTests(logs, options).tests;
  return racesRun(logs, options)
    .flatMap(({ log, result }): RaceEffort[] => {
      const warm = log.detail?.conditions?.feelsC ?? log.detail?.conditions?.tempC;
      if ((warm ?? 0) >= RACE_RULES.hotC) return [];
      const estimate = lthrFromEffort(log, result, { race: true, streams: ctx.streams?.get(log.id), factor: ctx.factor, strapSaid: ctx.strapWorn?.includes(log.id) });
      if (!estimate.ok) return [];
      const gain = (log.cardioData ?? log.outdoorData)?.elevationGainM;
      const hard = (log.rpe ?? 0) >= RACE_RULES.minRpe && log.rpeAssumed !== true && (gain ?? 0) / result.km < RACE_RULES.hillyMPerKm;
      const from = monthsBefore(result.date, THRESHOLD_RULES.monthsBack);
      const test = tests.filter((t) => t.date < result.date && t.date >= from).at(-1);
      const fast = test !== undefined && result.minutes <= riegel(test.minutes, test.km, result.km) * (1 + TEST_NOISE);
      return [{ estimate, hard, proven: hard && fast && gain !== undefined && warm !== undefined }];
    })
    .sort((a, b) => a.estimate.date.localeCompare(b.estimate.date));
}
