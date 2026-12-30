// A new route when you left yours: from where you are to a piece of your route further on, and from there your route as
// it was. So you run on in place of going back, and the run stays about as long as it was.

import type { RoutePoint } from '../../../models/route';
import type { Jump, TurnHint, TurnLine } from '../../../models/turnCue';
import { bearing, cumulative, metersBetween } from '../routeGeometry';
import { onLine, quiet } from './otherWays';
import { pointAt } from './terrain';
import { signedAngle } from './turnRequest';

/** Where you are, and what of your route is behind you. */
export interface LeftAt {
  me: RoutePoint;
  /** The way you run, in degrees from the north. */
  heading?: number;
  /** Metres along the route where you left it. */
  alongM: number;
  /** False when the phone never found you on it: then no piece is behind you. */
  found: boolean;
}

export interface NewRoute {
  line: TurnLine;
  /** Your route is the same up to here. */
  sameM: number;
  /** Longer than what was left of your route; below zero is shorter. */
  extraM: number;
  /** From you to the place on your route that was asked. */
  wayM: number;
}

// Streets do not go straight to where you want to be.
const DETOUR = 1.3;
const STEP_M = 25;
// A shorter way home is less of a loss than running back to a piece you cut off.
const SHORTER_COUNTS = 0.4;
// Turning round costs you this much, unless the route is right beside you.
const BEHIND_M = 300;
const BEHIND_DEG = 100;
const BESIDE_M = 30;
// Not on the route yet: the nearest piece, and of two as near the first.
const EARLIER_COUNTS = 0.02;
const TRIES = 3;
// A way that is long the first time may cross a water or a railway: so many places to compare it with.
const COMPARED = 5;
// About three minutes of running: more than you would take without knowing.
const LONG_M = 500;
const APART_M = 300;
// The planner is asked for a place past where you come onto the route, so that it names the turn there.
const PAST_M = 120;
const QUIET_M = 30;
// As near as the planner puts a place on the path it belongs to.
const ON_PLACE_M = 25;
const NEAR_HOME_M = 60;
const FROM_YOU_M = 150;
const SAME_WAY_DEG = 90;
const LAST_M = 20;
const FIRST_M = 30;
const AROUND_DEG = 120;

/** So much longer than your route that you want to know it. */
export const isLong = (route: Pick<NewRoute, 'extraM'>): boolean => route.extraM > LONG_M;

const costs = (extraM: number) => (extraM > 0 ? extraM : -extraM * SHORTER_COUNTS);
/** The one that changes your run least; for turning round it has to be clearly shorter. One that cuts a large piece off
 * your training never wins from a long way round. */
export function better(a: NewRoute | undefined, b: NewRoute, heading?: number): NewRoute {
  const cost = (route: NewRoute) => costs(route.extraM) + (beginsBehind(route.line, route.sameM, heading) ? BEHIND_M : 0);
  return a && (b.extraM < -LONG_M || cost(a) <= cost(b)) ? a : b;
}

/** Metres along the line for the screen: standing at a jump you are already past it. */
export function pastJump(line: Pick<TurnLine, 'jumps'> | undefined, alongM: number): number {
  return line?.jumps?.find((j) => alongM >= j.fromM - 1 && alongM < j.toM)?.toM ?? alongM;
}

/** The points that end a jump, for the phone: its metres differ a little from these. */
export function jumpEnds({ points, jumps = [] }: TurnLine): number[] {
  const along = cumulative(points);
  return jumps.map(({ fromM, toM }) => along.findIndex((m, i) => i > 0 && Math.abs(m - toM) < 0.5 && Math.abs(along[i - 1] - fromM) < 0.5)).filter((i) => i > 0);
}

/** Whether the new route that leaves the line at `sameM` begins behind you. That has to be said, by the way you run now. */
export function beginsBehind({ points, jumps = [] }: TurnLine, sameM: number, heading: number | undefined): boolean {
  const from = jumps.find((j) => Math.abs(j.fromM - sameM) < 1)?.toM;
  if (from === undefined || heading === undefined) return false;
  const along = cumulative(points);
  return Math.abs(signedAngle(heading, bearing(pointAt(points, along, from), pointAt(points, along, from + FIRST_M)))) > AROUND_DEG;
}

/** The nearest piece of the route that you still have to run, and how far it is. A jump is no piece. */
export function pieceAhead({ points, jumps = [] }: { points: readonly RoutePoint[]; jumps?: readonly Jump[] }, along: readonly number[], { me, alongM, found }: Pick<LeftAt, 'me' | 'alongM' | 'found'>): { m: number; far: number } {
  let from = found ? alongM : 0;
  let near = { m: from, far: Infinity };
  const look = (toM: number) => {
    if (toM < from) return;
    const here = onLine(points, along, me, from, toM);
    if (here.far < near.far) near = here;
  };
  for (const jump of jumps) {
    // Standing at a jump, or before the phone found you, what lies before it is not yours any more.
    if (jump.toM <= from) continue;
    if (found && jump.fromM > from + 1) look(jump.fromM);
    from = jump.toM;
  }
  look(along[along.length - 1]);
  return near;
}

/** A little past where you come onto the route, and not at a turn. */
function pastPlace(line: TurnLine, along: readonly number[], join: number): number[] {
  const totalM = along[along.length - 1];
  let m = join + PAST_M;
  while (m < totalM && !quiet(line, along, m, QUIET_M)) m += STEP_M / 5;
  return m < totalM - QUIET_M ? [m] : [];
}

/** Turning back to where you left your route. Nothing before you were on it, or near its end. */
export const placeBack = (line: TurnLine, { alongM, found }: LeftAt): number | undefined => (found ? pastPlace(line, cumulative(line.points), pastJump(line, alongM))[0] : undefined);

/** Metres to where you left your route, for a way to that place. */
export const backM = (line: TurnLine, { alongM }: LeftAt, route: NewRoute, placeM: number): number => Math.max(0, route.wayM - (placeM - pastJump(line, alongM)));

/** Places on your route to ask a way to, the best one first. The end of the
 * route is always one, that is where you go home; not before you began, or the whole run would be gone. */
export function placesToJoin(line: TurnLine, { me, heading, alongM, found }: LeftAt, tries = TRIES): number[] {
  const along = cumulative(line.points);
  const totalM = along[along.length - 1];
  const from = found ? alongM : 0;
  const all: { m: number; cost: number }[] = [];
  for (let m = pastJump(line, from); m < totalM; m += STEP_M) {
    const at = pointAt(line.points, along, m);
    const far = metersBetween(me, at);
    if (!found) {
      all.push({ m, cost: far + m * EARLIER_COUNTS });
      continue;
    }
    const longer = far * DETOUR - (m - from);
    const behind = heading !== undefined && far > BESIDE_M && Math.abs(signedAngle(heading, bearing(me, at))) > BEHIND_DEG;
    all.push({ m, cost: far + costs(longer) + (behind ? BEHIND_M : 0) });
  }
  all.sort((a, b) => a.cost - b.cost || a.m - b.m);
  const joins: number[] = [];
  for (const { m } of all) {
    if (joins.length >= tries - 1) break;
    if (joins.every((j) => Math.abs(j - m) >= APART_M)) joins.push(m);
  }
  const places = joins.flatMap((join) => pastPlace(line, along, join));
  return [...new Set(found ? [...places, totalM] : places)];
}

/** The other places to ask when the first way is a long one, without those you have. */
export const placesToCompare = (line: TurnLine, at: LeftAt, had: readonly number[]): number[] => placesToJoin(line, at, COMPARED).filter((m) => had.every((h) => Math.abs(h - m) > 1));

/** The answer of the planner from you to `placeM`, as a whole route. Nothing when it sends you back or comes the wrong way in. */
export function newRoute(line: TurnLine, { me, alongM, found }: LeftAt, placeM: number, answer: TurnLine): NewRoute | undefined {
  const { points } = line;
  const along = cumulative(points);
  const totalM = along[along.length - 1];
  const theirs = cumulative(answer.points);
  const wayM = theirs[theirs.length - 1];
  const home = placeM >= totalM;
  const target = pointAt(points, along, placeM);
  if (answer.points.length < 2 || wayM < LAST_M || answer.hints.some((h) => h.kind === 'around')) return undefined;
  if (metersBetween(answer.points[0], me) > FROM_YOU_M || metersBetween(answer.points[answer.points.length - 1], target) > (home ? NEAR_HOME_M : ON_PLACE_M)) return undefined;
  if (!home) {
    const comes = bearing(pointAt(answer.points, theirs, wayM - LAST_M), pointAt(answer.points, theirs, wayM));
    const goes = bearing(pointAt(points, along, placeM - LAST_M), target);
    if (Math.abs(signedAngle(comes, goes)) > SAME_WAY_DEG) return undefined;
  }
  const from = found ? alongM : 0;
  // The phone goes on on the new line only from the very same start.
  const head = points.filter((_, i) => i === 0 || along[i] <= from);
  // Exactly where you left it, so that what is behind you stays as long as it was.
  if (from - along[head.length - 1] > 1) head.push(pointAt(points, along, from));
  const kept = points.filter((_, i) => i === 0 || along[i] <= from).length;
  const tailFrom = home ? points.length : along.findIndex((m) => m > placeM + 1);
  const moved = (h: TurnHint, by: number): TurnHint => ({ ...h, at: h.at + by, ...(h.exit ? { exit: { ...h.exit, at: h.exit.at + by } } : {}) });
  const tail = tailFrom < 0 ? [] : points.slice(tailFrom);
  const madeAlong = cumulative([...head, answer.points[0]]);
  const made: TurnLine = {
    jumps: [...(line.jumps ?? []).filter((j) => j.toM <= from), { fromM: madeAlong[head.length - 1], toM: madeAlong[head.length] }],
    points: [...head, ...answer.points, ...tail],
    hints: [
      ...line.hints.filter((h) => h.at < kept && (!h.exit || h.exit.at < kept)),
      ...answer.hints.map((h) => moved(h, head.length)),
      ...(tail.length > 0 ? line.hints.filter((h) => h.at >= tailFrom).map((h) => moved(h, head.length + answer.points.length - tailFrom)) : []),
    ],
  };
  return { line: made, sameM: from, wayM, extraM: wayM + (totalM - placeM) - (totalM - from) };
}
