// A roundabout is one choice for a runner: across, left or right. The planner names every small bend of the path around
// it, so those become one hint, and the bend where you leave it stays when it is another one.

import type { RoutePoint } from '../../../models/route';
import type { Roundabout, TurnHint, TurnLine } from '../../../models/turnCue';
import { bearing, cumulative, metersBetween } from '../routeGeometry';
import { pointAt } from './terrain';
import { MIN_TURN_DEG, moveOf } from './turnCues';
import { signedAngle } from './turnRequest';

const STEP_M = 5;
// The path for runners lies this far outside the ring at most, and the roads come in wider than that.
const PATH_M = 15;
const ZONE_M = 22;
// A larger one is a junction of streets, where every bend counts.
const LARGEST_M = 60;
// A path that swings out for a moment has not left it.
const GAP_M = 20;
// The path can change sides of the road at the ring, so the direction of a road is taken a bit further out.
const ARM_M = 25;

interface Visit {
  fromM: number;
  toM: number;
  angle: number;
}

/** Where the line runs along this roundabout, and how far it has turned from the way in to the way out. */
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
    .map(({ fromM, toM }) => ({ fromM, toM, angle: signedAngle(bearing(pointAt(points, along, Math.max(0, fromM - ARM_M)), ring), bearing(ring, pointAt(points, along, Math.min(totalM, toM + ARM_M)))) }));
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
      // Straight across without a bend is silent, as everywhere.
      if (heard.length === 0 && Math.abs(visit.angle) < MIN_TURN_DEG) continue;
      const first = heard[0]?.at ?? points.findIndex((_, i) => along[i] >= visit.fromM);
      const last = heard[heard.length - 1];
      const one: TurnHint = { at: first, kind: 'roundabout', angle: visit.angle, untilM: Math.max(visit.toM, along[first]) - along[first] };
      if (last && last.at !== first && Math.abs(visit.angle) >= MIN_TURN_DEG) {
        const way = moveOf(last);
        if (way === 'left' || way === 'right') one.exit = { at: last.at, side: way };
      }
      hints = [...hints.filter((h) => !inside.includes(h)), one].sort((a, b) => a.at - b.at);
      done.push(visit);
    }
  }
  return { points, hints };
}
