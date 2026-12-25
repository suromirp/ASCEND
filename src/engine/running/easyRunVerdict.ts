// Verdict on an easy run: easy, near the limit or too hard. The limit is the top of zone 2, as on the watch,
// with a margin around it (default 3 beats, about the margin of a fresh threshold measurement). Near the
// limit is a fact, not a verdict; Je stand never counts it as too hard. activityFit.ts#hardEffort keeps its
// own 5 beats on the average. Text only, plans nothing. Pure.

import type { SessionLog } from '../../models/training';
import { zoneBpm, type HeartRateSettings } from '../body/heartRateZones';
import { EASY_RPE_TOP } from '../today/coach';
import { driftOf, isUnavailable, NOISE } from './runMetrics';
import { driftFromKms } from './runDetailRules';

// More than this share of the run above a limit counts.
const TOO_HARD_SHARE = 0.55;
// From this effort an easy run is too hard, whatever the heart rate says.
const TOO_HARD_RPE = 7;
// Extra margin for a light feel, and again for a flat heart rate.
const FEEL_BONUS_BPM = 2;
const DRIFT_BONUS_BPM = 2;
// From here the heart rate was rising (a coaching guideline).
const DRIFT_RISING_PCT = 5;
// Below the noise of the measure the heart rate is flat.
const DRIFT_FLAT_PCT = NOISE.driftPoints;
// Below this share of the time with heart rate the profile says too little (as engine/body/intensityMinutes.ts).
const MIN_HEART_RATE_COVERAGE_PCT = 80;

type EasyJudgeMargin = 0 | 3 | 5;
const EASY_JUDGE_MARGINS: readonly EasyJudgeMargin[] = [0, 3, 5];

export interface EasyJudge {
  marginBpm: EasyJudgeMargin;
  weighFeel: boolean;
  weighDrift: boolean;
}

export const EASY_JUDGE_ADVICE: EasyJudge = { marginBpm: 3, weighFeel: true, weighDrift: true };

/** Settings easyJudgeMargin, easyJudgeFeel and easyJudgeDrift. Optional, no migration: missing or odd is the advice. */
export function resolveEasyJudge(raw: { easyJudgeMargin?: unknown; easyJudgeFeel?: unknown; easyJudgeDrift?: unknown } | undefined): EasyJudge {
  return {
    marginBpm: EASY_JUDGE_MARGINS.find((m) => m === raw?.easyJudgeMargin) ?? EASY_JUDGE_ADVICE.marginBpm,
    weighFeel: raw?.easyJudgeFeel !== false,
    weighDrift: raw?.easyJudgeDrift !== false,
  };
}

export type EasyRunVerdict =
  | { kind: 'rustig' }
  | { kind: 'rond'; marginBpm: number }
  | { kind: 'te-hard'; why: 'hartslag' | 'zwaarte' };

export interface EasyMargin {
  bpm: number;
  // The feel added beats.
  feel: boolean;
  // What the heart rate did in a long run; nothing without a long run or a measurement.
  drift?: 'flat' | 'rising';
}

// Drift of a long run: the km of run in detail first (as the screen shows them), else the profile.
function driftKind(log: SessionLog): EasyMargin['drift'] {
  const fromKms = log.runDetail ? driftFromKms(log.runDetail, { easyOrLong: true }) : undefined;
  const drift = fromKms && !isUnavailable(fromKms) ? fromKms : driftOf(log.detail);
  if (isUnavailable(drift)) return undefined;
  // A falling heart rate (negative drift) counts as flat: the run was not heavier than it seemed.
  if (drift.percent < DRIFT_FLAT_PCT) return 'flat';
  return drift.percent >= DRIFT_RISING_PCT ? 'rising' : undefined;
}

export function easyRunMargin(log: SessionLog, judge: EasyJudge): EasyMargin {
  if (judge.marginBpm === 0) return { bpm: 0, feel: false };
  const drift = judge.weighDrift ? driftKind(log) : undefined;
  const calm = log.rpe !== undefined && log.rpe <= EASY_RPE_TOP && log.subjectiveFeel !== 'worse';
  const feel = judge.weighFeel && calm && drift !== 'rising';
  const bpm = judge.marginBpm + (feel ? FEEL_BONUS_BPM : 0) + (drift === 'flat' ? DRIFT_BONUS_BPM : 0);
  return { bpm, feel, ...(drift ? { drift } : {}) };
}

/** Share of the time at or above `bpm`, from the profile on the log; nothing without enough heart rate. */
export function shareAbove(log: SessionLog, bpm: number): number | undefined {
  const detail = log.detail;
  if (!detail || detail.quality.heartRateCoveragePct < MIN_HEART_RATE_COVERAGE_PCT) return undefined;
  const slices = detail.slices.filter((s) => s.sec > 0 && typeof s.heartRate === 'number' && s.heartRate > 0);
  const seconds = slices.reduce((sum, s) => sum + s.sec, 0);
  if (seconds <= 0) return undefined;
  return slices.reduce((sum, s) => sum + ((s.heartRate as number) >= bpm ? s.sec : 0), 0) / seconds;
}

/** `byProfile`: the run counts by its profile (enough heart rate), else by the average heart rate. */
export function easyRunVerdict(log: SessionLog, input: { hr?: HeartRateSettings; judge: EasyJudge; byProfile: boolean }): EasyRunVerdict {
  const top = zoneBpm(2, input.hr)?.[1];
  const tooHardByFeel = (log.rpe ?? 0) >= TOO_HARD_RPE;
  if (top === undefined) return tooHardByFeel ? { kind: 'te-hard', why: 'zwaarte' } : { kind: 'rustig' };
  const margin = easyRunMargin(log, input.judge);
  let overMargin = false;
  let overLimit = false;
  if (input.byProfile) {
    overMargin = (shareAbove(log, top + margin.bpm) ?? 0) > TOO_HARD_SHARE;
    overLimit = (shareAbove(log, top) ?? 0) > TOO_HARD_SHARE;
  } else {
    const avg = log.cardioData?.avgHeartRate;
    overMargin = !!avg && avg > top + margin.bpm;
    overLimit = !!avg && avg > top;
  }
  if (overMargin) return { kind: 'te-hard', why: 'hartslag' };
  if (tooHardByFeel) return { kind: 'te-hard', why: 'zwaarte' };
  if (overLimit) return { kind: 'rond', marginBpm: margin.bpm };
  return { kind: 'rustig' };
}
