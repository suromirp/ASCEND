// A roundabout is one choice for a runner: across, left or right. The planner names every small bend of the path around
// it, so those become one hint, and the bend where you leave it stays when it is another one.

import type { RoutePoint } from '../../../models/route';
import type { Roundabout, TurnHint, TurnLine } from '../../../models/turnCue';
import { bearing, cumulative, metersBetween } from '../routeGeometry';
import { pointAt } from './terrain';
import { moveOf } from './turnCues';
import { signedAngle } from './turnRequest';

const STEP_M = 5;
// The path for runners lies this far outside the ring at most, and the roads come in wider than that.
const PATH_M = 15;
const ZONE_M = 22;
// A larger one is a junction of streets, where every bend counts.
const LARGEST_M = 60;
// A path that swings out for a moment has not left it.
const GAP_M = 20;
// The way you come in and go out is that of the line itself, over this length before the first and after the last bend.
const ARM_M = 25;
// Below this the line goes on the way it came.
const STRAIGHT_DEG = 30;
// The way out can lie a bit beside the way in, and the path on one side of the ring.
const ACROSS_DEG = 45;

interface Visit {
  fromM: number;
  toM: number;
  /** Seen from the middle: from the road you come in by to the one you leave by. */
  acrossDeg: number;
}

/** Where the line runs along this roundabout. */
function visits(points: readonly RoutePoint[], along: readonly number[], ring: Roundabout): Visit[] {
  const totalM = along[along.length - 1];
  const zoneM = ring.radiusM + ZONE_M;
  const runs: { fromM: number; toM: number; nearest: number }[] = [];
  for (let m = 0; m <= totalM; m += STEP_M) {
    const far = metersBetween(pointAt(points, along, m), ring);
    if (far > zoneM) continue;
    const last = runs[runs.length - 1];
    if (last && m - last.toM <= GAP_M) {
      last.toM = m;
      last.nearest = Math.min(last.nearest, far);
    } else runs.push({ fromM: m, toM: m, nearest: far });
  }
  // At the start and the finish there is no way in or out to compare.
  return runs
    .filter((r) => r.nearest <= ring.radiusM + PATH_M && r.fromM > 0 && r.toM < totalM - STEP_M)
    .map(({ fromM, toM }) => ({ fromM, toM, acrossDeg: signedAngle(bearing(pointAt(points, along, Math.max(0, fromM - ARM_M)), ring), bearing(ring, pointAt(points, along, Math.min(totalM, toM + ARM_M)))) }));
}

/** How far the line itself has turned over these bends. */
function turnedDeg(points: readonly RoutePoint[], along: readonly number[], firstM: number, lastM: number): number {
  const totalM = along[along.length - 1];
  const way = (fromM: number, toM: number) => bearing(pointAt(points, along, Math.max(0, fromM)), pointAt(points, along, Math.min(totalM, toM)));
  return signedAngle(way(firstM - ARM_M, firstM), way(lastM, lastM + ARM_M));
}

export function withRoundabouts(line: TurnLine, rings: readonly Roundabout[]): TurnLine {
  const { points } = line;
  const along = cumulative(points);
  let hints = line.hints;
  const done: Visit[] = [];
  for (const ring of rings) {
    if (ring.radiusM > LARGEST_M) continue;
    for (const visit of visits(points, along, ring)) {
      // Two roundabouts beside each other share their bends; the first one keeps them.
      if (done.some((d) => visit.fromM < d.toM && d.fromM < visit.toM)) continue;
      const inside = hints.filter((h) => along[h.at] >= visit.fromM && along[h.at] <= visit.toM);
      if (inside.some((h) => h.kind === 'around')) continue;
      const heard = inside.filter((h) => moveOf(h) !== undefined).sort((a, b) => a.at - b.at);
      if (heard.length === 0) continue;
      const first = heard[0];
      const last = heard[heard.length - 1];
      const turned = turnedDeg(points, along, along[first.at], along[last.at]);
      const straight = Math.abs(turned) < STRAIGHT_DEG;
      const side = turned < 0 ? 'left' : 'right';
      // A real turn may never disappear: straight on only where the bends undo each other and you do cross the roundabout,
      // and one bend keeps the side it has.
      if (straight ? heard.length === 1 || Math.abs(visit.acrossDeg) > ACROSS_DEG : heard.length === 1 && moveOf(first) !== side) continue;
      const one: TurnHint = { at: first.at, kind: 'roundabout', angle: turned, untilM: along[last.at] - along[first.at], ...(straight ? {} : { side }) };
      if (last !== first && !straight) {
        const way = moveOf(last);
        if (way === 'left' || way === 'right') one.exit = { at: last.at, side: way };
      }
      hints = [...hints.filter((h) => !inside.includes(h)), one].sort((a, b) => a.at - b.at);
      done.push(visit);
    }
  }
  return { points, hints };
}
