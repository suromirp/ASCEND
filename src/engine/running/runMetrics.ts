// What one run or trek says from its compact profile: steady block, drift, climbs, descents and form.
// No comparison, no provider. A number that cannot be made gives `unavailable`. Thresholds marked own
// assumption are to be tuned. Pure.

import type { ActivityDetail, DetailSlice, RunDynamics, TerrainStretch } from '../../models/activityDetail';
import { climbLimitFor, gainDisagreement, gainSidesFor, ownGainOf, type GainSide } from '../route/elevation';

export type Unavailable =
  | 'noDetail'
  | 'noHeartRate'
  | 'noSteadyBlock'
  | 'outsideZone'
  | 'tooShort'
  | 'hilly'
  | 'noDynamics'
  | 'paceChanged'
  | 'noStretch'
  | 'altitudeDisagrees';

export interface NotAvailable {
  unavailable: Unavailable;
}

export const isUnavailable = (v: unknown): v is NotAvailable => typeof v === 'object' && v !== null && 'unavailable' in v;

/** Noise of each measure on one run, in its unit; a difference counts from 1.5 times this. */
export const NOISE = {
  // Percent of the pace at the reference heart rate (day to day about 3%, Buchheit 2014).
  efficiencyPct: 3.5,
  // Percentage points of drift (own assumption).
  driftPoints: 3,
  // Percent of climbing speed (own assumption).
  climbPct: 8,
  // Percent of descending speed (own assumption).
  descentPct: 15,
  // Percent of ground contact time: about 2% day to day with a hip pod (own assumption).
  stancePct: 4,
  stepLengthPct: 3,
  cadenceSpm: 3,
} as const;

export const STRENGTH_FOR_A_LINE = 1.5;

// The steady block.

export interface BlockOptions {
  /** At least this many moving seconds in a row. */
  minSec: number;
  // The warm start is left out.
  afterSec: number;
  /** Not after this many, when set. */
  untilSec?: number;
  // Every piece within plus or minus this gradient, percent.
  maxGradePct: number;
  // Highest minus lowest smoothed pace over the block, percent of the mean.
  maxPaceSpreadPct: number;
  // Coefficient of variation of single pieces, percent: intervals the smoothing would even out stay out.
  maxPaceCvPct: number;
}

/**
 * Own assumptions: 15 minutes, after the first 10, 2% and 8%. (Nuuttila 2022 measured minute 5 to 10 of a flat warm-up
 * to keep drift out.) The spread is read on the smoothed pace: single pieces differ 15 to 20% on a flat easy run from
 * GPS and stride noise.
 */
export const EFFICIENCY_BLOCK: BlockOptions = { minSec: 15 * 60, afterSec: 10 * 60, maxGradePct: 2, maxPaceSpreadPct: 8, maxPaceCvPct: 8 };
/** Drift: 45 minutes after the warm start, 3%. */
export const DRIFT_BLOCK: BlockOptions = { minSec: 45 * 60, afterSec: 10 * 60, maxGradePct: 3, maxPaceSpreadPct: 8, maxPaceCvPct: 8 };
// Pieces smoothed over, centred, within eligible pieces (a hill never leaks in).
const PACE_SMOOTH_SLICES = 5;
/** A long run's efficiency is read on its first 40 minutes when flat. */
export const LONG_RUN_EFFICIENCY_WINDOW_SEC = 40 * 60;

export interface SteadyBlock {
  // Slice indexes, from inclusive, to exclusive.
  from: number;
  to: number;
  startSec: number;
  sec: number;
  distanceM: number;
  // Seconds per km over the block, and the time-weighted heart rate.
  paceSec: number;
  heartRate: number;
}

const slicePace = (s: DetailSlice): number | undefined => (s.distanceM > 0 && s.sec > 0 ? (s.sec / s.distanceM) * 1000 : undefined);

function startsOf(slices: DetailSlice[]): number[] {
  const starts: number[] = [];
  let t = 0;
  for (const s of slices) {
    starts.push(t);
    t += s.sec;
  }
  return starts;
}

export function steadyBlock(detail: ActivityDetail, opts: BlockOptions): SteadyBlock | undefined {
  const slices = detail.slices;
  const starts = startsOf(slices);
  const eligible = slices.map((s, i) => {
    const pace = slicePace(s);
    if (pace === undefined || s.heartRate === undefined) return false;
    if (starts[i] < opts.afterSec - 1) return false;
    if (opts.untilSec !== undefined && starts[i] + s.sec > opts.untilSec + 1) return false;
    return (Math.abs(s.gainM - s.lossM) / s.distanceM) * 100 <= opts.maxGradePct;
  });
  // Time over distance of up to five pieces around each, never across an ineligible piece.
  const half = Math.floor(PACE_SMOOTH_SLICES / 2);
  const smooth = slices.map((_, k) => {
    if (!eligible[k]) return undefined;
    let sec = slices[k].sec;
    let dist = slices[k].distanceM;
    for (const step of [-1, 1]) {
      for (let d = 1, m = k + step; d <= half && m >= 0 && m < slices.length && eligible[m]; d++, m += step) {
        sec += slices[m].sec;
        dist += slices[m].distanceM;
      }
    }
    return (sec / dist) * 1000;
  });
  let best: { from: number; to: number; sec: number } | undefined;
  for (let i = 0; i < slices.length; i++) {
    if (!eligible[i]) continue;
    let lo = Infinity;
    let hi = -Infinity;
    let sumSmooth = 0;
    let sumPace = 0;
    let sumSq = 0;
    let sec = 0;
    for (let j = i; j < slices.length && eligible[j]; j++) {
      const sm = smooth[j] as number;
      const nlo = Math.min(lo, sm);
      const nhi = Math.max(hi, sm);
      const n = j - i + 1;
      const mean = (sumSmooth + sm) / n;
      if (((nhi - nlo) / mean) * 100 > opts.maxPaceSpreadPct) break;
      lo = nlo;
      hi = nhi;
      sumSmooth += sm;
      const pace = slicePace(slices[j]) as number;
      sumPace += pace;
      sumSq += pace * pace;
      sec += slices[j].sec;
      if (sec < opts.minSec || (best && sec <= best.sec)) continue;
      const m = sumPace / n;
      const cv = (Math.sqrt(Math.max(0, sumSq / n - m * m)) / m) * 100;
      if (cv <= opts.maxPaceCvPct) best = { from: i, to: j + 1, sec };
    }
  }
  if (!best) return undefined;
  return blockOf(detail, best.from, best.to);
}

/** Why `steadyBlock` found nothing, for the words: a short run or a gap in the heart rate says nothing about the route. */
export function whyNoBlock(detail: ActivityDetail, opts: BlockOptions): 'tooShort' | 'noHeartRate' | 'noSteadyBlock' {
  const starts = startsOf(detail.slices);
  // Whole slices after the warm start only, as steadyBlock reads them.
  const usable = detail.slices.reduce((n, s, i) => (starts[i] < opts.afterSec - 1 ? n : n + s.sec), 0);
  if (usable < opts.minSec) return 'tooShort';
  const filled = { ...detail, slices: detail.slices.map((s) => ({ ...s, heartRate: s.heartRate ?? 1 })) };
  return steadyBlock(filled, opts) ? 'noHeartRate' : 'noSteadyBlock';
}

function blockOf(detail: ActivityDetail, from: number, to: number): SteadyBlock {
  const part = detail.slices.slice(from, to);
  const sec = part.reduce((n, s) => n + s.sec, 0);
  const distanceM = part.reduce((n, s) => n + s.distanceM, 0);
  const hr = part.reduce((n, s) => n + (s.heartRate ?? 0) * s.sec, 0) / sec;
  return { from, to, startSec: startsOf(detail.slices)[from], sec, distanceM, paceSec: (sec / distanceM) * 1000, heartRate: hr };
}

// Efficiency: pace at one heart rate.

export interface Efficiency {
  /** Seconds per km converted by simple proportion (as aerobicTrend.ts): for comparison, not one number. */
  paceAtRefSec: number;
  blockMinutes: number;
  blockPaceSec: number;
  blockHeartRate: number;
}

const BELOW_ZONE_BPM = 15;

/** `zone` is zone 2 in bpm when known; the block lies in it or up to 15 beats under it. */
export function efficiencyOf(detail: ActivityDetail | undefined, referenceHr: number, zone?: [number, number], options: BlockOptions = EFFICIENCY_BLOCK): Efficiency | NotAvailable {
  if (!detail) return { unavailable: 'noDetail' };
  if (detail.quality.heartRateCoveragePct < 80) return { unavailable: 'noHeartRate' };
  const block = steadyBlock(detail, options);
  if (!block) return { unavailable: 'noSteadyBlock' };
  if (zone && (block.heartRate < zone[0] - BELOW_ZONE_BPM || block.heartRate > zone[1])) return { unavailable: 'outsideZone' };
  if (referenceHr <= 0) return { unavailable: 'noHeartRate' };
  return {
    paceAtRefSec: block.paceSec * (block.heartRate / referenceHr),
    blockMinutes: Math.round(block.sec / 60),
    blockPaceSec: block.paceSec,
    blockHeartRate: block.heartRate,
  };
}

// Drift on a long run.

export interface Drift {
  /** Aerobic decoupling: fall of speed per heartbeat from first to second half, percent. Under 5 is a coach's
   * guideline, no measured limit. */
  percent: number;
  blockMinutes: number;
  firstHeartRate: number;
  secondHeartRate: number;
}

/** A run counts as long from this many moving seconds. */
export const LONG_RUN_SEC = 60 * 60;

export function driftOf(detail: ActivityDetail | undefined): Drift | NotAvailable {
  if (!detail) return { unavailable: 'noDetail' };
  if (detail.movingSec < LONG_RUN_SEC) return { unavailable: 'tooShort' };
  if (detail.quality.heartRateCoveragePct < 80) return { unavailable: 'noHeartRate' };
  const block = steadyBlock(detail, DRIFT_BLOCK);
  if (!block) return { unavailable: 'noSteadyBlock' };
  const part = detail.slices.slice(block.from, block.to);
  const half = block.sec / 2;
  let t = 0;
  const first: DetailSlice[] = [];
  const second: DetailSlice[] = [];
  for (const s of part) {
    (t + s.sec / 2 < half ? first : second).push(s);
    t += s.sec;
  }
  const ef = (xs: DetailSlice[]) => {
    const sec = xs.reduce((n, s) => n + s.sec, 0);
    const dist = xs.reduce((n, s) => n + s.distanceM, 0);
    const hr = xs.reduce((n, s) => n + (s.heartRate ?? 0) * s.sec, 0) / sec;
    return { ef: dist / sec / hr, hr };
  };
  const a = ef(first);
  const b = ef(second);
  return {
    percent: ((a.ef - b.ef) / a.ef) * 100,
    blockMinutes: Math.round(block.sec / 60),
    firstHeartRate: a.hr,
    secondHeartRate: b.hr,
  };
}

// Climbs and descents.

type HillClass = 'heuvel' | 'klim';

export interface ClimbFact {
  klass: HillClass;
  metres: number;
  sec: number;
  metresPerHour: number;
  gradientPct: number;
  /** Gradient class, four percent wide: 4 means 4 to 8. */
  gradeFrom: number;
  heartRate?: number;
  cadence?: number;
}

export interface DescentFact {
  metres: number;
  sec: number;
  metresPerHour: number;
  gradientPct: number;
  heartRate?: number;
  cadence?: number;
  // The last third against the first inside one descent. Facts only: no validated measure for controlled
  // descending.
  speedChangePct?: number;
  cadenceChange?: number;
  heartRateChange?: number;
}

// A hill: 50 m, 4 minutes and 4%. A climb: 150 m and 8 minutes. Own assumption.
const HILL_MIN = { metres: 50, sec: 240, gradientPct: 4 };
const CLIMB_MIN = { metres: 150, sec: 480 };
const GRADE_CLASS_WIDTH = 4;
/** Own climb against the source: beyond the margin and 20 m apart (gainDisagreement; on flat ground a
 * percentage says little) the altitude is not trusted; the margin is wide because a corrected altitude can
 * differ. Hills and descents come from the same own count, so both sides are checked for both counter marks. */
export const ALTITUDE_DISTRUST: { old: readonly GainSide[]; counted: readonly GainSide[] } = { old: ['low', 'high'], counted: ['low', 'high'] };
export const altitudeTrusted = (d: ActivityDetail): boolean => {
  const apart = gainDisagreement(d.quality.gainAgreementPct, ownGainOf(d));
  return apart === undefined || !gainSidesFor(d.counter, ALTITUDE_DISTRUST).includes(apart);
};

export function climbsOf(detail: ActivityDetail | undefined): ClimbFact[] | NotAvailable {
  if (!detail) return { unavailable: 'noDetail' };
  if (!altitudeTrusted(detail)) return { unavailable: 'altitudeDisagrees' };
  const out: ClimbFact[] = [];
  for (const s of detail.stretches) {
    if (s.kind !== 'climb' || s.metres < HILL_MIN.metres || s.sec < HILL_MIN.sec || s.gradientPct < HILL_MIN.gradientPct) continue;
    out.push({
      klass: s.metres >= CLIMB_MIN.metres && s.sec >= CLIMB_MIN.sec ? 'klim' : 'heuvel',
      metres: s.metres,
      sec: s.sec,
      metresPerHour: (s.metres / s.sec) * 3600,
      gradientPct: s.gradientPct,
      gradeFrom: Math.floor(s.gradientPct / GRADE_CLASS_WIDTH) * GRADE_CLASS_WIDTH,
      ...(s.heartRate !== undefined ? { heartRate: s.heartRate } : {}),
      ...(s.cadence !== undefined ? { cadence: s.cadence } : {}),
    });
  }
  return out;
}

function descentFact(s: TerrainStretch): DescentFact {
  const fact: DescentFact = {
    metres: s.metres,
    sec: s.sec,
    metresPerHour: (s.metres / s.sec) * 3600,
    gradientPct: s.gradientPct,
    ...(s.heartRate !== undefined ? { heartRate: s.heartRate } : {}),
    ...(s.cadence !== undefined ? { cadence: s.cadence } : {}),
  };
  const t = s.thirds;
  if (t && t.length === 3 && t[0].metresPerHour > 0) {
    fact.speedChangePct = ((t[2].metresPerHour - t[0].metresPerHour) / t[0].metresPerHour) * 100;
    if (t[0].cadence !== undefined && t[2].cadence !== undefined) fact.cadenceChange = t[2].cadence - t[0].cadence;
    if (t[0].heartRate !== undefined && t[2].heartRate !== undefined) fact.heartRateChange = t[2].heartRate - t[0].heartRate;
  }
  return fact;
}

export function descentsOf(detail: ActivityDetail | undefined): DescentFact[] | NotAvailable {
  if (!detail) return { unavailable: 'noDetail' };
  if (!altitudeTrusted(detail)) return { unavailable: 'altitudeDisagrees' };
  return detail.stretches.filter((s) => s.kind === 'descent' && s.metres >= HILL_MIN.metres && s.sec >= HILL_MIN.sec).map(descentFact);
}

// Form: the first third against the last.

type FormSample = RunDynamics & { cadence?: number; paceSec: number };

export interface Form {
  first: FormSample;
  last: FormSample;
  /** Last third's pace against the first, percent; positive is slower. */
  paceChangePct: number;
  stanceChangePct?: number;
  stepChangePct?: number;
  cadenceChange?: number;
}

// Form is read within one run, which removes day and person noise (Zandbergen 2023): only when the pace
// changes less than 6% and on terrain that is not hilly.
const FORM_MAX_PACE_CHANGE_PCT = 6;
/** Too hilly for a verdict on pace or form, in own climb per km: 15 for logs without a mark (old dead
 * band), 20 for the current counter, which counts 3 to 6 m per km more
 * (2026-11-14-climbing-metres-after-step-1.md). */
export const VERDICT_MAX_CLIMB_PER_KM = { old: 15, counted: 20 } as const;
const FORM_MIN_SEC = 20 * 60;

function third(slices: DetailSlice[]): FormSample | undefined {
  const sec = slices.reduce((n, s) => n + s.sec, 0);
  const dist = slices.reduce((n, s) => n + s.distanceM, 0);
  if (sec <= 0 || dist <= 0) return undefined;
  const mean = (pick: (s: DetailSlice) => number | undefined): number | undefined => {
    let sum = 0;
    let covered = 0;
    for (const s of slices) {
      const v = pick(s);
      if (v !== undefined) {
        sum += v * s.sec;
        covered += s.sec;
      }
    }
    return covered >= sec / 2 ? sum / covered : undefined;
  };
  const sample: FormSample = { paceSec: (sec / dist) * 1000 };
  const put = <K extends keyof FormSample>(key: K, value: FormSample[K] | undefined) => {
    if (value !== undefined) sample[key] = value;
  };
  put('stanceTimeMs', mean((s) => s.dynamics?.stanceTimeMs));
  put('stepLengthM', mean((s) => s.dynamics?.stepLengthM));
  put('cadence', mean((s) => s.cadence));
  put('verticalOscillationMm', mean((s) => s.dynamics?.verticalOscillationMm));
  put('verticalRatioPct', mean((s) => s.dynamics?.verticalRatioPct));
  put('stanceBalanceLeftPct', mean((s) => s.dynamics?.stanceBalanceLeftPct));
  return sample;
}

export function formOf(detail: ActivityDetail | undefined): Form | NotAvailable {
  if (!detail) return { unavailable: 'noDetail' };
  if (detail.movingSec < FORM_MIN_SEC) return { unavailable: 'tooShort' };
  const slices = detail.slices;
  const km = slices.reduce((n, s) => n + s.distanceM, 0) / 1000;
  const gain = slices.reduce((n, s) => n + s.gainM, 0);
  // The pieces come from `detail`, so its mark picks the limit.
  if (km <= 0 || gain / km > climbLimitFor(detail.counter, VERDICT_MAX_CLIMB_PER_KM)) return { unavailable: 'hilly' };
  const k = Math.floor(slices.length / 3);
  const first = third(slices.slice(0, k));
  const last = third(slices.slice(slices.length - k));
  if (!first || !last) return { unavailable: 'noDynamics' };
  const hasForm = (x: FormSample) => x.stanceTimeMs !== undefined || x.stepLengthM !== undefined || x.cadence !== undefined;
  if (!hasForm(first) || !hasForm(last)) return { unavailable: 'noDynamics' };
  const paceChangePct = ((last.paceSec - first.paceSec) / first.paceSec) * 100;
  if (Math.abs(paceChangePct) > FORM_MAX_PACE_CHANGE_PCT) return { unavailable: 'paceChanged' };
  const rel = (a?: number, b?: number) => (a !== undefined && b !== undefined && a > 0 ? ((b - a) / a) * 100 : undefined);
  const out: Form = { first, last, paceChangePct };
  const stance = rel(first.stanceTimeMs, last.stanceTimeMs);
  const step = rel(first.stepLengthM, last.stepLengthM);
  if (stance !== undefined) out.stanceChangePct = stance;
  if (step !== undefined) out.stepChangePct = step;
  if (first.cadence !== undefined && last.cadence !== undefined) out.cadenceChange = last.cadence - first.cadence;
  return out;
}
