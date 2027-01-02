// A route over the hill you start at, for a run on time that asks climb but is no hill training: up, down another side
// and up again, as often as the time allows. One call to the route planner gives the ways up and the paths between their
// feet; the rest is arithmetic on that line.

import type { HillKind, HillSpot, RouteFn, RoutePoint, RouteProposal, RouteTarget, RoutedLine } from '../../../models/route';
import { lineThresholdM } from '../elevation';
import { ascentOf, cumulative, lineLength, metersBetween } from '../routeGeometry';
import { ASCENT_LEAN_MAX, FAR_OFF, MAX_REPEATS, MIN_ASCENT_TARGET_M, MIN_CLIMB_M, type PlanInput } from './planInput';
import { TIME_CLOSE, isTimedRun } from './loopBand';
import { askedSize, loopSize } from './runTime';
import { START_GAP_NOTE_M, anchorLine, failed, proposal, reversed, routeOptions, usable } from './searchSteps';

// A start this close to the foot is the foot.
const SAME_FOOT_M = 100;
// A way up is no longer than this over the paths, and a path between two feet no longer than that.
const SIDE_MAX_M = 1_600;
const LINK_MAX_M = 1_200;
// Another way up gives at least this share of the highest one.
const SIDE_SHARE = 0.6;
// How much less a stretch you have had already is worth, and turning round at the foot to go back up.
const REPEAT_COST = 0.45;
const TURN_COST = 0.25;
// And the same lap once more: the other way round is a change too.
const SAME_LAP_COST = 0.08;
// The steepest route is one of its own only when it gives this much more climb.
const CLEARLY_MORE = 1.05;

/** Whether this training goes over a hill you start at: a hill training has its own repeats, and a walk its own sum. */
export const goesOverHill = (target: RouteTarget): boolean => isTimedRun(target) && target.hillRepeats === false && target.ascentM >= MIN_ASCENT_TARGET_M;

// A piece of the planner's line with its number, so a stretch you had before is known by it.
interface Leg {
  id: number;
  points: RoutePoint[];
  m: number;
}
// From the top back to the top: down one side, along the bottom, up the same or another side.
interface Lap {
  points: RoutePoint[];
  legs: Leg[];
  up: number;
  turns: boolean;
  m: number;
  climbM: number;
}

// Where the line passes each waypoint, in order, as close as it can: the line comes back to the top and the feet more
// than once, so the nearest point alone is not enough.
export function passesAt(points: readonly RoutePoint[], waypoints: readonly RoutePoint[]): number[] {
  const back: Int32Array[] = [];
  let cost = Float64Array.from(points, (p) => metersBetween(p, waypoints[0]));
  for (const w of waypoints.slice(1)) {
    const from = new Int32Array(points.length);
    const next = new Float64Array(points.length);
    let best = 0;
    for (let i = 0; i < points.length; i++) {
      if (cost[i] < cost[best]) best = i;
      from[i] = best;
      next[i] = cost[best] + metersBetween(points[i], w);
    }
    back.push(from);
    cost = next;
  }
  let at = cost.indexOf(Math.min(...cost));
  const out = [at];
  for (const from of back.reverse()) {
    at = from[at];
    out.unshift(at);
  }
  return out;
}

const join = (parts: RoutePoint[][]): RoutePoint[] => parts.flatMap((p, i) => (i === 0 ? p : p.slice(1)));

// The way to the top from the start, and every way up with the paths between their feet.
interface Ground {
  way: RoutePoint[];
  ups: Leg[];
  links: { from: number; to: number; leg: Leg }[];
}

// One line past everything: start, foot, top, down the second side, back to the first foot, along to the third, up.
function wayPoints(start: RoutePoint, hill: HillSpot): { points: RoutePoint[]; near: boolean } {
  const near = metersBetween(start, hill.feet[0]) <= SAME_FOOT_M;
  const first = near ? start : hill.feet[0];
  const [, second, third] = hill.feet;
  return { near, points: [start, ...(near ? [] : [first]), hill.top, ...(second ? [second, first] : []), ...(second && third ? [third, hill.top] : [])] };
}

function groundOf(line: RoutePoint[], points: RoutePoint[], near: boolean): Ground | undefined {
  const at = passesAt(line, points);
  const piece = (i: number) => line.slice(at[i], at[i + 1] + 1);
  const leg = (id: number, p: RoutePoint[]): Leg => ({ id, points: p, m: lineLength(p) });
  const o = near ? 0 : 1;
  const ups = [leg(0, piece(o))];
  const links: Ground['links'] = [];
  if (points.length > o + 2) {
    ups.push(leg(1, reversed(piece(o + 1))));
    links.push({ from: 1, to: 0, leg: leg(10, piece(o + 2)) });
  }
  if (points.length > o + 4) {
    ups.push(leg(2, piece(o + 4)));
    links.push({ from: 0, to: 2, leg: leg(11, piece(o + 3)) });
  }
  if (ups[0].points.length < 2) return undefined;
  return { way: near ? ups[0].points : join([piece(0), ups[0].points]), ups, links };
}

function lapsOf({ ups, links }: Ground, climbOf: (p: RoutePoint[]) => number): Lap[] {
  const gain = (l: Leg) => (l.points[l.points.length - 1]?.ele ?? 0) - (l.points[0]?.ele ?? 0);
  const most = Math.max(...ups.map(gain));
  const good = ups.filter((l) => l.points.length > 1 && l.m <= SIDE_MAX_M && gain(l) >= Math.max(MIN_CLIMB_M, most * SIDE_SHARE));
  const lap = (legs: Leg[], parts: RoutePoint[][], up: number, turns: boolean): Lap => {
    const points = join(parts);
    return { points, legs, up, turns, m: lineLength(points), climbM: climbOf(points) };
  };
  const same = good.map((l) => lap([l, l], [reversed(l.points), l.points], l.id, true));
  const over = links.flatMap(({ from, to, leg }) => {
    const a = good.find((l) => l.id === from);
    const b = good.find((l) => l.id === to);
    if (!a || !b || leg.points.length < 2 || leg.m > LINK_MAX_M) return [];
    return [
      lap([a, leg, b], [reversed(a.points), leg.points, b.points], b.id, false),
      lap([b, leg, a], [reversed(b.points), reversed(leg.points), a.points], a.id, false),
    ];
  });
  return [...over, ...same].filter((l) => l.climbM >= MIN_CLIMB_M);
}

// A point halfway along a way up, for its label on the map.
function middleOf(points: RoutePoint[]): RoutePoint {
  const along = cumulative(points);
  const half = along[along.length - 1] / 2;
  const { lat, lon } = points[Math.max(0, along.findIndex((m) => m >= half))];
  return { lat, lon };
}

/** Both routes over the hill from one line of the route planner; undefined when they do not fill the training. */
function hillRoutes(line: RoutedLine, start: RoutePoint, hill: HillSpot, target: RouteTarget, toPath: RoutePoint[]): Record<HillKind, RouteProposal> | undefined {
  const { points: via, near } = wayPoints(start, hill);
  const ground = groundOf(line.points, via, near);
  if (!ground) return undefined;
  // From your start to the first path, only on the way out and home and never in a lap.
  ground.way = [...toPath, ...ground.way];
  const threshold = lineThresholdM(line.points.map((p) => p.ele), line.height?.kind);
  const climbOf = (p: RoutePoint[]) => ascentOf(p, threshold);
  const laps = lapsOf(ground, climbOf);
  if (laps.length === 0) return undefined;
  const wayM = lineLength(ground.way);
  const wayUp = climbOf(ground.way) + climbOf(reversed(ground.way));
  const size = (m: number, up: number) => loopSize({ distanceM: m, ascentM: up }, target);
  const rate = (l: Lap) => l.climbM / size(l.m, l.climbM);
  const lapM = Math.round(Math.min(...laps.map((l) => size(l.m, l.climbM))));
  const limit = askedSize(target) * (1 + Math.min(TIME_CLOSE, target.overLimit ?? TIME_CLOSE));
  // After Langer or Korter you asked a time, so the climb follows.
  const climbLimit = target.run?.moved ? Infinity : target.ascentM * (1 + ASCENT_LEAN_MAX);
  const made = (kind: HillKind): RouteProposal | undefined => {
    const chosen: Lap[] = [];
    const had = new Set([0]);
    let m = 2 * wayM;
    let up = wayUp;
    const worth = (l: Lap) => {
      if (kind === 'steepest') return rate(l);
      const again = l.legs.reduce((sum, leg) => sum + (had.has(leg.id) ? leg.m : 0), 0) / l.m;
      return rate(l) * (1 - REPEAT_COST * again - (l.turns ? TURN_COST : 0) - SAME_LAP_COST * chosen.filter((c) => c === l).length);
    };
    while (chosen.length + 1 < MAX_REPEATS) {
      const fits = laps.filter((l) => size(m + l.m, up + l.climbM) <= limit && up + l.climbM <= climbLimit);
      if (fits.length === 0) break;
      const next = fits.reduce((best, l) => (worth(l) > worth(best) + 1e-9 ? l : best));
      chosen.push(next);
      next.legs.forEach((l) => had.add(l.id));
      m += next.m;
      up += next.climbM;
    }
    if (chosen.length === 0 || size(m, up) < askedSize(target) * FAR_OFF) return undefined;
    const points = join([ground.way, ...chosen.map((l) => l.points), reversed(ground.way)]);
    const ups = [0, ...chosen.map((l) => l.up)];
    const sides = ground.ups.map((l) => ({ at: middleOf(l.points), times: ups.filter((id) => id === l.id).length })).filter((s) => s.times > 0);
    const p = proposal('simple', line, points, { repeats: ups.length, repeatedShare: 1, hill: { kind, lapM, top: { lat: hill.top.lat, lon: hill.top.lon }, sides } });
    // Turning at the foot is what this route is, no dead end to warn about.
    const { deadEnds: _ends, ...rest } = p;
    return rest;
  };
  const varied = made('varied');
  const steepest = made('steepest');
  const some = varied ?? steepest;
  if (!some) return undefined;
  const both = { varied: varied ?? some, steepest: steepest ?? some };
  const most = Math.max(both.varied.ascentM, both.steepest.ascentM);
  // At the most times up the app plans, it is not the time that stops it.
  const capped = (both.steepest.repeats ?? 1) >= MAX_REPEATS;
  const named = (p: RouteProposal): RouteProposal => (capped ? p : { ...p, hill: { ...(p.hill as NonNullable<RouteProposal['hill']>), most } });
  // Clearly more climb or it is no second choice.
  if (both.steepest.ascentM < both.varied.ascentM * CLEARLY_MORE) return { varied: named(both.varied), steepest: named(both.varied) };
  return { varied: named(both.varied), steepest: named(both.steepest) };
}

/** One call for the routes over the hill of `input.hill`; undefined when there is none or it does not work out. */
export async function proposeHillRoutes(input: PlanInput, route: RouteFn): Promise<Record<HillKind, RouteProposal> | undefined> {
  const { start, target } = input;
  if (!input.hill || input.hill.feet.length === 0 || !goesOverHill(target)) return undefined;
  // A foot in a stretch you avoid: the other ways up remain.
  const [first, ...others] = input.hill.feet;
  const hill: HillSpot = { top: input.hill.top, feet: [first, ...others.filter((f) => !input.avoid?.some((a) => metersBetween(a, f) <= a.radiusM))] };
  const answer = await route(wayPoints(start, hill).points, routeOptions(input));
  if (failed(answer)) return undefined;
  const anchored = input.anchor ? anchorLine(answer.line.points, start, false) : { points: answer.line.points, gapM: 0 };
  const both = hillRoutes(answer.line, start, hill, target, anchored.points.slice(0, anchored.points.length - answer.line.points.length));
  if (!both || !usable(input, both.varied) || !usable(input, both.steepest)) return undefined;
  if (anchored.gapM < START_GAP_NOTE_M) return both;
  return { varied: { ...both.varied, startGapM: anchored.gapM }, steepest: { ...both.steepest, startGapM: anchored.gapM } };
}

/** Whether the two really are two. */
export const twoHillRoutes = (hill: Record<HillKind, RouteProposal> | undefined): boolean => !!hill && hill.steepest.hill?.kind === 'steepest' && hill.varied.hill?.kind === 'varied';
