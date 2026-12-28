// intervals.icu turns a zone name into beats with its own threshold and its own zone split, so zone 2 on the watch can
// differ from zone 2 in ASCEND, which judges the run afterwards. A step can therefore be written as a percentage that
// comes out at the beats of ASCEND: "75-85% LTHR" (of the threshold) or "70-80% HR" (of the maximum) in the workout
// builder syntax. Whole percents only, because nothing says that decimals are accepted.

import type { Intensity } from '../../data/workoutStructure';
import { zoneBpm, type HeartRateSettings } from '../body/heartRateZones';

export type WatchHrMode = 'ascend' | 'intervals';

/** How far the written percentage may be off from the beats of ASCEND, in bpm. */
export const MAX_BPM_ERROR = 1;

/** What intervals.icu holds for running, as last read. */
export interface IntervalsHrBasis {
  lthr?: number;
  maxHr?: number;
  /** ISO timestamp of the last successful read. */
  readAt?: string;
  /** The last attempt failed, so what is here may be older. */
  failed?: boolean;
}

/** Why the threshold in intervals.icu is not the one of ASCEND although it should be kept the same. */
type ThresholdProblem = 'shared' | 'missing' | 'failed';

/** "Drempel gelijk houden": on this device only, because it belongs to the link with one account. */
export interface ThresholdKeeping {
  keep: boolean;
  /** What stood there before ASCEND wrote, to put back. `lthr` null: nothing. */
  before?: { id: number; lthr: number | null; hrZones?: number[] };
  /**
   * Every value ASCEND wrote or tried to write since `before`. Only such a value is replaced by the old one again;
   * anything else there was put there by somebody else.
   */
  ours?: number[];
  problem?: ThresholdProblem;
}

export interface WatchHrSettings {
  mode?: WatchHrMode;
  calmRun?: boolean;
}

export type WatchHrFallback = 'no-ascend' | 'no-intervals';

export type WatchHrPlan =
  | { kind: 'zones'; reason?: WatchHrFallback }
  | { kind: 'bpm'; base: 'LTHR' | 'HR'; baseBpm: number; heartRate: HeartRateSettings; calm: boolean };

const ok = (n: number | undefined, min: number, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;

export function resolveWatchHrMode(s: WatchHrSettings | undefined): WatchHrMode {
  return s?.mode === 'intervals' ? 'intervals' : 'ascend';
}

export function resolveCalmRun(s: WatchHrSettings | undefined): boolean {
  return s?.calmRun === true;
}

export function hasAscendHeartRate(hr: HeartRateSettings | undefined): boolean {
  return !!hr && (ok(hr.lthr, 100, 220) || ok(hr.maxHr, 120, 230));
}

/** The threshold ASCEND may write, in whole beats. */
export function ownThreshold(hr: HeartRateSettings | undefined): number | undefined {
  return ok(hr?.lthr, 100, 220) ? Math.round(hr.lthr) : undefined;
}

/** `reason` says why it is not the beats of ASCEND. */
export function resolveWatchHr(settings: WatchHrSettings | undefined, heartRate: HeartRateSettings | undefined, basis: IntervalsHrBasis | undefined): WatchHrPlan {
  if (resolveWatchHrMode(settings) === 'intervals') return { kind: 'zones' };
  if (!heartRate || !hasAscendHeartRate(heartRate)) return { kind: 'zones', reason: 'no-ascend' };
  const calm = resolveCalmRun(settings);
  if (ok(basis?.lthr, 100, 220)) return { kind: 'bpm', base: 'LTHR', baseBpm: basis.lthr, heartRate, calm };
  if (ok(basis?.maxHr, 120, 230)) return { kind: 'bpm', base: 'HR', baseBpm: basis.maxHr, heartRate, calm };
  return { kind: 'zones', reason: 'no-intervals' };
}

/** Both the send and the status line go through here, so that their fingerprints agree. */
export function watchHrPlanFromSettings(
  s: { watchHeartRate?: WatchHrMode; watchCalmRun?: boolean; heartRate?: HeartRateSettings },
  basis: IntervalsHrBasis | undefined,
): WatchHrPlan {
  return resolveWatchHr({ mode: s.watchHeartRate, calmRun: s.watchCalmRun }, s.heartRate, basis);
}

/**
 * A calm step runs from the start of zone 1 to the end of its own zone, so that the watch beeps only when you go too
 * high. Intensity 4 runs to the maximum heart rate when it is known, else to a share of the threshold.
 */
export function stepBpm(intensity: Intensity, heartRate: HeartRateSettings, calm: boolean): [number, number] | undefined {
  if (calm && intensity <= 2) {
    const low = zoneBpm(1, heartRate);
    const high = zoneBpm(intensity, heartRate);
    return low && high ? [low[0], high[1]] : undefined;
  }
  const zone = zoneBpm(intensity, heartRate);
  if (!zone || intensity !== 4) return zone;
  const top = ok(heartRate.maxHr, 120, 230) ? heartRate.maxHr : ok(heartRate.lthr, 100, 220) ? Math.round(heartRate.lthr * 1.1) : zone[1];
  return top > zone[0] ? [zone[0], top] : zone;
}

/** A whole percent of `base` that lands within MAX_BPM_ERROR of `bpm`. */
export function percentFor(bpm: number, base: number): number | undefined {
  const p = Math.round((bpm / base) * 100);
  return p > 0 && Math.abs(bpmOfPercent(p, base) - bpm) <= MAX_BPM_ERROR ? p : undefined;
}

/** The beats that intervals.icu makes of a percentage. */
export function bpmOfPercent(p: number, base: number): number {
  return Math.round((p * base) / 100);
}

/**
 * Undefined when the step has no usable beats or the percentage cannot be written within the tolerance. The caller then
 * writes the name of the zone.
 */
export function hrPercentTarget(plan: Extract<WatchHrPlan, { kind: 'bpm' }>, intensity: Intensity): string | undefined {
  const bpm = stepBpm(intensity, plan.heartRate, plan.calm);
  if (!bpm) return undefined;
  const lo = percentFor(bpm[0], plan.baseBpm);
  const hi = percentFor(bpm[1], plan.baseBpm);
  if (lo === undefined || hi === undefined || lo > hi) return undefined;
  return `${lo === hi ? lo : `${lo}-${hi}`}% ${plan.base}`;
}

/** At most 40 characters, for the row in the settings. */
export const HR_FALLBACK_TEXT: Record<WatchHrFallback, string> = {
  'no-ascend': 'Zonder drempel: de zonenaam',
  'no-intervals': 'Drempel intervals.icu onbekend',
};
