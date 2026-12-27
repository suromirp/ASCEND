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
// The way you come in and go out is that of the line itself, over this length before and after the roundabout.
const ARM_M = 25;
// Below this the line goes on the way it came.
const STRAIGHT_DEG = 30;
// The way out can lie a bit beside the way in, and the path on one side of the ring.
const ACROSS_DEG = 45;
// Further aside than this the way out is another road: a crossing with a step in it, where every bend counts.
const ASIDE_M = 15;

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

/** How far the line itself turns along the roundabout, and how far aside of the way in it goes on. */
function turnOver(points: readonly RoutePoint[], along: readonly number[], { fromM, toM }: Visit, bends: readonly TurnHint[], hints: readonly TurnHint[]): { turned: number; asideM: number } {
  const place = (m: number) => pointAt(points, along, Math.min(along[along.length - 1], Math.max(0, m)));
  // Another bend just outside belongs to another choice: the way in begins after it, and the way out ends before it.
  const others = hints.filter((h) => moveOf(h) !== undefined && !bends.includes(h)).map((h) => along[h.at]);
  const inM = Math.max(fromM - ARM_M, ...others.filter((m) => m < fromM));
  const outM = Math.min(toM + ARM_M, ...others.filter((m) => m > toM));
  const wayIn = bearing(place(inM), place(Math.max(inM + STEP_M, fromM)));
  const between = signedAngle(wayIn, bearing(place(Math.min(outM - STEP_M, toM)), place(outM)));
  // Two directions cannot tell 200 degrees right from 160 left; the bends themselves can.
  const summed = bends.reduce((sum, h) => sum + (h.kind === 'around' ? 0 : h.angle), 0);
  const [from, to] = [place(inM), place(outM)];
  const aside = (signedAngle(wayIn, bearing(from, to)) * Math.PI) / 180;
  return { turned: between + 360 * Math.round((summed - between) / 360), asideM: Math.abs(Math.sin(aside)) * metersBetween(from, to) };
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
      const { turned, asideM } = turnOver(points, along, visit, inside, hints);
      const straight = Math.abs(turned) < STRAIGHT_DEG;
      const side = turned < 0 ? 'left' : 'right';
      // A real turn may never disappear: straight on only where the bends undo each other and you do cross the roundabout,
      // and one bend keeps the side it has.
      if (straight ? heard.length === 1 || asideM > ASIDE_M || Math.abs(visit.acrossDeg) > ACROSS_DEG : heard.every((h) => moveOf(h) !== side)) continue;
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
