// The points a round loop goes through, from the map or on a circle.

import type { TerrainFeature } from '../../../models/nearbyTerrain';
import type { RoutePoint, RoutedLine } from '../../../models/route';
import { LOOP_SPUR_MIN_M, bearing, lineLength, metersBetween, offsetPoint, withoutDeadEnds } from '../routeGeometry';
import { type PlanInput, MAX_VIAS, SHORT_LIMIT } from './planInput';
import { usableHill, knownHill, unknownHill, DETOUR } from './searchSteps';

export const NEAR_START_M = 250;
const SAME_SPOT_M = 200;

export interface Via extends RoutePoint {
  hill: boolean;
  value: number;
  angle: number;
  // A filler point (not a map hill or path), only to give the loop length.
  pad?: true;
}

// The part of the compass the loop may go: from `from` degrees clockwise, `span` wide. `angle`
// is measured from `from`, so it works across north.
export interface Arc {
  from: number;
  span: number;
}
const relativeAngle = (angle: number, arc: Arc): number => (((angle - arc.from) % 360) + 360) % 360;
const inArc = (angle: number, arc: Arc): boolean => relativeAngle(angle, arc) <= arc.span;

const perimeter = (start: RoutePoint, vias: RoutePoint[]) => lineLength([start, ...vias, start]);

// The points for the loop: hills and unpaved paths in reach, ordered by bearing (so the loop
// does not cross itself) and thinned until the estimate fits. Hills weigh more than paths, high
// more than low. `reach` is a share of the distance. With nothing near: three points on a
// circle.
export type LoopKind = 'water' | 'wood' | 'unpaved';
const KIND_FEATURES: Record<LoopKind, (f: TerrainFeature) => boolean> = {
  water: (f) => f.kind === 'water',
  wood: (f) => f.kind === 'wood',
  unpaved: (f) => f.kind === 'dirt_path',
};

export function adventureVias(input: PlanInput, reach = 0.25, arc?: Arc, kind?: LoopKind): Via[] {
  const { start, target, terrain } = input;
  const d = target.distanceKm * 1000;
  // The length the estimate aims at: the training distance, scaled after a too short or too long
  // loop.
  const aim = d * (reach / 0.25);
  const all: Via[] = (terrain?.features ?? [])
    .filter((f) => (kind ? KIND_FEATURES[kind](f) : usableHill(f) || f.kind === 'dirt_path'))
    .filter((f) => {
      const crow = metersBetween(start, f);
      return crow >= NEAR_START_M && crow <= d * reach && (!arc || inArc(bearing(start, f), arc));
    })
    // A hill of unknown height weighs just above a path, not like a 20 m hill.
    .map((f) => ({ lat: f.lat, lon: f.lon, hill: knownHill(f), value: knownHill(f) ? 2 + (f.heightM as number) / 20 : unknownHill(f) ? 1.5 : 1, angle: arc ? relativeAngle(bearing(start, f), arc) : bearing(start, f) }))
    .sort((a, b) => b.value - a.value || a.lat - b.lat || a.lon - b.lon);
  // Of two features in one spot the most valuable stays.
  const spread: Via[] = [];
  for (const v of all) {
    if (!spread.some((s) => metersBetween(s, v) < SAME_SPOT_M)) spread.push(v);
  }
  if (spread.length === 0) return arc ? padInArc(start, [], aim, arc) : ring(start, aim);

  let vias = spread.sort((a, b) => a.angle - b.angle || a.lat - b.lat);
  const tooLong = () => vias.length > MAX_VIAS || DETOUR * perimeter(start, vias) > aim;
  while (vias.length > 1 && tooLong()) {
    const whole = perimeter(start, vias);
    let drop = 0;
    let worst = Infinity;
    vias.forEach((v, i) => {
      const saved = whole - perimeter(start, vias.filter((_, j) => j !== i));
      const worth = v.value / Math.max(1, saved);
      if (worth < worst) {
        worst = worth;
        drop = i;
      }
    });
    vias = vias.filter((_, i) => i !== drop);
  }
  return arc ? padInArc(start, vias, aim, arc) : startAtWidestGap(padVias(start, vias, aim));
}

// Points too close to reach the distance get one or two filler points in the widest bearing
// gaps, or the loop stays short however often the planner searches.
function padVias(start: RoutePoint, vias: Via[], aim: number): Via[] {
  const estimate = (list: RoutePoint[]) => DETOUR * perimeter(start, list);
  if (vias.length === 0 || estimate(vias) >= aim * (1 - SHORT_LIMIT)) return vias;
  // A full list of close points leaves no room for a filler: the lowest valued (then closest)
  // make way.
  if (vias.length > MAX_VIAS - 2) {
    const keep = [...vias]
      .sort((a, b) => b.value - a.value || metersBetween(start, b) - metersBetween(start, a) || a.lat - b.lat || a.lon - b.lon)
      .slice(0, MAX_VIAS - 2);
    vias = vias.filter((v) => keep.includes(v));
  }
  let from = vias[vias.length - 1].angle;
  let gap = 360;
  if (vias.length > 1) {
    gap = -1;
    vias.forEach((v, i) => {
      const prev = vias[(i - 1 + vias.length) % vias.length];
      const g = (v.angle - prev.angle + 360) % 360;
      if (g > gap) {
        gap = g;
        from = prev.angle;
      }
    });
  }
  const count = gap >= 180 ? 2 : 1;
  const angles = Array.from({ length: count }, (_, i) => (from + (gap * (i + 1)) / (count + 1)) % 360);
  const withPad = (radius: number): Via[] =>
    [...vias, ...angles.map((angle) => ({ ...offsetPoint(start, angle, radius), hill: false, value: 1, angle, pad: true as const }))].sort((a, b) => a.angle - b.angle || a.lat - b.lat);
  // The radius at which the estimate matches the distance, by bisection with a fixed number of
  // steps.
  let lo = NEAR_START_M;
  let hi = Math.max(NEAR_START_M, aim / 2);
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (estimate(withPad(mid)) < aim) lo = mid;
    else hi = mid;
  }
  return withPad((lo + hi) / 2);
}

// Like padVias within an arc: filler points never leave it, so a one-directional loop really
// goes that way.
function padInArc(start: RoutePoint, vias: Via[], aim: number, arc: Arc): Via[] {
  const estimate = (list: RoutePoint[]) => DETOUR * perimeter(start, list);
  if (vias.length > 0 && estimate(vias) >= aim * (1 - SHORT_LIMIT)) return vias;
  if (vias.length > MAX_VIAS - 1) {
    const keep = [...vias].sort((a, b) => b.value - a.value || a.angle - b.angle).slice(0, MAX_VIAS - 1);
    vias = vias.filter((v) => keep.includes(v));
  }
  const edges = [0, ...vias.map((v) => v.angle), arc.span];
  let from = 0;
  let gap = -1;
  for (let i = 1; i < edges.length; i++) {
    if (edges[i] - edges[i - 1] > gap) {
      gap = edges[i] - edges[i - 1];
      from = edges[i - 1];
    }
  }
  const rels = vias.length === 0 ? [arc.span / 4, (arc.span * 3) / 4] : [from + gap / 2];
  const withPad = (radius: number): Via[] =>
    [...vias, ...rels.map((rel) => ({ ...offsetPoint(start, (arc.from + rel) % 360, radius), hill: false, value: 1, angle: rel, pad: true as const }))].sort((a, b) => a.angle - b.angle || a.lat - b.lat);
  let lo = NEAR_START_M;
  let hi = Math.max(NEAR_START_M, aim / 2);
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (estimate(withPad(mid)) < aim) lo = mid;
    else hi = mid;
  }
  return withPad((lo + hi) / 2);
}

// The loop starts after the widest bearing gap, so out and back stay apart.
function startAtWidestGap(vias: Via[]): Via[] {
  if (vias.length < 3) return vias;
  let at = 0;
  let widest = -1;
  vias.forEach((v, i) => {
    const prev = vias[(i - 1 + vias.length) % vias.length];
    const gap = (v.angle - prev.angle + 360) % 360;
    if (gap > widest) {
      widest = gap;
      at = i;
    }
  });
  return [...vias.slice(at), ...vias.slice(0, at)];
}

// Three points on a circle through the start with the distance as circumference.
function ring(start: RoutePoint, distanceM: number): Via[] {
  const radius = distanceM / (2 * Math.PI * DETOUR);
  const centre = offsetPoint(start, 0, radius);
  return [270, 0, 90].map((angle) => ({ ...offsetPoint(centre, angle, radius), hill: false, value: 1, angle, pad: true as const }));
}

// How another loop must look: within a compass arc, of a kind or through a point. Without it the
// plain round loop.
export interface AdventureShape {
  arc?: Arc;
  // Only water, forest or unpaved paths as points.
  kind?: LoopKind;
  // A point the loop must pass.
  via?: RoutePoint;
  // The compass directions the circle may lie in, best first, instead of the fixed three.
  headings?: number[];
}
// A loop passes the chosen point when it gets this close; the planner snaps the point to the
// nearest path.
export const VIA_TOUCH_M = 250;
const VIA_SIDE_DEG = 70;

// Points for a loop through one point: the point and a filler to the side so the estimate fits.
// If there and back already reaches the distance, only the point.
export function viaLoopVias(start: RoutePoint, via: RoutePoint, aim: number): Via[] {
  const angle = bearing(start, via);
  const point: Via = { lat: via.lat, lon: via.lon, hill: false, value: 1, angle };
  const estimate = (list: RoutePoint[]) => DETOUR * perimeter(start, list);
  if (estimate([point]) >= aim * (1 - SHORT_LIMIT)) return [point];
  const side = (radius: number): Via => {
    const a = (angle + VIA_SIDE_DEG) % 360;
    return { ...offsetPoint(start, a, radius), hill: false, value: 1, angle: a, pad: true };
  };
  let lo = NEAR_START_M;
  let hi = Math.max(NEAR_START_M, aim / 2);
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (estimate([point, side(mid)]) < aim) lo = mid;
    else hi = mid;
  }
  return [point, side((lo + hi) / 2)];
}
// The planner line without branches; a branch to the "Via" point stays. If trimming leaves less
// than half, it was one road out and back: keep the line as it came and it counts as not clean.
export function prunedLine(line: RoutedLine, via?: RoutePoint): RoutedLine {
  const keep = via ? (tip: RoutePoint) => metersBetween(tip, via) <= VIA_TOUCH_M : undefined;
  const points = withoutDeadEnds(line.points, keep, LOOP_SPUR_MIN_M);
  if (points === line.points || lineLength(points) < PRUNE_KEEP_MIN * lineLength(line.points)) return line;
  return { ...line, points };
}
const PRUNE_KEEP_MIN = 0.5;
