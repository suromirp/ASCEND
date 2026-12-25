// Steps both loop types share while they call the route planner.

import type { TerrainFeature } from '../../../models/nearbyTerrain';
import type { RouteAnswer, RouteFailure, RoutePoint, RouteProposal, RoutedLine } from '../../../models/route';
import { crossesAny, tooTiny } from '../routeAdjust';
import { lineThresholdM } from '../elevation';
import { ascentOf, bigRoadMeters, deadEnds, lineLength, loopDeadEnds, metersBetween, repeatedShare } from '../routeGeometry';
import { type PlanInput, MIN_CLIMB_M, type AscentLean, ADVISED_ASCENT_LEAN } from './planInput';

// A loop over paths is longer than the straight line: an estimate, the planner gives the real
// length.
export const DETOUR = 1.3;
// When the line starts further than this from the start point (the planner starts on the nearest
// path), a straight stretch is added.
const START_SNAP_M = 10;
// From this distance to the nearest path the loop says so.
export const START_GAP_NOTE_M = 100;

export const routeOptions = (input: PlanInput) => (input.avoid && input.avoid.length > 0 ? { avoid: input.avoid } : undefined);
// A loop through an avoided stretch, or under 1 km after trimming, is no loop.
export const usable = (input: PlanInput, p: RouteProposal) => !crossesAny(p.points, input.avoid) && !tooTiny(p);

export const knownHill = (f: TerrainFeature) => f.kind === 'hill' && f.heightM !== undefined && f.heightM >= MIN_CLIMB_M;
export const unknownHill = (f: TerrainFeature) => f.kind === 'hill' && f.heightM === undefined;
export const usableHill = (f: TerrainFeature) => knownHill(f) || unknownHill(f);
export const reversed = (points: RoutePoint[]) => [...points].reverse();

// The planner's line starts on the nearest path, not at the start point. A straight stretch
// before (and after) anchors it; also returns the gap to the path.
export function anchorLine(points: RoutePoint[], start: RoutePoint, both: boolean): { points: RoutePoint[]; gapM: number } {
  if (points.length === 0) return { points, gapM: 0 };
  const stub = (near: RoutePoint): RoutePoint => (near.ele === undefined ? { lat: start.lat, lon: start.lon } : { lat: start.lat, lon: start.lon, ele: near.ele });
  const first = points[0];
  const last = points[points.length - 1];
  const gapM = metersBetween(start, first);
  const out = gapM > START_SNAP_M ? [stub(first), ...points] : [...points];
  if (both && metersBetween(start, last) > START_SNAP_M) out.push(stub(last));
  return { points: out, gapM };
}

export function proposal(style: RouteProposal['style'], line: RoutedLine, points: RoutePoint[], extra: Partial<RouteProposal> = {}): RouteProposal {
  // One threshold per planner line, also when the loop is a part of it.
  const ascentM = ascentOf(points, lineThresholdM(line.points.map((p) => p.ele), line.height?.kind));
  // A round loop counts its branches without the approach; out and back counts all.
  const ends = (style === 'adventure' ? loopDeadEnds(points) : deadEnds(points)).length;
  const bigRoadM = bigRoadMeters(points);
  return {
    style, source: line.source, ...(line.height ? { height: line.height } : {}), points, distanceM: lineLength(points), ascentM, repeatedShare: repeatedShare(points),
    ...(ends > 0 ? { deadEnds: ends } : {}), ...(bigRoadM > 0 ? { bigRoadM } : {}), ...extra,
  };
}

export const failed = (a: RouteAnswer): a is Extract<RouteAnswer, { ok: false }> => !a.ok;
// Offline or after the time limit another call is pointless. Lines without any height are a
// separate reason, not "no hill": the planner could not see one.
export const withoutHeight = (lines: RoutePoint[][]): boolean => lines.length > 0 && lines.every((points) => points.every((p) => p.ele === undefined));
// Only with PlanInput.loop does the lean apply; without it both sides weigh the same.
export const leanOf = (input: PlanInput): AscentLean => (input.loop ? (input.loop.ascentLean ?? ADVISED_ASCENT_LEAN) : 'exact');
export const stops = (reason: RouteFailure) => reason === 'offline' || reason === 'timeout';
