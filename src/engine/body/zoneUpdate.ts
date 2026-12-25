// What a test run did to your threshold heart rate, next to the test: the zones before and after, or one line why nothing
// changed. The change itself is made in thresholdFromRuns.ts; the estimate is in thresholdEstimate.ts. The paces follow the
// test by themselves and are only shown.

import { isOnDay } from '../history/dayCorrection';
import type { SessionLog } from '../../models/training';
import type { HeartRateSettings } from './heartRateZones';
import { zoneBpm } from './heartRateZones';
import { INTENSITY, type Intensity } from '../../data/workoutStructure';
import { currentAnchor, previousAnchor, type AnchorSettings } from './heartAnchors';
import { countedTests, type TestJudgmentOptions, type TestResult } from '../running/racePrediction';
import type { StreamSet } from '../../models/activityDetail';
import {
  combinedLthr, lthrFromEffort, notForThresholdLine, strapExpected,
  type EffortEstimate, type EffortRejected, type LthrFactorChoice, type NoStrapChoice, type NotForThreshold,
} from './thresholdEstimate';
import { racePaces } from '../running/racePaces';
import { paceChangeRows, type PaceChangeRow } from '../running/testJudgment';
import { heartRateProblem } from '../forge/session/inputLimits';
import { thresholdText } from '../../text/threshold';
import { MAX_ZONE_ANSWERS, type ZoneAnswer } from '../../models/zoneAnswer';

// A smaller difference is noise.
export const MIN_LTHR_CHANGE = 3;

const ZONES: Intensity[] = [1, 2, 3, 4];

interface ThresholdInputs {
  // The streams of the tests per log, only when they match the totals of the log.
  streams?: ReadonlyMap<string, StreamSet>;
  factor?: LthrFactorChoice;
  noStrap?: NoStrapChoice;
  // The tests where the user said "Ik had hem wel om".
  strapWorn?: readonly string[];
}

// Every test that counts, with its estimate or the reason why it does not count for the threshold.
export function thresholdEstimates(logs: SessionLog[], tests: TestResult[], inputs: ThresholdInputs = {}): (EffortEstimate | EffortRejected)[] {
  const byId = new Map(logs.map((l) => [l.id, l]));
  const out: (EffortEstimate | EffortRejected)[] = [];
  for (const t of tests) {
    const log = t.logId ? byId.get(t.logId) : undefined;
    if (!log) continue;
    out.push(lthrFromEffort(log, t, { streams: inputs.streams?.get(log.id), factor: inputs.factor, noStrap: inputs.noStrap, strapSaid: inputs.strapWorn?.includes(log.id) }));
  }
  return out;
}

interface ZoneRow {
  label: string;
  from: string;
  to: string;
}

const bpm = (range: [number, number] | undefined) => (range ? thresholdText.zoneRange(range[0], range[1]) : thresholdText.zoneNone);

interface RunArgs extends ThresholdInputs {
  logId: string;
  logs: SessionLog[];
  options: TestJudgmentOptions;
  heartRate: HeartRateSettings | undefined;
  enabled: boolean;
  answers?: ZoneAnswer[];
  // For the 12 months; without it the day of the test.
  today?: string;
  // The threshold is a lab value (labTest.ts#labThreshold): a test never replaces it and only gets a line next to it.
  lab?: boolean;
}

function latest(args: RunArgs) {
  const counted = countedTests(args.logs, args.options).tests;
  const at = counted.findIndex((t) => t.logId === args.logId);
  // Only the last test that counts: an older one says nothing about the zones of now.
  if (at < 0 || at !== counted.length - 1) return undefined;
  const estimates = thresholdEstimates(args.logs, counted, args);
  const own = estimates.find((e) => e.logId === args.logId);
  if (!own) return undefined;
  return { counted, at, estimates, own };
}

// The number the test gives, before the check on the limits.
function candidate(args: RunArgs) {
  const { logId, heartRate, enabled, answers } = args;
  if (!enabled || args.lab) return undefined;
  const found = latest(args);
  if (!found || !found.own.ok) return undefined;
  const own = found.own;
  const valid = found.estimates.filter((e): e is EffortEstimate => e.ok);
  const combined = combinedLthr(valid, args.today ?? own.date);
  if (!combined) return undefined;
  const next = combined.lthr;
  if (answers?.some((a) => a.logId === logId && a.lthrTo === next)) return undefined;
  const current = heartRate?.lthr;
  if (current !== undefined && Math.abs(next - current) < MIN_LTHR_CHANGE) return undefined;
  return { counted: found.counted, at: found.at, own, combined, next, current };
}

/**
 * The test points at a threshold above your maximum heart rate, so the threshold stays, and this sentence says why. Only for
 * that reason, never for another limit.
 */
export function zoneBlocked(args: RunArgs): string | undefined {
  const c = candidate(args);
  const maxHr = args.heartRate?.maxHr;
  if (!c || maxHr === undefined || c.next <= maxHr || c.next > 220) return undefined;
  if (heartRateProblem('lthr', c.next, args.heartRate ?? {}) === undefined) return undefined;
  return thresholdText.afterRun.blocked(c.next, maxHr);
}

export interface ZoneChange {
  lthrFrom?: number;
  lthrTo: number;
  hrRows: ZoneRow[];
  paceRows: PaceChangeRow[];
}

interface ChangeArgs {
  logId: string;
  logs: SessionLog[];
  options: TestJudgmentOptions;
  settings: AnchorSettings;
}

/** What this test or race changed, as long as the threshold still rests on it. */
export function zoneChange({ logId, logs, options, settings }: ChangeArgs): ZoneChange | undefined {
  const line = currentAnchor(settings, 'lthr');
  const log = logs.find((l) => l.id === logId);
  if (!log || !line?.auto || (line.source !== 'testloop' && line.source !== 'wedstrijd') || !line.measuredOn || !isOnDay(log, line.measuredOn)) return undefined;
  const from = previousAnchor(settings, 'lthr')?.value;
  const before: HeartRateSettings = { ...settings.heartRate, lthr: from };
  const counted = countedTests(logs, options).tests;
  const at = counted.findIndex((t) => t.logId === logId);
  return {
    ...(from !== undefined ? { lthrFrom: from } : {}),
    lthrTo: line.value,
    hrRows: ZONES.map((z) => ({ label: INTENSITY[z].label, from: bpm(zoneBpm(z, before)), to: bpm(zoneBpm(z, settings.heartRate)) })),
    paceRows: at < 0 ? [] : paceChangeRows(racePaces(counted.slice(0, at)), racePaces(counted.slice(0, at + 1))),
  };
}

export interface ZoneSteady {
  logId: string;
  line: string;
}

/**
 * When the estimate is less than MIN_LTHR_CHANGE from the threshold, or the threshold is a lab value, nothing changes, and
 * one dry line says why.
 * A test that does not count gives nothing here (see zoneNotice).
 */
export function zoneSteady(args: RunArgs): ZoneSteady | undefined {
  const current = args.heartRate?.lthr;
  if (!args.enabled || current === undefined) return undefined;
  const found = latest(args);
  if (!found || !found.own.ok) return undefined;
  const valid = found.estimates.filter((e): e is EffortEstimate => e.ok);
  const combined = combinedLthr(valid, args.today ?? found.own.date);
  if (!combined) return undefined;
  const next = combined.lthr;
  // The number is the middle of the last tests: with more than one test the line says so.
  const many = combined.used.length > 1;
  if (args.lab) return { logId: args.logId, line: thresholdText.testBesideLab(next, current, many) };
  if (Math.abs(next - current) >= MIN_LTHR_CHANGE) return undefined;
  return { logId: args.logId, line: thresholdText.testAgrees(next, current, many) };
}

export interface ZoneNotice {
  logId: string;
  reason: NotForThreshold;
  line: string;
  // Ask "Had je hem om?" only when the strap was there on most of the last runs.
  askStrap: boolean;
}

/** One sentence on why the last test does not count for the threshold; the paces count as usual. */
export function zoneNotice(args: RunArgs): ZoneNotice | undefined {
  if (!args.enabled) return undefined;
  const found = latest(args);
  if (!found || found.own.ok) return undefined;
  const line = notForThresholdLine(found.own, args.heartRate?.lthr);
  if (!line) return undefined;
  const askStrap = (found.own.reason === 'noStrap' || found.own.reason === 'strapLost') && strapExpected(args.logs, args.logId);
  return { logId: args.logId, reason: found.own.reason, line, askStrap };
}

/** Keeps at most the last MAX_ZONE_ANSWERS. */
export function recordStrapWorn(list: readonly string[] | undefined, logId: string): string[] {
  return [...(list ?? []).filter((id) => id !== logId), logId].slice(-MAX_ZONE_ANSWERS);
}
