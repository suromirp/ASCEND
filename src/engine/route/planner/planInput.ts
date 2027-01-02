// What one loop search gets and gives back, with the limits every part of it shares.

import type { NearbyTerrain, TerrainFailure } from '../../../models/nearbyTerrain';
import type { AvoidArea, HillKind, HillSpot, RouteFailure, RoutePoint, RouteProposal, RouteStyle, RouteTarget } from '../../../models/route';

// At most this many route planner calls per loop type: the public service is run by volunteers.
export const MAX_ROUTE_CALLS = 3;
// A round loop on time may take one more, and out and back then one less, so a search never asks more than before.
export const MAX_TIMED_LOOP_CALLS = 4;
// For hill repeats the round loop is only the reserve, and the search for the slope still has to come.
export const MAX_RESERVE_LOOP_CALLS = 2;
// Below this height a hill is not worth repeating.
export const MIN_CLIMB_M = 10;
// Below this ascent the training asks no height, so no hill is searched.
export const MIN_ASCENT_TARGET_M = 20;

// More climb per kilometre than this is no flat route any more.
const FLAT_M_PER_KM = 10;

/** Whether a route or a run has too much climb to be called flat. */
export function isHilly(ascentM: number, distanceM: number): boolean {
  return ascentM >= MIN_ASCENT_TARGET_M && ascentM > FLAT_M_PER_KM * (distanceM / 1000);
}
export const MAX_REPEATS = 20;
export const MAX_VIAS = 8;
// Within this distance deviation a loop is good enough and no more calls are made.
export const CLOSE_ENOUGH = 0.12;
// Below this share of the training's ascent a loop misses the height.
export const SHORT_ASCENT = 0.75;
// A loop more than this share short counts as failed and the search goes on. Longer is allowed
// up to CLOSE_ENOUGH.
export const SHORT_LIMIT = 0.1;
// Below this share of the asked distance a proposal is too far off to show beside another.
export const FAR_OFF = 0.7;

export interface PlanInput {
  start: RoutePoint;
  target: RouteTarget;
  terrain?: NearbyTerrain;
  // The start point is a real point of the user (Precise): the loop starts and ends exactly
  // there.
  anchor?: boolean;
  // Stretches to avoid. A point inside is no target, the planner gets them, and a loop through
  // one does not count.
  avoid?: AvoidArea[];
  // Clock for the age of the map; defaults to now.
  now?: Date;
  // Out and back with a choice: starts at the foot of the steepest hill and returns both
  // outcomes (RoutePlans.choices). Without: the smaller of the two sums.
  loop?: LoopOptions;
  // The hill the loop starts at. A run on time that asks climb, and is no hill training, then goes over it as often as
  // its time allows; `hillKind` is the one that shows first.
  hill?: HillSpot;
  hillKind?: HillKind;
  // A loop the moment the planner has it, while it searches on. `fits`: nothing more is asked of this one.
  // Both routes over the hill, before `onLoop` names one.
  onHill?: (both: Record<HillKind, RouteProposal>) => void;
  onLoop?: (style: RouteStyle, proposal: RouteProposal, fits: boolean) => void;
}

// What wins for a one-hill loop: the training's ascent (longer) or the distance (less ascent).
export type LoopPriority = 'ascent' | 'distance';
// Which side the ascent may deviate when not exact: 'more' (advice) up to ASCENT_LEAN_MAX over,
// 'exact' closest, 'less' under. Changes only the loop choice, never the training or goal.
export type AscentLean = 'more' | 'exact' | 'less';
export const ADVISED_ASCENT_LEAN: AscentLean = 'more';
// Up to this much over the training's ascent still counts as a hit with 'more' (under with
// 'less').
export const ASCENT_LEAN_MAX = 0.1;
export interface LoopOptions {
  priority: LoopPriority;
  // Allowed drive to the foot of the hill in minutes. 0: walk only; undefined: no limit.
  driveLimitMin?: number;
  // How many times the training distance a loop may become to reach the height
  // (engine/route/routeClimbPlan.ts#resolveAscentLength). Undefined: MAX_LOOP_DISTANCE_FACTOR.
  maxLengthFactor?: number;
  // Undefined: ADVISED_ASCENT_LEAN.
  ascentLean?: AscentLean;
}

// `at: 'start'`: no path at the start point itself, so another loop is pointless. `farOff`:
// there was a loop, but far under the distance while another proposal fits.
// `unstepped`: left out after Langer or Korter because it is not clearly longer or shorter; it says nothing.
export type PlanOutcome = { ok: true; proposal: RouteProposal } | { ok: false; reason: RouteFailure | 'nothing' | 'noElevation'; at?: 'start'; farOff?: true; unstepped?: true };

// What the search area of the map holds. In memory only, for the explanation in the panel.
export interface TerrainFound {
  // Hills with a known height of at least MIN_CLIMB_M.
  hills: number;
  // Hills of unknown height: not counted as hills.
  unknown: number;
  // Hills with a known height under MIN_CLIMB_M above the place, or below it.
  lower: number;
  tallestM?: number;
  radiusM: number;
}

export interface RoutePlans {
  simple: PlanOutcome;
  adventure: PlanOutcome;
  // Absent when the map did not answer: then nothing was counted, not even zero.
  found?: TerrainFound;
  // The area map was missing ('none') or older than MAP_OLD_DAYS ('old'); absent when current.
  map?: 'none' | 'old';
  // With map 'none': why the map did not arrive; filled by storage/route/routeProposal.ts.
  mapFailure?: TerrainFailure;
  // A notice about the whole search, such as no path at the start point.
  notice?: string;
  // With PlanInput.loop: out and back for both choices and the round loop as it came, for
  // plansWithPriority.
  choices?: { simple: Record<LoopPriority, PlanOutcome>; adventure: PlanOutcome };
  // Both routes over the hill you start at, when the time gives two that differ; `simple` is then one of them.
  hill?: Record<HillKind, RouteProposal>;
  // The search still runs: these are the loops so far (engine/route/earlyLoop.ts).
  more?: true;
  // The loop that was on the screen first stays the proposal; `better` is one that fits clearly better, which only a
  // tap takes. Without a proposal it is the loop of the other kind.
  shown?: RouteStyle;
  better?: { style: RouteStyle; proposal?: RouteProposal };
}

// For a walk the asked ascent can exceed what the planner aims at (`ascentM`,
// engine/goals/hikeTarget.ts): a sentence never quotes the reduced number as the training's.
export const askedAscent = (target: RouteTarget): number => target.askedAscentM ?? target.ascentM;
