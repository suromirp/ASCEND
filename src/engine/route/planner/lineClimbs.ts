import type { RoutePoint, RouteProposal } from '../../../models/route';
import { ASCENT_DEAD_BAND_M, cumulative, lineLength } from '../routeGeometry';
import { MIN_CLIMB_M } from './planInput';
import { reversed } from './searchSteps';

interface Climb {
  foot: number;
  top: number;
  heightM: number;
  lengthM: number;
}

// The hill on a line to a summit, from the foot (last dip) to the top; `topAt` when the caller
// knows the top. Points without height count nowhere. Undefined without height or with too low a
// hill.
export function climbOnLine(points: RoutePoint[], topAt?: number): Climb | undefined {
  const eleAt = (i: number) => points[i]?.ele;
  let top = topAt ?? -1;
  if (topAt === undefined) {
    for (let i = 0; i < points.length; i++) {
      const e = eleAt(i);
      if (e !== undefined && (top < 0 || e > (eleAt(top) as number))) top = i;
    }
  }
  const max = eleAt(top);
  if (top <= 0 || max === undefined) return undefined;
  let low = max;
  let foot = top;
  for (let i = top - 1; i >= 0; i--) {
    const e = eleAt(i);
    if (e === undefined) continue;
    if (e < low) {
      low = e;
      foot = i;
    } else if (e > low + 2 * ASCENT_DEAD_BAND_M) {
      // past the dip: another hill begins there
      break;
    }
  }
  if (max - low < MIN_CLIMB_M) return undefined;
  // A long flat approach is not part of the hill: foot and top move to where it really climbs.
  const edge = 1;
  for (let i = foot; i < top; i++) {
    const e = eleAt(i);
    if (e !== undefined && e <= low + edge) foot = i;
  }
  for (let i = foot + 1; i <= top; i++) {
    const e = eleAt(i);
    if (e !== undefined && e >= max - edge) {
      top = i;
      break;
    }
  }
  const heightM = (eleAt(top) as number) - (eleAt(foot) as number);
  const lengthM = lineLength(points.slice(foot, top + 1));
  if (!Number.isFinite(heightM) || heightM < MIN_CLIMB_M || !(lengthM > 0)) return undefined;
  return { foot, top, heightM, lengthM };
}

// The highest hill anywhere on a line: each top (a drop beyond the dead band follows, or the
// end) with its own foot. First one wins a tie. Returns the line up to that top.
export function tallestClimbLine(points: RoutePoint[]): RoutePoint[] | undefined {
  const tops: number[] = [];
  let high = -1;
  for (let i = 0; i < points.length; i++) {
    const e = points[i].ele;
    if (e === undefined) continue;
    if (high < 0 || e > (points[high].ele as number)) high = i;
    else if (e <= (points[high].ele as number) - ASCENT_DEAD_BAND_M) {
      tops.push(high);
      high = i;
    }
  }
  if (high >= 0) tops.push(high);
  let best: { top: number; height: number } | undefined;
  for (const top of tops) {
    const climb = climbOnLine(points, top);
    if (climb && (!best || climb.heightM > best.height)) best = { top: climb.top, height: climb.heightM };
  }
  return best ? points.slice(0, best.top + 1) : undefined;
}

// The first `meters` of a line, with a point exactly there.
export function cutAt(points: RoutePoint[], meters: number): RoutePoint[] {
  const cum = cumulative(points);
  if (points.length < 2 || meters >= cum[cum.length - 1]) return points;
  const i = cum.findIndex((c) => c >= meters);
  const span = cum[i] - cum[i - 1];
  const t = span > 0 ? (meters - cum[i - 1]) / span : 0;
  const a = points[i - 1];
  const b = points[i];
  const mid: RoutePoint = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
  if (a.ele !== undefined && b.ele !== undefined) mid.ele = a.ele + (b.ele - a.ele) * t;
  if (b.bigRoad) mid.bigRoad = true;
  if (b.surface) mid.surface = b.surface;
  return [...points.slice(0, i), mid];
}

// The part of a line between two distances from the start, with exact end points.
function stretchOf(points: RoutePoint[], fromM: number, toM: number): RoutePoint[] {
  if (points.length < 2 || !(toM > fromM)) return [];
  const head = cutAt(points, toM);
  const tail = reversed(cutAt(reversed(head), Math.max(0, lineLength(head) - fromM)));
  return tail.length >= 2 ? tail : [];
}

// The stretch you keep walking up, to mark on the map. Memoised per proposal so the map does not
// update on every render.
const stretchMemo = new WeakMap<RouteProposal, RoutePoint[] | undefined>();
export function climbStretch(p: RouteProposal): RoutePoint[] | undefined {
  // One time up and down is just out and back.
  if (p.style !== 'simple' || !p.repeats || p.repeats < 2 || p.climbFromM === undefined || p.climbToM === undefined) return undefined;
  if (stretchMemo.has(p)) return stretchMemo.get(p);
  const stretch = stretchOf(p.points, p.climbFromM, p.climbToM);
  const out = stretch.length >= 2 ? stretch : undefined;
  stretchMemo.set(p, out);
  return out;
}
