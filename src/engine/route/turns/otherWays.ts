// The other ways at the next crossings of a guided run. You see on the map that you can also go on there, and one tap
// takes that way. Each comes back on your route a bit further on, so the training stays the training.

import type { AvoidArea, RoutePoint } from '../../../models/route';
import type { TurnHint, TurnLine } from '../../../models/turnCue';
import { bearing, cumulative, metersBetween } from '../routeGeometry';
import { pointAt } from './terrain';
import { moveOf } from './turnCues';
import { toSegment } from './turnRequest';

/** Another way at one crossing. The line is the whole route with that way in it. */
export interface OtherWay {
  line: TurnLine;
  /** Metres along the route you run now where the two part, and the way itself from there, for the map. */
  sameM: number;
  way: RoutePoint[];
  /** The piece of your own route that it takes the place of. */
  own: RoutePoint[];
  extraM: number;
}

/** What to ask the route planner: from before the crossing to a place further on, not along your own route. */
interface OtherWayRequest {
  fromM: number;
  backM: number;
  vias: RoutePoint[];
  avoid: AvoidArea[];
}

const WAYS = 2;
// Closer than this you are at the crossing before you have looked, further away it is not a choice yet.
const LEAST_AHEAD_M = 60;
const MOST_AHEAD_M = 1500;
// Turns this close together are one crossing.
const APART_M = 120;
const BEFORE_M = 100;
const BACK_AFTER_M = 700;
// Your own route is closed just past the crossing, and narrow enough to leave a path beside it open.
const CLOSED_AT_M = 45;
const CLOSED_RADIUS_M = 25;
const SAME_M = 12;
// Nearer to your route than this it is the other side of the same street.
const OTHER_M = 30;
const MOST_EXTRA_M = 1000;
// The begin and the end asked for stay this far from a turn, and the lines are joined where both have none.
const VIA_QUIET_M = 30;
const QUIET_M = 15;
const STEP_M = 5;
// The planner knows no direction at its ends: this far on, the way must really be beside your route.
const PARTED_M = 40;
// Less than this is straight on, and a turn this near is the same one.
const BEND_DEG = 45;
const NAMED_M = 25;
// A roundabout whose size is not known.
const RING_M = 40;

/** From where to where a hint counts: a roundabout until you are out of it. */
const reach = (hint: TurnHint, along: readonly number[]): [number, number] => {
  const m = along[hint.at];
  return hint.kind === 'roundabout' ? [m, Math.max(m + (hint.untilM ?? RING_M), hint.exit ? along[hint.exit.at] : m)] : [m, m];
};
export const quiet = (line: TurnLine, along: readonly number[], m: number, room: number): boolean =>
  line.hints.every((h) => {
    if (h.kind === 'straight') return true;
    const [from, to] = reach(h, along);
    return m < from - room || m > to + room;
  });

/** The crossings ahead where another way is worth asking for, nearest first. */
export function crossingsAhead(line: TurnLine, alongM: number): number[] {
  const along = cumulative(line.points);
  const totalM = along[along.length - 1];
  const out: number[] = [];
  for (const hint of [...line.hints].sort((a, b) => a.at - b.at)) {
    const m = along[hint.at];
    if (hint.kind === 'around' || m < alongM + LEAST_AHEAD_M || m > alongM + MOST_AHEAD_M || m > totalM - BACK_AFTER_M / 2) continue;
    if (out.length > 0 && m - out[out.length - 1] < APART_M) continue;
    out.push(m);
    if (out.length === WAYS) break;
  }
  return out;
}

/** Nothing when there is no quiet place to leave from or to come back to. */
export function askOtherWay(line: TurnLine, crossingM: number): OtherWayRequest | undefined {
  const along = cumulative(line.points);
  const lastM = along[along.length - 1] - QUIET_M;
  let fromM = crossingM - BEFORE_M;
  while (fromM > 0 && !quiet(line, along, fromM, VIA_QUIET_M)) fromM -= STEP_M;
  let backM = Math.min(lastM, crossingM + BACK_AFTER_M);
  while (backM < lastM && !quiet(line, along, backM, VIA_QUIET_M)) backM += STEP_M;
  if (fromM <= 0 || backM > lastM || backM < crossingM + BACK_AFTER_M / 3) return undefined;
  const at = (m: number) => pointAt(line.points, along, m);
  return { fromM, backM, vias: [at(fromM), at(backM)], avoid: [{ ...at(crossingM + CLOSED_AT_M), radiusM: CLOSED_RADIUS_M }] };
}

/** Where on the line between two distances this point lies: nearest place and how far from it. Only that piece counts. */
export function onLine(points: readonly RoutePoint[], along: readonly number[], p: RoutePoint, fromM: number, toM: number): { m: number; far: number } {
  const best = { m: fromM, far: Infinity };
  for (let i = 1; i < points.length; i++) {
    const low = Math.max(fromM, along[i - 1]);
    const high = Math.min(toM, along[i]);
    if (high < low) continue;
    const start = pointAt(points, along, low);
    const far = toSegment(p, start, pointAt(points, along, high));
    if (far >= best.far) continue;
    const straight = metersBetween(start, p);
    best.far = far;
    best.m = Math.min(high, low + Math.sqrt(Math.max(0, straight * straight - far * far)));
  }
  return best;
}

/** The answer of the planner as a whole route, or nothing when it is no real other way. In doubt nothing: a silent bend is worse. */
export function otherWay(line: TurnLine, request: OtherWayRequest, answer: TurnLine): OtherWay | undefined {
  const { points } = line;
  const along = cumulative(points);
  const theirs = cumulative(answer.points);
  const wholeM = theirs[theirs.length - 1];
  if (answer.points.length < 3 || answer.hints.some((h) => h.kind === 'around')) return undefined;
  // Together as long as both go on just as far. Looked for around that place only: a route can come past the same crossing twice.
  const beside = (p: RoutePoint, m: number) => onLine(points, along, p, m - QUIET_M, m + QUIET_M);
  const together = (i: number, m: number) => beside(answer.points[i], m).far <= SAME_M;
  const begin = beside(answer.points[0], request.fromM);
  const end = beside(answer.points[answer.points.length - 1], request.backM);
  if (begin.far > SAME_M || end.far > SAME_M) return undefined;
  let leave = 0;
  while (leave + 1 < theirs.length && together(leave + 1, begin.m + theirs[leave + 1])) leave++;
  let back = theirs.length - 1;
  while (back > leave && together(back - 1, end.m - (wholeM - theirs[back - 1]))) back--;
  // Two points of the same way cannot be judged: the piece in between is a straight line beside your route.
  if (back <= leave + 1) return undefined;
  const sameM = beside(answer.points[leave], begin.m + theirs[leave]).m;
  const backM = beside(answer.points[back], end.m - (wholeM - theirs[back])).m;
  const wayM = theirs[back] - theirs[leave];
  const extraM = wayM - (backM - sameM);
  if (backM <= sameM || extraM > MOST_EXTRA_M || wayM < 2 * PARTED_M) return undefined;

  const theirAt = (m: number) => pointAt(answer.points, theirs, m);
  const farFrom = (p: RoutePoint) => onLine(points, along, p, sameM - 2 * PARTED_M, backM + 2 * PARTED_M).far;
  const way = answer.points.slice(leave, back + 1);
  // Going back over your own route, at the begin or at the end, is a turn that the planner does not name.
  if ([theirs[leave] + PARTED_M, theirs[back] - PARTED_M].some((m) => farFrom(theirAt(m)) <= SAME_M) || !way.some((p) => farFrom(p) > OTHER_M)) return undefined;

  // The seams: on the shared pieces, where neither has a turn.
  const seam = (fromM: number, step: number, ownM: (m: number) => number): number | undefined => {
    for (let m = fromM; m >= 1 && m <= wholeM - 1; m += step) if (quiet(answer, theirs, m, QUIET_M) && quiet(line, along, ownM(m), QUIET_M)) return m;
    return undefined;
  };
  const inM = seam(theirs[leave] - QUIET_M, -STEP_M, (m) => begin.m + m);
  const outM = seam(theirs[back] + QUIET_M, STEP_M, (m) => end.m - (wholeM - m));
  if (inM === undefined || outM === undefined) return undefined;
  const joinM = beside(theirAt(inM), begin.m + inM).m;
  const restM = beside(theirAt(outM), end.m - (wholeM - outM)).m;

  const head = points.filter((_, i) => along[i] < joinM - 1);
  const middle = answer.points.map((_, i) => i).filter((i) => theirs[i] > inM && theirs[i] < outM);
  const tailFrom = along.findIndex((m) => m > restM + 1);
  // The phone goes on on the new line only from the very same start.
  if (head.length === 0 || middle.length === 0 || tailFrom < 0) return undefined;
  const moved = (h: TurnHint, by: number): TurnHint => ({ ...h, at: h.at + by, ...(h.exit ? { exit: { ...h.exit, at: h.exit.at + by } } : {}) });
  const made = [...head, theirAt(inM), ...middle.map((i) => answer.points[i]), theirAt(outM), ...points.slice(tailFrom)];
  const hints = [
    ...line.hints.filter((h) => h.at < head.length),
    ...answer.hints.filter((h) => theirs[h.at] > inM && theirs[h.at] < outM).map((h) => moved(h, head.length + 1 - middle[0])),
    ...line.hints.filter((h) => h.at >= tailFrom).map((h) => moved(h, head.length + middle.length + 2 - tailFrom)),
  ];
  // Where the two part and meet you can always go two ways, also when the planner names no turn there.
  const madeAlong = cumulative(made);
  for (const i of [leave, back]) {
    const at = head.length + 1 + i - middle[0];
    const m = madeAlong[at];
    const here = pointAt(made, madeAlong, m);
    const angle = Math.round(((bearing(here, pointAt(made, madeAlong, m + QUIET_M)) - bearing(pointAt(made, madeAlong, m - QUIET_M), here) + 540) % 360) - 180);
    const side = angle < 0 ? 'left' : 'right';
    // Only a hint that sounds, and for the same side, or the roundabout you are on, tells this turn already.
    const told = hints.some((h) => {
      const [from, to] = reach(h, madeAlong);
      return h.kind === 'roundabout' ? m > from - NAMED_M && m < to + NAMED_M : Math.abs(from - m) < NAMED_M && moveOf(h) === side;
    });
    if (Math.abs(angle) >= BEND_DEG && !told) hints.push({ at, kind: 'turn', side, angle });
  }
  hints.sort((a, b) => a.at - b.at);
  const own = [pointAt(points, along, sameM), ...points.filter((_, i) => along[i] > sameM && along[i] < backM), pointAt(points, along, backM)];
  const jumps = line.jumps?.filter((j) => j.toM <= sameM);
  return { line: { points: made, hints, ...(jumps ? { jumps } : {}) }, sameM, way, own, extraM };
}

/** After you took one: the route you left is now the other way there, so a wrong tap is one tap back. */
export const wayBack = (before: TurnLine, taken: OtherWay): OtherWay => ({ line: before, sameM: taken.sameM, way: taken.own, own: taken.way, extraM: -taken.extraM });

/** Past this you have taken your own way there. */
const PASSED_M = 10;
export const stillAhead = (way: OtherWay, alongM: number): boolean => alongM < way.sameM + PASSED_M;

/** Whole minutes longer (or shorter, below zero) at your own pace. */
export const extraMinutes = (way: OtherWay, secPerM: number): number => Math.round((way.extraM * secPerM) / 60) || 0;
