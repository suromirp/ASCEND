// One elevation counter for planned lines and for what you walked. It uses true hysteresis: a
// climb counts once it reaches the threshold, then from the real valley to the real top, so no
// threshold is lost per climb. Movement below the threshold is noise.

import { routeWayText } from '../../text/routeWay';
import { isNum } from '../../utils/guards';
import { formatNumberNL } from '../../utils/number';

// Where heights come from. `mountain` is a 30 m model in the mountains.
export type ElevationSource = 'watch' | 'lidar' | 'model30' | 'mountain';

// Threshold in metres per source: barometer watch 2, lidar ground 2, 30 m model (BRouter,
// Valhalla) 5, the same in the mountains 10.
export const ELEVATION_THRESHOLD_M: Record<ElevationSource, number> = { watch: 2, lidar: 2, model30: 5, mountain: 10 };

// Below this total nobody knows it to within 20 m: then it is called nearly flat, without a
// number.
export const NEARLY_FLAT_M = 40;

// A 30 m model line with this much between lowest and highest point counts as mountains (our own
// assumption).
const MOUNTAIN_RELIEF_M = 300;

// The counter mark on a log. A log without it was counted with the old 5 m dead band, which lost
// ten metres per climb and descent. A limit on own climb reads the mark through climbLimitFor,
// never by comparing with 2.
export const ELEVATION_COUNTER = 2;

// No mark, or not a whole number from 2 up, is the old count: undefined. A higher number comes
// from a newer app, a count that is neither old nor ours.
export function counterMark(counter: unknown): number | undefined {
  return typeof counter === 'number' && Number.isInteger(counter) && counter >= ELEVATION_COUNTER ? counter : undefined;
}

// A limit on own climb for the count of this log: `old` without a mark, `counted` for this app's
// mark. An unknown newer mark gets the lower of the two, so a log rather counts as hilly than
// wrongly flat.
export function climbLimitFor(counter: unknown, limits: { old: number; counted: number }): number {
  const mark = counterMark(counter);
  if (mark === undefined) return limits.old;
  if (mark === ELEVATION_COUNTER) return limits.counted;
  return Math.min(limits.old, limits.counted);
}

// Which side of the margin lets a rule count, per count of the field. An unknown newer mark gets
// both sides.
export type GainSide = 'low' | 'high';
export function gainSidesFor(counter: unknown, sides: { old: readonly GainSide[]; counted: readonly GainSide[] }): readonly GainSide[] {
  const mark = counterMark(counter);
  if (mark === undefined) return sides.old;
  if (mark === ELEVATION_COUNTER) return sides.counted;
  return [...new Set([...sides.old, ...sides.counted])];
}

// Two own counts compare only when counted the same way: both unmarked or both with the same
// mark.
export function sameCounter(a: unknown, b: unknown): boolean {
  return counterMark(a) === counterMark(b);
}

// Own climb against the watch's: outside this percentage range and at least this many metres
// apart, the watch number does not count. The floor in metres is for flat land, where
// percentages say little.
const GAIN_AGREEMENT_RANGE: [number, number] = [60, 140];
export const GAIN_DISAGREEMENT_FLOOR_M = 20;

// 'low' when the own count is much lower than the watch, 'high' when much higher, undefined
// within the margin or when too close in metres. `ownGainM` is the sum over the same profile;
// `watchGainM` follows from the agreement when omitted. Without an own count only the percentage
// decides.
export function gainDisagreement(agreementPct: number | undefined, ownGainM: number, watchGainM?: number): 'low' | 'high' | undefined {
  if (agreementPct === undefined || !Number.isFinite(agreementPct)) return undefined;
  if (agreementPct >= GAIN_AGREEMENT_RANGE[0] && agreementPct <= GAIN_AGREEMENT_RANGE[1]) return undefined;
  const watch = watchGainM !== undefined && Number.isFinite(watchGainM) ? watchGainM : agreementPct > 0 && ownGainM > 0 ? (ownGainM * 100) / agreementPct : undefined;
  const apart = watch === undefined || !Number.isFinite(watch) ? Infinity : Math.abs(ownGainM - watch);
  if (apart < GAIN_DISAGREEMENT_FLOOR_M) return undefined;
  return agreementPct < GAIN_AGREEMENT_RANGE[0] ? 'low' : 'high';
}

// The sum of its slices.
export const ownGainOf = (detail: { slices: { gainM: number }[] }): number => detail.slices.reduce((n, s) => n + s.gainM, 0);

type Reading = number | null | undefined;

export const isNearlyFlat = (ascentM: number): boolean => !(ascentM >= NEARLY_FLAT_M);

// The climb of a loop in words, the same for a proposal and a saved route. Below about 40 m the
// figure is unreliable, so no number, unless the training asks climb.
export const climbFact = (ascentM: number, asksClimb: boolean): string =>
  !asksClimb && isNearlyFlat(ascentM) ? routeWayText.flat : routeWayText.ascentFact(formatNumberNL(Math.round(ascentM / 10) * 10, 0));

// A leg counts only once it moves at least `threshold` against the previous one. The first
// turning point is where the first leg began, the last the extreme of the last leg.
export function turningPoints(y: number[], threshold: number): number[] {
  if (y.length < 2) return [];
  const turning: number[] = [];
  let dir: 0 | 1 | -1 = 0;
  let minI = 0;
  let maxI = 0;
  let ext = 0;
  for (let k = 1; k < y.length; k++) {
    if (dir === 0) {
      if (y[k] < y[minI]) minI = k;
      if (y[k] > y[maxI]) maxI = k;
      // Strictly higher or lower: with a zero threshold an equal reading is no climb.
      if (y[k] > y[minI] && y[k] - y[minI] >= threshold) {
        dir = 1;
        turning.push(minI);
        ext = k;
      } else if (y[k] < y[maxI] && y[maxI] - y[k] >= threshold) {
        dir = -1;
        turning.push(maxI);
        ext = k;
      }
    } else if (dir === 1) {
      if (y[k] > y[ext]) ext = k;
      else if (y[ext] - y[k] >= threshold) {
        turning.push(ext);
        dir = -1;
        ext = k;
      }
    } else {
      if (y[k] < y[ext]) ext = k;
      else if (y[k] - y[ext] >= threshold) {
        turning.push(ext);
        dir = 1;
        ext = k;
      }
    }
  }
  if (dir !== 0) turning.push(ext);
  return turning;
}

// A threshold that is no number or below zero counts as zero.
const safe = (thresholdM: number) => (isNum(thresholdM) && thresholdM > 0 ? thresholdM : 0);

// Climb and descent in metres. A non-number (a gap) is skipped.
export function climbAndDescent(values: readonly Reading[], thresholdM: number): { ascentM: number; descentM: number } {
  const y = values.filter(isNum);
  const turning = turningPoints(y, safe(thresholdM));
  let ascentM = 0;
  let descentM = 0;
  for (let q = 1; q < turning.length; q++) {
    const d = y[turning[q]] - y[turning[q - 1]];
    if (d > 0) ascentM += d;
    else descentM -= d;
  }
  return { ascentM, descentM };
}

// The same count as a line of the series' length, so climb splits over kilometres or pieces
// without the parts adding up differently. Within a climb the line only rises, within a descent
// only falls. A gap holds the last value.
export function hysteresisLine(values: readonly Reading[], thresholdM: number): number[] {
  const out: number[] = new Array(values.length).fill(0);
  const at: number[] = [];
  const y: number[] = [];
  values.forEach((v, i) => {
    if (isNum(v)) {
      at.push(i);
      y.push(v);
    }
  });
  if (y.length === 0) return out;
  const turning = turningPoints(y, safe(thresholdM));
  // The line on the readings themselves.
  const line: number[] = new Array(y.length).fill(turning.length > 0 ? y[turning[0]] : y[0]);
  for (let q = 1; q < turning.length; q++) {
    const a = turning[q - 1];
    const b = turning[q];
    const up = y[b] > y[a];
    let level = y[a];
    for (let k = a; k <= b; k++) {
      level = up ? Math.max(level, y[k]) : Math.min(level, y[k]);
      line[k] = level;
    }
  }
  // After the last turning point nothing counts.
  if (turning.length > 0) {
    const last = turning[turning.length - 1];
    for (let k = last + 1; k < y.length; k++) line[k] = y[last];
  }
  // Back to the series length: a gap holds the last value, a leading gap the first.
  let m = 0;
  for (let i = 0; i < values.length; i++) {
    while (m + 1 < at.length && at[m + 1] <= i) m++;
    out[i] = line[m];
  }
  return out;
}

// A watch writes height every second and a single reading can jump a metre or more; the series
// is averaged over this window in seconds first.
const WATCH_SMOOTH_SEC = 30;

// Centred moving average in time. A gap stays a gap and readings across a pause fall outside the
// window. If a time is not a number nothing is smoothed.
export function smoothOverTime(values: readonly Reading[], timesSec: readonly number[], windowSec: number): (number | null)[] {
  const n = values.length;
  const out: (number | null)[] = new Array(n).fill(null);
  if (timesSec.length < n || !timesSec.every(isNum) || !(windowSec > 0)) return values.map((v) => (isNum(v) ? v : null));
  const half = windowSec / 2;
  let lo = 0;
  let hi = 0;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    while (hi < n && timesSec[hi] <= timesSec[i] + half) {
      const v = values[hi];
      if (isNum(v)) {
        sum += v;
        count++;
      }
      hi++;
    }
    while (lo < i && timesSec[lo] < timesSec[i] - half) {
      const v = values[lo];
      if (isNum(v)) {
        sum -= v;
        count--;
      }
      lo++;
    }
    if (isNum(values[i]) && count > 0) out[i] = sum / count;
  }
  return out;
}

// The watch height line as the counter sees it: smoothed over 30 seconds, then counted with the
// watch threshold. Used for the profile, the kilometres and trimming.
export function watchLine(values: readonly Reading[], timesSec: readonly number[]): number[] {
  return hysteresisLine(smoothOverTime(values, timesSec, WATCH_SMOOTH_SEC), ELEVATION_THRESHOLD_M.watch);
}

// The threshold for a proposed loop line: 2 m with height from fine lidar ground
// (tileHeights.ts), also in the mountains, otherwise that of a 30 m model.
export function lineThresholdM(elevations: readonly Reading[], kind?: 'lidar' | 'model30'): number {
  return kind === 'lidar' ? ELEVATION_THRESHOLD_M.lidar : modelThresholdM(elevations);
}

// A 30 m model line: 5 m, or 10 m when it runs through mountains.
export function modelThresholdM(elevations: readonly Reading[]): number {
  let low = Infinity;
  let high = -Infinity;
  for (const e of elevations) {
    if (!isNum(e)) continue;
    if (e < low) low = e;
    if (e > high) high = e;
  }
  return high - low >= MOUNTAIN_RELIEF_M ? ELEVATION_THRESHOLD_M.mountain : ELEVATION_THRESHOLD_M.model30;
}
