// The time of a loop for a run. A run is planned in minutes, and a hilly loop takes longer than a flat one of the same
// length, so loops are compared on their length in flat kilometres: the distance plus what the climb costs.

import type { RouteProposal, RouteTarget } from '../../../models/route';
import { runRouteText } from '../../../text/runRoute';

// One metre of climb costs as much time as five metres on the flat, the way down on a loop counted in. Derived, between
// the measured 4.4 of a hilly road relay and 8 of fell races (Scarf 2007); the energy cost of the way up alone gives
// about 6 (Minetti 2002). Decision: ascend-admin/docs/decisions/2026-12-23-route-fits-the-time.md.
const CLIMB_FLAT_M = 5;

type Sized = Pick<RouteProposal, 'distanceM' | 'ascentM'>;

const climbM = (ascentM: number): number => (Number.isFinite(ascentM) && ascentM > 0 ? ascentM * CLIMB_FLAT_M : 0);

/** How far this would be on the flat in the same time, in metres. */
export const flatMeters = (p: Sized): number => p.distanceM + climbM(p.ascentM);

/** The distance that is left for a run of `flatKm` once its climb is counted. */
export const kmWithClimb = (flatKm: number, ascentM: number): number => flatKm - climbM(ascentM) / 1000;

/** The size of a loop in the measure of the training: flat metres for a run on time, else its distance. */
export const loopSize = (p: Sized, target: Pick<RouteTarget, 'run'>): number => (target.run?.flatKm !== undefined ? flatMeters(p) : p.distanceM);

/** What the training asks, in the same measure as `loopSize`. */
export const askedSize = (target: Pick<RouteTarget, 'run' | 'distanceKm'>): number => (target.run?.flatKm ?? target.distanceKm) * 1000;

/** The expected minutes of a loop for a run; undefined for a walk, which has its own sum. */
export function runMinutes(p: Sized, target: Pick<RouteTarget, 'run'> | undefined): number | undefined {
  return target?.run ? (flatMeters(p) / 1000) * (target.run.paceSecKm / 60) : undefined;
}

/** The minutes of the training, or of the length you moved it to; undefined when it asks a distance. */
export function askedRunMinutes({ run }: Pick<RouteTarget, 'run'>): number | undefined {
  if (run?.flatKm === undefined) return undefined;
  return Math.round(run.minutes !== undefined && !run.moved ? run.minutes : (run.flatKm * run.paceSecKm) / 60);
}

/** "35 minuten", "1 uur 15". */
export function minutesText(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  return runRouteText.time(Math.floor(m / 60), m % 60);
}

/** For a time that is only expected: on 5 minutes from an hour on. Under an hour that would hide a real difference. */
export const aboutMinutesText = (minutes: number): string => minutesText(minutes < 60 ? minutes : Math.round(minutes / 5) * 5);
