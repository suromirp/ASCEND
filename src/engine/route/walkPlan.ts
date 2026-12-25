// A walk you plan yourself ("Wandeling plannen"), without a training: distance and optional
// ascent wish into a route target. No planned session, log or proposal: it plans and stores
// nothing. Pure.

import type { RouteTarget } from '../../models/route';
import { MIN_ASCENT_TARGET_M } from './planner/planInput';
import { MAX_ROUTE_KM, MIN_WALK_KM } from './routeTarget';
import { NORM_WALK_RATES, hikeMinutes, walkTimeText } from '../goals/hikeTarget';
import { formatNumberNL } from '../../utils/number';

// Distance chips; "Anders" is your own number.
export const WALK_KM_CHOICES = [3, 5, 8, 12] as const;
export type WalkKmChoice = (typeof WALK_KM_CHOICES)[number];
// Advice: five kilometres, a bit over an hour on the walking norm.
export const WALK_KM_ADVICE: WalkKmChoice = 5;

// The distance setting; absent or unknown is the advice.
export function resolveWalkKm(raw: unknown): WalkKmChoice {
  const n = typeof raw === 'string' ? Number(raw) : raw;
  return (WALK_KM_CHOICES as readonly unknown[]).includes(n) ? (n as WalkKmChoice) : WALK_KM_ADVICE;
}

// The ascent wish, or your own number.
export type WalkClimb = 'none' | 'flat' | 'hilly' | 'steep';
export const WALK_CLIMB_CHOICES: readonly WalkClimb[] = ['none', 'flat', 'hilly', 'steep'];
export const WALK_CLIMB_LABEL: Record<WalkClimb, string> = { none: 'Geen voorkeur', flat: 'Vlak', hilly: 'Heuvelig', steep: 'Pittig' };
// Metres of climb per kilometre: hilly is rolling, steep is real slopes.
const WALK_CLIMB_PER_KM: Record<'hilly' | 'steep', number> = { hilly: 10, steep: 25 };
// An own number stays within what a loop around you can give.
const MAX_WALK_ASCENT_M = 2000;

export interface WalkWish {
  km: number;
  climb: WalkClimb;
  // Your own ascent; wins over `climb`.
  ascentM?: number;
}

const clampKm = (km: number) => (Number.isFinite(km) ? Math.min(MAX_ROUTE_KM, Math.max(MIN_WALK_KM, Math.round(km * 2) / 2)) : WALK_KM_ADVICE);
const round10 = (m: number) => Math.round(m / 10) * 10;

// Ascent to aim for: none and flat give zero (the planner seeks flat), hilly and steep per km,
// never below the threshold at which hills are searched.
export function walkAscent(wish: WalkWish): number {
  if (wish.ascentM !== undefined && Number.isFinite(wish.ascentM)) return Math.min(MAX_WALK_ASCENT_M, Math.max(0, round10(wish.ascentM)));
  if (wish.climb === 'none' || wish.climb === 'flat') return 0;
  return Math.max(MIN_ASCENT_TARGET_M, round10(clampKm(wish.km) * WALK_CLIMB_PER_KM[wish.climb]));
}

// The search target. `plannedWalk` changes the words, `flat` weighs climb, no `minutes`:
// distance leads.
export function walkPlanTarget(wish: WalkWish): RouteTarget {
  const ascentM = walkAscent(wish);
  return {
    distanceKm: clampKm(wish.km),
    ascentM,
    plannedWalk: true,
    // A walk is no hill training: never the same hill up and down, always a round loop.
    ...(ascentM >= MIN_ASCENT_TARGET_M ? { hillRepeats: false } : {}),
    ...(wish.ascentM === undefined && wish.climb === 'flat' ? { flat: true } : {}),
  };
}

// Approximate duration on the walking norm (4 km/h without breaks), not your own climbing pace.
export function walkPlanMinutes(target: Pick<RouteTarget, 'distanceKm' | 'ascentM'>): number {
  return hikeMinutes({ km: target.distanceKm, up: target.ascentM, down: target.ascentM }, NORM_WALK_RATES);
}

// The line under the distance.
export function walkDurationLine(target: Pick<RouteTarget, 'distanceKm' | 'ascentM'>): string {
  return `Ongeveer ${walkTimeText(walkPlanMinutes(target))}, zonder pauzes.`;
}

// The line above the map, with ascent when asked.
export function walkPlanText(target: Pick<RouteTarget, 'distanceKm' | 'ascentM'>): string {
  const km = `${formatNumberNL(target.distanceKm, Number.isInteger(target.distanceKm) ? 0 : 1)} km`;
  const up = target.ascentM >= MIN_ASCENT_TARGET_M ? `, ${formatNumberNL(target.ascentM, 0)} hoogtemeters` : '';
  return `Je wandeling: ${km}${up}, ongeveer ${walkTimeText(walkPlanMinutes(target))}.`;
}

// Range texts for "Anders".
export const WALK_KM_RANGE_LINE = `Tussen ${formatNumberNL(MIN_WALK_KM, 0)} en ${formatNumberNL(MAX_ROUTE_KM, 0)} km.`;
export const WALK_ASCENT_RANGE_LINE = `Tot ${formatNumberNL(MAX_WALK_ASCENT_M, 0)} hoogtemeters.`;
export const validWalkKm = (km: number | undefined): km is number => km !== undefined && Number.isFinite(km) && km >= MIN_WALK_KM && km <= MAX_ROUTE_KM;
export const validWalkAscent = (m: number | undefined): m is number => m !== undefined && Number.isFinite(m) && m >= 0 && m <= MAX_WALK_ASCENT_M;

// Under the route: a walk is no training and does not enter the log by itself.
export const WALK_LOG_LINE = 'Gelopen? Log hem achteraf met de + op Vandaag: Training loggen, Wandelen.';
