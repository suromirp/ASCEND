// The maximum heart rate from your own runs with a chest strap: the highest number that a second run supports. It goes
// down only after a test or race flat out that stayed below it: ordinary runs do not prove that it is lower. The bins count seconds at a heart rate in total, not in a row, so the text never says "aaneen". There is no
// cadence filter: on easy runs heart rate naturally lies near cadence, and the strap and the second run are enough.

import type { AnchorEntry } from '../../models/heartAnchor';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';
import { chosenUntil, currentAnchor, typeAnchor, type AnchorPatch } from './heartAnchors';
import { anchorHoldsUntil, heartIsAuto, lastAnchor } from './heartMode';
import { raceEfforts } from './raceEffort';
import { strapThroughout } from './thresholdEstimate';
import { countedTests, type TestJudgmentOptions } from '../running/racePrediction';
import { readHrTime } from '../history/hrTime';
import { heartRateProblem } from '../forge/session/inputLimits';
import { logSport } from '../history/sports';
import { SOURCE_ANCHOR_RULES, readApplied, takenOver } from '../integrations/sourceAnchors';
import type { HeartRateSettings } from './heartRateZones';
import type { ZoneAnswer } from '../../models/zoneAnswer';

// The numbers are an estimate from research and need a check against more data.
const OWN_MAX_RULES = {
  // This many seconds in total at or above a heart rate before it counts, so that a single spike does not.
  minSeconds: 10,
  // How far back runs count, in days (24 months).
  windowDays: 730,
  // A second run supports the top when its own top is at most this many beats away.
  supportWithin: 3,
  // An effort flat out within this many days can lower the maximum.
  flatOutDays: 365,
  // Flat out over 5 km often stops some beats below the maximum, so only a number further off than this is wrong.
  flatOutShare: 0.95,
} as const;

// The source field of the history and of `sourceMaxApplied`.
const OWN_MAX_SOURCE = 'eigen logs' as const;

export interface MeasuredMax {
  // The highest number that a second run supports.
  value: number;
  // The day of the run with that number.
  day: string;
  // The number of runs within the margin of that number, this run included.
  runs: number;
}

interface Settings {
  heartRate?: HeartRateSettings;
  heartRateHistory?: AnchorEntry[];
  zoneAnswers?: ZoneAnswer[];
  ownMaxHr?: unknown;
  sourceMaxApplied?: unknown;
}

/** The highest heart rate that was held for at least `minSeconds` in total, from the bins of one run. */
export function peakOfBins(bins: readonly (readonly [number, number])[], minSeconds: number = OWN_MAX_RULES.minSeconds): number | undefined {
  let total = 0;
  for (let i = bins.length - 1; i >= 0; i--) {
    total += bins[i][1];
    if (total >= minSeconds) return bins[i][0];
  }
  return undefined;
}

const strapRun = (log: SessionLog): boolean => logSport(log) === 'running' && log.detail?.quality.chestStrapSeen === true;

/**
 * The top of one run, or undefined when this log does not count. The sport decides and not `cardioData`: a long run
 * can be stored as a trek with `outdoorData`. The strap is `chestStrapSeen` and not the stricter check of a test,
 * which rejects a hill session with walking breaks, and that is often the run with the maximum.
 */
export function runPeak(log: SessionLog, today: string): { peak: number; day: string } | undefined {
  if (log.trim || !strapRun(log) || log.completedDate > today || log.completedDate < addDays(today, -OWN_MAX_RULES.windowDays)) return undefined;
  const hrTime = readHrTime(log.hrTime);
  if (!hrTime) return undefined;
  const peak = peakOfBins(hrTime.bins);
  return peak === undefined ? undefined : { peak, day: log.completedDate };
}

/** Undefined without a run that a second one supports. */
export function measuredMaxHr(logs: readonly SessionLog[], today: string): MeasuredMax | undefined {
  const peaks = logs.flatMap((l) => {
    const p = runPeak(l, today);
    return p ? [p] : [];
  });
  peaks.sort((a, b) => b.peak - a.peak || b.day.localeCompare(a.day));
  for (let i = 0; i < peaks.length; i++) {
    if (heartRateProblem('maxHr', peaks[i].peak, {})) continue;
    // Supported by at least one other run.
    const near = peaks.filter((q, j) => j !== i && Math.abs(q.peak - peaks[i].peak) <= OWN_MAX_RULES.supportWithin).length;
    if (near >= 1) return { value: peaks[i].peak, day: peaks[i].day, runs: near + 1 };
  }
  return undefined;
}

/**
 * The highest heart rate of all your runs, after a counted test or a proven race of the last year. Also a top that no second
 * run supports counts here: it is a reason not to go lower. Older runs often have no seconds per heart rate; then the
 * highest number on the log counts, as for a run you cut, and a run without either leaves it open. The two years count back
 * from that effort, so that nothing changes by waiting. It rests on one effort, so the series (`ctx`) must show the strap
 * throughout, unless you said that you wore it.
 */
export function flatOutMax(logs: SessionLog[], options: TestJudgmentOptions, today: string, ctx: Parameters<typeof raceEfforts>[2] = {}): { value: number; day: string } | undefined {
  const from = addDays(today, -OWN_MAX_RULES.flatOutDays);
  const efforts = new Set([
    ...countedTests(logs, options).tests.map((t) => t.logId).filter((id) => id !== undefined && (strapThroughout(ctx.streams?.get(id)) || ctx.strapWorn?.includes(id))),
    ...raceEfforts(logs, options, ctx).filter((r) => r.proven).map((r) => r.estimate.logId),
  ]);
  const day = logs.filter((l) => efforts.has(l.id) && l.completedDate >= from && runPeak(l, today)).map((l) => l.completedDate).sort().at(-1);
  if (!day) return undefined;
  const since = addDays(day, -OWN_MAX_RULES.windowDays);
  const tops = logs.filter((l) => strapRun(l) && l.completedDate >= since && l.completedDate <= today).map((l) => {
    const bins = l.trim ? undefined : readHrTime(l.hrTime)?.bins;
    return (bins && peakOfBins(bins)) ?? (l.cardioData ?? l.outdoorData)?.maxHeartRate;
  });
  return tops.every((t) => t !== undefined) ? { value: Math.max(...tops), day } : undefined;
}

/** An effort flat out stayed so far below the number that it cannot be the maximum. */
export const maxTooHigh = (now: number, flatOut: { value: number } | undefined): flatOut is { value: number; day: string } => flatOut !== undefined && flatOut.value < now * OWN_MAX_RULES.flatOutShare;

/**
 * Up by at least the minimum step, down only from a number that is clearly too high (`maxTooHigh`), never over a lab value or a number typed after that run, and never again a number
 * you refused. An empty field gets the number of your runs. `anew`: you just chose Automatisch, so what you typed or put
 * back before no longer holds. Undefined when nothing changes.
 */
export function ownMaxPatch(settings: Settings, measured: MeasuredMax | undefined, today: string, flatOut?: { value: number; day: string }, anew = false): (AnchorPatch & { sourceMaxApplied: Record<string, number> }) | undefined {
  if (!heartIsAuto(settings, 'maxHr')) return undefined;
  const hr = settings.heartRate ?? {};
  const now = hr.maxHr;
  // A lab value goes first.
  if (currentAnchor(settings, 'maxHr')?.source === 'labtest') return undefined;
  const lower = now !== undefined && maxTooHigh(now, flatOut);
  const found = lower ? flatOut : measured;
  if (!found || heartRateProblem('maxHr', found.value, hr)) return undefined;
  const last = lastAnchor(settings, 'maxHr');
  const applied = readApplied(settings.sourceMaxApplied);
  if (lower) {
    if (!anew && found.day <= anchorHoldsUntil(settings, 'maxHr')) return undefined;
  } else if (now !== undefined) {
    if (found.value - now < SOURCE_ANCHOR_RULES.maxMinRise) return undefined;
    // A number the user chose after that run: they chose it with that run in hand.
    if (!anew && chosenUntil(last) >= found.day) return undefined;
    // Refused before, unless the app itself went lower since.
    const loweredByApp = !!last?.auto && !last.back && last.value === now;
    if (takenOver(settings, OWN_MAX_SOURCE, found.value) && !loweredByApp && !anew) return undefined;
  }
  const patch = typeAnchor(settings, 'maxHr', found.value, today, OWN_MAX_SOURCE, found.day);
  if (!patch) return undefined;
  const list = patch.heartRateHistory;
  const marked = [...list.slice(0, -1), { ...list[list.length - 1], auto: true as const }];
  return { ...patch, heartRateHistory: marked, sourceMaxApplied: lower ? applied : { ...applied, [OWN_MAX_SOURCE]: found.value } };
}
