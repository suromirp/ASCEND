// Back to your start from a run without a route: the way you came, worked out on the phone itself, or an answer of the
// route planner. Both go on on the line you ran. Pure.

import type { RoutePoint } from '../../../models/route';
import type { TurnHint, TurnLine } from '../../../models/turnCue';
import { bearing, cumulative, lineLength, metersBetween } from '../routeGeometry';
import { signedAngle, toSegment } from './turnRequest';

// Nearer than this two pieces are the same road; the other bank of a canal is further.
const SAME_ROAD_M = 12;
// A crossing is no shared road: that takes this many places in a row, about ten metres apart.
const SHARED = 4;
// Places around the earlier one to compare with, and the least that lies between the two.
const AROUND = 6;
const LEAST_BETWEEN = 7;
// The places of a gps are about ten metres apart, so a corner takes some of them.
const CHORD = 3;
const TURN_DEG = 50;
// The planner puts its ends on a path: further than this from your start is somewhere else.
const AT_START_M = 60;
const LEAST_PACE_M = 300;
const USUAL_MPS = 2.4;

/** Whether you ran the piece up to `i` before, around `j`. */
function sameRoad(track: readonly RoutePoint[], i: number, j: number): boolean {
  if (metersBetween(track[i], track[j]) > SAME_ROAD_M) return false;
  const from = Math.max(1, j - AROUND);
  const to = Math.min(i - 1, j + AROUND);
  for (let k = 1; k <= SHARED; k++) {
    if (i - k < 0) return false;
    let near = false;
    for (let s = from; s <= to && !near; s++) near = toSegment(track[i - k], track[s - 1], track[s]) <= SAME_ROAD_M;
    if (!near) return false;
  }
  return true;
}

/** The turns in a line of places, where the road really bends: nothing is asked for it. */
function bendsOf(points: readonly RoutePoint[]): TurnHint[] {
  const angles = points.map((p, i) => (i < CHORD || i >= points.length - CHORD ? 0 : signedAngle(bearing(points[i - CHORD], p), bearing(p, points[i + CHORD]))));
  return angles.flatMap((angle, i): TurnHint[] => {
    if (Math.abs(angle) < TURN_DEG) return [];
    for (let k = i - CHORD; k <= i + CHORD; k++) if (k !== i && (Math.abs(angles[k] ?? 0) > Math.abs(angle) || (k < i && angles[k] === angle))) return [];
    return [{ at: i, kind: 'turn', side: angle < 0 ? 'left' : 'right', angle }];
  });
}

/** The way you came, back to the start. A dead end, a second lap and a piece there and back are left out. */
export function wayYouCame(track: readonly RoutePoint[]): TurnLine {
  const points: RoutePoint[] = [];
  for (let i = track.length - 1; i >= 0; i--) {
    points.push(track[i]);
    for (let j = 0; j <= i - LEAST_BETWEEN; j++) {
      if (!sameRoad(track, i, j)) continue;
      points.push(track[j]);
      i = j;
      break;
    }
  }
  return { points, hints: bendsOf(points) };
}

/** Whether the answer of the planner really ends where you began. */
export const endsAtStart = (way: TurnLine, start: RoutePoint): boolean => way.points.length >= 2 && metersBetween(way.points[way.points.length - 1], start) <= AT_START_M;

/** The way you ran with this way home behind it, and how far you are on that line. */
export function lineHome(track: readonly RoutePoint[], way: TurnLine): { line: TurnLine; sameM: number } {
  const sameM = lineLength([...track]);
  const along = cumulative([...track, way.points[0]]);
  return {
    sameM,
    line: {
      points: [...track, ...way.points],
      hints: way.hints.map((h) => ({ ...h, at: h.at + track.length, ...(h.exit ? { exit: { ...h.exit, at: h.exit.at + track.length } } : {}) })),
      jumps: [{ fromM: sameM, toM: along[along.length - 1] }],
    },
  };
}

/** In whole minutes, at the pace of this run. */
export function minutesHome(wayM: number, ranM: number, goneSec: number | undefined): number {
  const mps = ranM >= LEAST_PACE_M && goneSec ? ranM / goneSec : USUAL_MPS;
  return Math.max(1, Math.round(wayM / mps / 60));
}
