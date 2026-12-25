// What a hiking session asks of a loop, and how long a loop takes. A hike is a duration, not a distance. The time
// follows the walking norm (goalRoute.ts#estimatedHikingMinutes) or, with enough climbs of your own, your own rates
// up and down. A pack never changes the loop, only the time, and only on your own rates: a surcharge on the norm
// would be an assumption. Nothing is planned here.

import { NORM_DOWN_MPH, NORM_UP_MPH, type ClimbPace, type ClimbPaceState, type HikeDay, type PackOptions } from '../running/climbPace';
import type { WalkRates } from '../../models/route';

// Flat walking stays on the norm, also at your own pace, the same as in climbPace.ts.
const WALK_FLAT_KMH = 4;
// Climbing and descending together take at most this share of the duration. An assumption of our own, against loops
// without a flat part.
const MAX_CLIMB_SHARE = 2 / 3;
// Rounded down, so that the climb never goes over what fits in the duration.
const ASCENT_STEP_M = 5;
// The same step as for a running session (routeTarget.ts).
const DISTANCE_STEP_KM = 0.5;

/** The pace for hiking routes: your own climbing pace when it is known (the advice), or always the norm. */
export type WalkPaceChoice = 'own' | 'norm';
export const resolveWalkPace = (raw: unknown): WalkPaceChoice => (raw === 'norm' ? 'norm' : 'own');

/**
 * When duration and climb clash: the duration first (the advice), or the climb first. Anything unknown is the advice.
 */
export type WalkClashChoice = 'duration' | 'ascent';
export const resolveWalkClash = (raw: unknown): WalkClashChoice => (raw === 'ascent' ? 'ascent' : 'duration');

export type { WalkRates } from '../../models/route';

export const NORM_WALK_RATES: Readonly<WalkRates> = { flatKmh: WALK_FLAT_KMH, upMph: NORM_UP_MPH, downMph: NORM_DOWN_MPH, basis: 'norm' };

const finitePositive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
// Anything that is not a positive number counts as zero, so that a time or a distance is never NaN.
const nonNegative = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

// How much slower with this pack than on your measured climbs, never faster than measured. The same rule as
// climbPace.ts#packFactor, which is not exported; hikeTarget.test.ts keeps the two equal.
function packSlowdown(pace: ClimbPace, options: PackOptions): number | undefined {
  const { packKg, bodyKg } = options;
  if (!finitePositive(packKg) || !finitePositive(bodyKg) || pace.packKg === undefined || !(pace.packKg >= 0)) return undefined;
  return Math.max(1, (bodyKg + packKg) / (bodyKg + pace.packKg));
}

/**
 * The rates a loop is calculated with: your own when there are enough climbs and the choice allows it, otherwise the
 * norm without a pack.
 */
export function walkRates(state: ClimbPaceState | undefined, options: PackOptions & { pace?: unknown } = {}): WalkRates {
  if (resolveWalkPace(options.pace) === 'norm' || state?.state !== 'enough') return { ...NORM_WALK_RATES };
  const pace = state.pace;
  const factor = packSlowdown(pace, options);
  const f = factor ?? 1;
  const upMph = pace.upMph / f;
  const downMph = (finitePositive(pace.downMph) ? pace.downMph : NORM_DOWN_MPH) / f;
  if (!finitePositive(upMph) || !finitePositive(downMph)) return { ...NORM_WALK_RATES };
  return { flatKmh: WALK_FLAT_KMH, upMph, downMph, basis: 'own', ...(factor !== undefined ? { packKg: options.packKg } : {}) };
}

const usable = (rates: WalkRates | undefined): WalkRates =>
  rates && finitePositive(rates.flatKmh) && finitePositive(rates.upMph) && finitePositive(rates.downMph) ? rates : NORM_WALK_RATES;

/**
 * In minutes, without breaks. The same sum as climbPace.ts#dinHours. On the norm it gives the minutes of
 * goalRoute.ts#estimatedHikingMinutes, which also rounds to 5.
 */
export function hikeMinutes(day: HikeDay, rates: WalkRates = NORM_WALK_RATES): number {
  const r = usable(rates);
  const horizontal = nonNegative(day.km) / r.flatKmh;
  const vertical = nonNegative(day.up) / r.upMph + nonNegative(day.down) / r.downMph;
  return (Math.max(horizontal, vertical) + Math.min(horizontal, vertical) / 2) * 60;
}

export interface WalkTarget {
  /** The duration of the session. */
  minutes: number;
  /** The distance of the loop, on half a kilometre. */
  distanceKm: number;
  /** The climb the loop aims at. It goes down as much as it goes up, because a loop ends where it began. */
  ascentM: number;
  /** What the session asks, or 0 when it asks for no climb. */
  askedAscentM: number;
  /** The most climbing that fits in the duration. */
  maxAscentM: number;
  /** Whether the climb that the session asks fits in the duration. */
  fits: boolean;
  /**
   * The time of this target at these rates. Duration first: equal to the duration, apart from rounding. Climb first:
   * longer when the climb does not fit in the duration.
   */
  loopMinutes: number;
}

/** From minutes and an asked climb to a distance and the climb that fits. */
export function walkTarget(minutes: number, askedAscentM: number | undefined, rates: WalkRates = NORM_WALK_RATES, clash: unknown = 'duration'): WalkTarget {
  const r = usable(rates);
  const total = nonNegative(minutes);
  const asked = nonNegative(askedAscentM);
  const hours = total / 60;
  // Hours per metre, up and down again.
  const perMetre = 1 / r.upMph + 1 / r.downMph;
  const maxAscentM = Math.floor((hours * MAX_CLIMB_SHARE) / perMetre / ASCENT_STEP_M + 1e-9) * ASCENT_STEP_M;
  const fits = asked <= maxAscentM;
  const ascentFirst = resolveWalkClash(clash) === 'ascent';
  const ascentM = fits || ascentFirst ? asked : maxAscentM;
  const vertical = ascentM * perMetre;
  // The norm turned around. With the flat part as the larger one: duration = flat + climb / 2. With the climb as the
  // larger one, which only happens with the climb first: duration = climb + flat / 2. A climb that does not even fit
  // in the whole duration leaves no flat part.
  const flatHours = vertical <= hours * MAX_CLIMB_SHARE ? hours - vertical / 2 : vertical <= hours ? 2 * (hours - vertical) : 0;
  const distanceKm = Math.round((Math.max(0, flatHours) * r.flatKmh) / DISTANCE_STEP_KM) * DISTANCE_STEP_KM;
  const loopMinutes = hikeMinutes({ km: distanceKm, up: ascentM, down: ascentM }, r);
  return { minutes: total, distanceKm, ascentM, askedAscentM: asked, maxAscentM, fits, loopMinutes };
}

/** "45 minuten", "3 uur", "3 uur 5": on 5 minutes, and never NaN. */
export function walkTimeText(minutes: number): string {
  const m = Math.round(nonNegative(minutes) / 5) * 5;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${m} minuten`;
  return rest === 0 ? `${h} uur` : `${h} uur ${rest}`;
}
