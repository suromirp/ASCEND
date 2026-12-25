import type { SetLog } from '../../../../models/sessionMeasures';
import { daysBetween } from '../../../../utils/dates';
import { isWorkSet } from '../../session/workSets';
import { externalFromLoad } from '../strengthWeights';
import { median } from '../../../../utils/stats';
import { askedReps, belowPrescription, confirmedFlags, confirmedRir, type ConfirmContext } from '../../session/assumedSets';
import { EPLEY_DIVISOR, setLoad, estimateSet, sessionStrength, type LoadContext } from './setEstimate';

// KR-3: the share of the way the smoothed number moves to that of today.
const K_UP = 0.5;
const K_DOWN = 0.25;
const K_DOWN_TWICE = 0.5;
const K_DOWN_TIRED = 0.1;
const K_AFTER_BREAK = 0.7;
export const BREAK_DAYS = 21;
// A day counts as bad when it is more than 1% under the smoothed number.
const BAD_DAY_MARGIN = 0.99;

// The rep ranges, as bands of three reps around these centres. When the plan gives no range it is derived from what
// was done: the middle of the first training, snapped to the nearest band (halfway goes up: 11 reps is the bottom of
// 11 to 13), and moved only after two trainings in a row outside it.
const RANGE_CENTRES = [4, 6, 8, 10, 12, 15, 18];
export const DEFAULT_RIR = 2;

// The load at which `reps` reps with `rir` left are what you can do.
function loadForReps(strengthKg: number, reps: number, rir: number): number {
  return strengthKg / (1 + (reps + rir) / EPLEY_DIVISOR);
}

export interface SessionInput {
  date: string;
  sets: SetLog[];
  /**
   * The legs were tired from a mountain hike, a long or hard run, or by the leg index (strengthHistory.ts decides).
   */
  legsTired?: boolean;
  /** Sets were done in turns with an exercise for the same muscles (supersetFatigue.ts). */
  partnerTired?: boolean;
  /** The gym profile this training was done in. Absent: unknown. */
  gymProfileId?: string;
  /**
   * The log comes from a source that logs the total of two dumbbells (MacroFactor, `logOrigin`). Derived when the
   * history is read, never stored.
   */
  totalSource?: true;
  /** Read as the total of two dumbbells, because your own logs are totals (`onDumbbellBasis`). Never stored. */
  asTotal?: true;
  /** Read as the weight of one dumbbell next to such a source (`onDumbbellBasis`). Never stored. */
  perHand?: true;
}

type SmoothNote = 'none' | 'start' | 'up' | 'down' | 'down_twice' | 'legs' | 'partner' | 'restart';

export interface TopSet {
  weightKg: number;
  reps: number;
  rir?: number;
  /** The RIR was the aim and not felt (SetLog.rirAssumed): "Forge rekent mee" makes no step on it. */
  rirAssumed?: true;
  /** An assumed set that went as asked ("bevestigd", assumedSets.ts). Only with the setting on. */
  confirmed?: true;
  /**
   * The RIR a confirmed set counts with (`confirmedRir`: half the extra reps off the aim). The strength and the step
   * read the same number, so they never read one set in two ways.
   */
  confirmedRir?: number;
  loadKg: number;
}

export interface SessionPoint {
  date: string;
  /** KR-2, this training. */
  value?: number;
  /** KR-3, after this training. Absent until there is a first estimate. */
  smoothed?: number;
  k?: number;
  note: SmoothNote;
  legsTired: boolean;
  // The first training in a row with such a superset; from the second on it counts as always.
  partnerTired?: true;
  /** The heaviest working set (most load, then most reps). */
  top?: TopSet;
  workSets: SetLog[];
  /**
   * With "Afvinken telt als het doel": per working set, in the order of `workSets`, the RIR it counts with when it is
   * confirmed, undefined when it is not. Absent with the setting off.
   */
  workConfirmedRir?: (number | undefined)[];
  /**
   * Reps to failure that were expected from the smoothed number before this training minus what the top set showed.
   * Positive is under expectation.
   */
  shortfall?: number;
}

export function topSetOf(sets: SetLog[], ctx: LoadContext, confirmed?: boolean[], rangeLow?: number): TopSet | undefined {
  let best: TopSet | undefined;
  for (const [i, s] of sets.entries()) {
    if (!isWorkSet(s) || s.reps <= 0) continue;
    const loadKg = setLoad(s, ctx);
    if (loadKg === undefined) continue;
    if (!best || loadKg > best.loadKg || (loadKg === best.loadKg && s.reps > best.reps)) {
      best = { weightKg: s.weightKg ?? 0, reps: s.reps, ...(s.rir !== undefined ? { rir: s.rir } : {}), ...(s.rirAssumed ? { rirAssumed: true as const } : {}), ...(confirmed?.[i] ? { confirmed: true as const, confirmedRir: confirmedRir(s, rangeLow) } : {}), loadKg };
    }
  }
  return best;
}

// The confirm context of a history: the bottom of the range from the caller, or derived from what was done.
function confirmContext(sessions: SessionInput[], ctx: LoadContext): ConfirmContext | undefined {
  if (!ctx.confirm) return undefined;
  const rangeLow = ctx.confirm.rangeLow ?? deriveRange(analyseSessions(sessions, { ...ctx, confirm: undefined })).low;
  return { rangeLow, loadOf: (s) => setLoad(s, ctx) };
}

// KR-2 with "Afvinken telt als het doel". Sets that are not confirmed count as they always did. A confirmed set is a
// lower bound and not a new measurement: with exactly the reps asked it holds the smoothed number (not down by
// rounding, not up); with more reps it counts with the RIR of `confirmedRir`, and only upward.
// It holds only on the weight of the prescription. A confirmed set on a weight Forge lowered during the training
// (`belowPrescription`), or in the first training after a break (`smoothed` is then undefined, because the
// prescription may have started lighter), counts as a measurement with that RIR instead.
function sessionValue(sets: SetLog[], ctx: LoadContext, flags: boolean[] | undefined, confirm: ConfirmContext | undefined, smoothed: number | undefined): number | undefined {
  if (!flags || !flags.some(Boolean)) return sessionStrength(sets, ctx);
  const rangeLow = confirm?.rangeLow;
  const plain = sessionStrength(sets.filter((_, i) => !flags[i]), ctx);
  let held: number | undefined;
  for (const [i, s] of sets.entries()) {
    if (!flags[i]) continue;
    const e = estimateSet({ ...s, rir: confirmedRir(s, rangeLow) }, ctx);
    if (!e) continue;
    const asked = askedReps(s, rangeLow) ?? s.reps;
    const holds = smoothed !== undefined && !belowPrescription(s, confirm ?? {});
    const v = !holds ? e.strengthKg : s.reps <= asked ? smoothed : Math.max(e.strengthKg, smoothed);
    held = held === undefined ? v : Math.max(held, v);
  }
  if (plain === undefined) return held;
  return held === undefined ? plain : Math.max(plain, held);
}

export function analyseSessions(sessions: SessionInput[], ctx: LoadContext): SessionPoint[] {
  const loadsLegs = !!ctx.exercise?.loadsLegs;
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  const points: SessionPoint[] = [];
  let smoothed: number | undefined;
  let badInARow = 0;
  let previousDate: string | undefined;
  let partnerBefore = false;
  const confirm = confirmContext(sessions, ctx);
  for (const s of sorted) {
    const workSets = s.sets.filter(isWorkSet);
    const flags = confirm ? confirmedFlags(s.sets, confirm) : undefined;
    const afterBreak = previousDate !== undefined && daysBetween(previousDate, s.date) > BREAK_DAYS;
    const value = sessionValue(s.sets, ctx, flags, confirm, afterBreak ? undefined : smoothed);
    const top = topSetOf(s.sets, ctx, flags, confirm?.rangeLow);
    const legsTired = !!s.legsTired && loadsLegs;
    // Only the first time in a row. After that the superset is how you train, and the weight has to follow it.
    const partnerTired = !!s.partnerTired && !partnerBefore;
    partnerBefore = !!s.partnerTired;
    const workConfirmedRir = flags ? s.sets.map((x, i) => (flags[i] ? confirmedRir(x, confirm?.rangeLow) : undefined)).filter((_, i) => isWorkSet(s.sets[i])) : undefined;
    const point: SessionPoint = { date: s.date, note: 'none', legsTired, ...(partnerTired ? { partnerTired: true as const } : {}), workSets, ...(workConfirmedRir ? { workConfirmedRir } : {}), ...(value !== undefined ? { value } : {}), ...(top ? { top } : {}) };
    if (smoothed !== undefined && top?.rir !== undefined) {
      point.shortfall = EPLEY_DIVISOR * (smoothed / top.loadKg - 1) - (top.reps + top.rir);
    }
    if (value !== undefined) {
      if (smoothed === undefined) {
        smoothed = value;
        point.note = 'start';
        point.k = 1;
      } else {
        let k: number;
        if (afterBreak) {
          k = K_AFTER_BREAK;
          point.note = 'restart';
          badInARow = 0;
        } else if (value >= smoothed) {
          k = K_UP;
          point.note = 'up';
          badInARow = 0;
        } else if (value < smoothed * BAD_DAY_MARGIN && (legsTired || partnerTired)) {
          // Tired legs or a new superset for the same muscles explain a bad day: it hardly counts, and it is not a bad day in a row.
          k = K_DOWN_TIRED;
          point.note = legsTired ? 'legs' : 'partner';
        } else if (value < smoothed * BAD_DAY_MARGIN) {
          badInARow++;
          k = badInARow >= 2 ? K_DOWN_TWICE : K_DOWN;
          point.note = badInARow >= 2 ? 'down_twice' : 'down';
        } else {
          k = K_DOWN;
          point.note = 'down';
        }
        point.k = k;
        smoothed = smoothed + k * (value - smoothed);
      }
    }
    if (smoothed !== undefined) point.smoothed = smoothed;
    points.push(point);
    previousDate = s.date;
  }
  return points;
}

export interface RepRange {
  low: number;
  high: number;
  rir: number;
}

function snapToBand(reps: number): number {
  return RANGE_CENTRES.reduce((best, c) => (Math.abs(c - reps) <= Math.abs(best - reps) ? c : best), RANGE_CENTRES[0]);
}

/**
 * The band is sticky: it is set by the first training and moves only when the middle of two trainings in a row lies
 * outside it, on the same side. One training with more reps does not move it; the weight goes up instead.
 */
export function deriveRange(points: SessionPoint[]): RepRange {
  const medians = points.map((p) => p.workSets.map((s) => s.reps).filter((r) => r > 0)).filter((r) => r.length > 0).map(median);
  let centre = medians.length > 0 ? snapToBand(medians[0]) : 10;
  for (let i = 1; i < medians.length; i++) {
    const side = (m: number) => (m < centre - 1 ? -1 : m > centre + 1 ? 1 : 0);
    if (side(medians[i]) !== 0 && side(medians[i]) === side(medians[i - 1])) centre = snapToBand(medians[i]);
  }
  const rirs = points.slice(-2).flatMap((p) => p.workSets).map((s) => s.rir).filter((r): r is number => r !== undefined);
  const rir = rirs.length > 0 ? Math.min(3, Math.max(1, Math.round(median(rirs)))) : DEFAULT_RIR;
  return { low: centre - 1, high: centre + 1, rir };
}

/**
 * The weight (as logged) you can handle for the middle of the range with its reps in reserve: "nu ongeveer 50 kg voor
 * 10 herhalingen met 2 over". The chart on the page Kracht shows this and not the estimate.
 */
export function referenceWeight(strengthKg: number, range: RepRange, ctx: LoadContext, assistSign = -1): { weightKg: number; reps: number } | undefined {
  const reps = Math.round((range.low + range.high) / 2);
  const load = loadForReps(strengthKg, reps, range.rir);
  const external = externalFromLoad(ctx.exercise, load, ctx.bodyKg, assistSign, ctx.dumbbellTotal);
  if (external === undefined) return undefined;
  return { weightKg: Math.round(external * 2) / 2, reps };
}
