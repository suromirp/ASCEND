// Your own climbing pace with a backpack, from hikes and walks with climb (2026-11-01-data-opportunities-medium-work.md).
// The number is a median weighted by climbed metres, with the middle half as the band. It gives a time,
// never a percentage: "Klaar voor je doel" stays the one progress number. Six climbs from at least three
// trips, so one day does not decide it (six as in runTrends.ts). Pure.

import type { SessionLog } from '../../models/training';
import { climbsOf, descentsOf, isUnavailable } from './runMetrics';
import { isIndoorLog, isWalkOrTripLog } from '../history/sports';
import { addDays, formatHoursMinutesNL } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { estimatedHikingMinutes } from '../goals/goalRoute';

export const CLIMB_PACE_MIN = { climbs: 6, trips: 3 };
// A stretch counts from 100 metres and 8 percent, up and down: short or flat says little and the
// barometer is noisy.
const CLIMB_COUNTS = { metres: 100, gradientPct: 8 };
// Pack weight counts when it is known for at least three quarters of the climbs.
const PACK_KNOWN_SHARE = 0.75;
const CLIMB_WINDOW_DAYS = 365;
// Below this many own descents the norm holds for going down.
const DESCENT_MIN = 3;
// DIN 33466.
const NORM_FLAT_KMH = 4;
export const NORM_UP_MPH = 300;
export const NORM_DOWN_MPH = 500;
const BAND_STEP = 30;
const BAND_MIN = 60;

export interface ClimbPace {
  climbs: number;
  trips: number;
  /** Metres per hour up: the median and the slow and fast end of the middle half. */
  upMph: number;
  upSlow: number;
  upFast: number;
  descents: number;
  /** Only with at least DESCENT_MIN descents. */
  downMph?: number;
  downSlow?: number;
  downFast?: number;
  /** Mean pack weight on the climbs, when known for at least three quarters. */
  packKg?: number;
  /** Gradient of the climbs in whole percent. */
  gradeLow: number;
  gradeHigh: number;
  lastDate: string;
}

export type ClimbPaceState =
  | { state: 'enough'; pace: ClimbPace }
  | { state: 'notYet'; climbs: number; trips: number };

// The value below which `q` of the metres lie.
function weightedQuantile(items: { v: number; w: number }[], q: number): number {
  const sorted = [...items].sort((a, b) => a.v - b.v);
  const total = sorted.reduce((n, x) => n + x.w, 0);
  let cum = 0;
  for (const x of sorted) {
    cum += x.w;
    if (cum >= q * total) return x.v;
  }
  return sorted[sorted.length - 1].v;
}

const counts = (x: { metres: number; gradientPct: number }) => x.metres >= CLIMB_COUNTS.metres && x.gradientPct >= CLIMB_COUNTS.gradientPct;

const round10 = (v: number) => Math.round(v / 10) * 10;

/** Undefined without a single climb. */
export function climbPace(logs: readonly SessionLog[], today: string): ClimbPaceState | undefined {
  const since = addDays(today, -CLIMB_WINDOW_DAYS);
  const ups: { mph: number; metres: number; grade: number; pack?: number; date: string; logId: string }[] = [];
  const downs: { v: number; w: number }[] = [];
  for (const l of logs) {
    if (l.completedDate > today || l.completedDate < since) continue;
    if (!isWalkOrTripLog(l) || isIndoorLog(l)) continue;
    const pack = l.outdoorData?.backpackWeightKg;
    const c = climbsOf(l.detail);
    if (!isUnavailable(c)) for (const x of c.filter(counts)) ups.push({ mph: x.metresPerHour, metres: x.metres, grade: x.gradientPct, pack: pack && pack > 0 ? pack : undefined, date: l.completedDate, logId: l.id });
    const d = descentsOf(l.detail);
    if (!isUnavailable(d)) for (const x of d.filter(counts)) downs.push({ v: x.metresPerHour, w: x.metres });
  }
  if (ups.length === 0) return undefined;
  const trips = new Set(ups.map((u) => u.logId)).size;
  if (ups.length < CLIMB_PACE_MIN.climbs || trips < CLIMB_PACE_MIN.trips) return { state: 'notYet', climbs: ups.length, trips };
  const up = ups.map((u) => ({ v: u.mph, w: u.metres }));
  const down = downs;
  const packs = ups.map((u) => u.pack).filter((p): p is number => p !== undefined);
  const grades = ups.map((u) => u.grade);
  const pace: ClimbPace = {
    climbs: ups.length,
    trips,
    upMph: round10(weightedQuantile(up, 0.5)),
    upSlow: round10(weightedQuantile(up, 0.25)),
    upFast: round10(weightedQuantile(up, 0.75)),
    descents: down.length,
    ...(down.length >= DESCENT_MIN ? { downMph: round10(weightedQuantile(down, 0.5)), downSlow: round10(weightedQuantile(down, 0.25)), downFast: round10(weightedQuantile(down, 0.75)) } : {}),
    ...(packs.length >= ups.length * PACK_KNOWN_SHARE ? { packKg: Math.round((packs.reduce((a, b) => a + b, 0) / packs.length) * 10) / 10 } : {}),
    gradeLow: Math.round(Math.min(...grades)),
    gradeHigh: Math.round(Math.max(...grades)),
    lastDate: ups.map((u) => u.date).sort().at(-1)!,
  };
  return { state: 'enough', pace };
}

export interface HikeDay {
  km: number;
  up: number;
  down: number;
}

export interface PackOptions {
  /** Pack weight of the day or the goal, and body weight (weightTrend.ts#loadBodyKg). */
  packKg?: number;
  bodyKg?: number;
}

// How much slower with this pack than on the climbs, in proportion to body plus pack (Looney et al. 2021,
// moderate evidence). 1 or more, never faster than measured.
function packFactor(pace: ClimbPace, options: PackOptions): number {
  const { packKg, bodyKg } = options;
  // Without a known weight on the climbs, no conversion: counting unknown as 0 makes it too slow.
  if (!packKg || !bodyKg || bodyKg <= 0 || pace.packKg === undefined) return 1;
  return Math.max(1, (bodyKg + packKg) / (bodyKg + pace.packKg));
}

function dinHours(day: HikeDay, upMph: number, downMph: number): number {
  const horizontal = day.km / NORM_FLAT_KMH;
  const vertical = day.up / upMph + day.down / downMph;
  return Math.max(horizontal, vertical) + Math.min(horizontal, vertical) / 2;
}

export interface HikingBand {
  low: number;
  high: number;
  // The middle, to 5 minutes.
  mid: number;
}

/** A day at your own pace in minutes: a band of at least an hour in half hours, without breaks. */
export function ownHikingBand(pace: ClimbPace, day: HikeDay, options: PackOptions = {}): HikingBand {
  const f = packFactor(pace, options);
  const down = (v: number | undefined) => v ?? NORM_DOWN_MPH;
  const mid = dinHours(day, pace.upMph / f, down(pace.downMph) / f) * 60;
  const fast = dinHours(day, pace.upFast / f, down(pace.downFast) / f) * 60;
  const slow = dinHours(day, pace.upSlow / f, down(pace.downSlow) / f) * 60;
  let low = Math.floor(fast / BAND_STEP) * BAND_STEP;
  let high = Math.ceil(slow / BAND_STEP) * BAND_STEP;
  if (high - low < BAND_MIN) {
    low = Math.max(BAND_STEP, Math.round((mid - BAND_MIN / 2) / BAND_STEP) * BAND_STEP);
    high = low + BAND_MIN;
  }
  return { low, high, mid: Math.round(mid / 5) * 5 };
}

export type StageTimeEstimate =
  | { kind: 'own'; band: HikingBand; norm: number }
  | { kind: 'norm'; minutes: number };

/** At your own pace when there are enough climbs and "Etappetijd op je eigen tempo" is on, otherwise the
 * walking norm (DIN 33466, goalRoute.ts#estimatedHikingMinutes), with 4 km per hour on the flat. */
export function stageTimeEstimate(state: ClimbPaceState | undefined, day: HikeDay, options: PackOptions & { on?: boolean } = {}): StageTimeEstimate {
  const norm = estimatedHikingMinutes(day.km, day.up, day.down);
  if (options.on === false || state?.state !== 'enough') return { kind: 'norm', minutes: norm };
  return { kind: 'own', band: ownHikingBand(state.pace, day, options), norm };
}

/** "6,5 tot 7,5 uur". */
export function hoursBandText(band: Pick<HikingBand, 'low' | 'high'>): string {
  return `${formatNumberNL(band.low / 60, 1)} tot ${formatNumberNL(band.high / 60, 1)} uur`;
}

// The words.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What the number rests on: "Uit 6 klimmen in 3 tochten van het laatste jaar, ...". */
export function climbPaceBasisLine(pace: ClimbPace): string {
  const grade = pace.gradeLow === pace.gradeHigh ? `op hellingen van ongeveer ${pace.gradeLow} procent` : `op hellingen van ${pace.gradeLow} tot ${pace.gradeHigh} procent`;
  const pack = pace.packKg ? `, met gemiddeld ${formatNumberNL(pace.packKg, 1)} kg rugzak` : ', zonder bekend rugzakgewicht';
  return `Uit ${plural(pace.climbs, 'klim', 'klimmen')} in ${plural(pace.trips, 'tocht', 'tochten')} van het laatste jaar, ${grade}${pack}.`;
}

/** For a stage. Undefined with the old estimate: then the walking time of the site stays. */
export function stageOwnLine(estimate: StageTimeEstimate): string | undefined {
  return estimate.kind === 'own' ? `Op je eigen tempo ${hoursBandText(estimate.band)} lopen, zonder pauzes.` : undefined;
}

/** For an ordinary day of the main goal on Je stand. Undefined with the old estimate. */
export function goalDayOwnLine(estimate: StageTimeEstimate, day: HikeDay): string | undefined {
  if (estimate.kind !== 'own') return undefined;
  const route = `${formatNumberNL(day.km, 1)} km met ${formatNumberNL(day.up, 0)} m omhoog en ${formatNumberNL(day.down, 0)} m omlaag`;
  return `Een gewone dag van je hoofddoel is voor jou ${hoursBandText(estimate.band)} lopen: ${route}. De wandelnorm zegt ${formatHoursMinutesNL(estimate.norm)}.`;
}

/** Until there are enough climbs. */
export function climbPaceWaitLine(state: Extract<ClimbPaceState, { state: 'notYet' }>): string {
  return `Je eigen klimtempo zie je na ${CLIMB_PACE_MIN.climbs} klimmen van minstens 100 meter uit ${CLIMB_PACE_MIN.trips} tochten. Nu zijn het er ${state.climbs} uit ${plural(state.trips, 'tocht', 'tochten')}.`;
}
