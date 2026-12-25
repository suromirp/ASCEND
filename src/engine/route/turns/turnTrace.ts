// The turns of a loop from a source that lays the line on the paths (Valhalla). The loop itself stays the line you
// follow. What the source names is put on it; where it says nothing the bends of the line decide, because silence means
// straight on. Only a bend that surely has no other way to go is silent.

import type { RoutePoint } from '../../../models/route';
import type { NamedTurn, PathAnswer, PathPoint, TurnAnswer, TurnHint } from '../../../models/turnCue';
import { bearing, cumulative, metersBetween } from '../routeGeometry';
import { pointAt } from './terrain';
import { MIN_TURN_DEG, moveOf } from './turnCues';
import { signedAngle, toSegment } from './turnRequest';

// A saved route has points only at its bends, up to 5 m beside the path, so the work is done on points this close.
const STEP_M = 5;
const ON_LINE_M = 8;
// A loop can pass one place twice: then the way you come from and the distance tell which time it is.
const SAME_WAY_DEG = 60;
// This much difference in distance between two turns weighs as much as a turn that finds no place.
const DRIFT_M = 200;
// How far before and after a bend you look: a small step aside to cross a street is still straight on.
const LOOK_M = 15;
// A thinned route cuts its corners, so a named turn may bend much less on the loop. Where the loop bends less than this
// part of it, you go straight on and nothing is said.
const MIN_SEEN_PART = 0.25;
// Gaps between the parts of an answer only add to the distance; this much less is allowed.
const SLACK_M = 50;
// Two laps can score the same; then the earliest counts, and not a rounding in the sums.
const TIE = 1e-6;
// Two signs of the same turn lie this close together; the other way round it is a turn of its own.
const SAME_TURN_M = 20;
const SAME_PLACE_M = 8;
// Turning back runs over the very same path. A hairpin does not: its legs drift apart.
const MIN_BACK_DEG = 150;
type Widths = [atM: number, widthM: number][];
const BACK_WIDTHS: Widths = [[10, 1.5], [25, 2]];
// The planner leaves short stubs in a loop; so close to the tip a hairpin is told by a smaller width.
const STUB_WIDTHS: Widths = [[5, 0.4], [10, 0.4]];
// The legs of a tip as wide as a street still count as going back, but not as the same path.
const BACK_LOOK_M = 25;
const BACK_LOOK_WIDTH_M = 15;
// With less of the loop on known paths a fork could stay silent.
const MIN_KNOWN = 0.8;

type Ask<T> = (loop: readonly RoutePoint[]) => Promise<PathAnswer<T>>;
interface Line {
  points: RoutePoint[];
  along: number[];
}

export async function tracedLine(loop: readonly RoutePoint[], askTurns: Ask<NamedTurn>, askPaths: Ask<PathPoint>): Promise<TurnAnswer> {
  const points = loop.filter((p, i) => i === 0 || metersBetween(loop[i - 1], p) > 0);
  if (points.length < 2) return { ok: false, reason: 'none' };
  const turns = await askTurns(points);
  if (!turns.ok) return turns;
  const paths = await askPaths(points);
  if (!paths.ok) return paths;

  const line = filled(points);
  const { along } = line;
  const onPath = line.points.map((p) => paths.found.some((q, k) => k > 0 && q.joined && toSegment(p, paths.found[k - 1], q) <= ON_LINE_M));
  const choices = paths.found.filter((q) => q.choice);
  if (onPath.filter(Boolean).length < onPath.length * MIN_KNOWN) return { ok: false, reason: 'none' };

  const back = turningBack(line);
  const named = place(line, turns.found).filter(({ hint }) => !back.some((b) => Math.abs(along[b.at] - along[hint.at]) <= SAME_PLACE_M));
  // A sign that makes no sound may not keep a bend silent.
  const taken = [...back, ...named.map(({ hint }) => hint).filter((h) => moveOf(h) !== undefined)];
  const inRoundabout = (i: number) => named.some(({ hint, lengthM }) => lengthM > 0 && along[i] >= along[hint.at] && along[i] <= along[hint.at] + lengthM + SAME_PLACE_M);
  const silent = (i: number) => onPath[i] && !choices.some((q) => metersBetween(q, line.points[i]) <= LOOK_M);
  // Where the loop goes back beside itself nothing is silent.
  const goesBack = (i: number) => metersBetween(pointAt(line.points, along, along[i] - BACK_LOOK_M), pointAt(line.points, along, along[i] + BACK_LOOK_M)) <= BACK_LOOK_WIDTH_M;
  // The sharpest first, so that a wide curve of many points counts once.
  for (const bend of sharpestFirst(bends(line))) {
    const has = taken.some((h) => Math.abs(along[h.at] - along[bend.at]) <= (h.side === bend.side ? SAME_TURN_M : SAME_PLACE_M));
    if (!has && !inRoundabout(bend.at) && (!silent(bend.at) || goesBack(bend.at))) taken.push(bend);
  }
  return { ok: true, line: onLoop(points, line, taken) };
}

/** The line with a point every few metres; its own points stay. */
function filled(points: readonly RoutePoint[]): Line {
  const out: RoutePoint[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const length = metersBetween(a, b);
    const steps = Math.max(1, Math.ceil(length / STEP_M));
    for (let k = 1; k < steps; k++) out.push({ ...b, ...pointAt([a, b], [0, length], (length * k) / steps) });
    out.push(b);
  }
  return { points: out, along: cumulative(out) };
}

/** The loop as it was, with a point added only where a turn has none. */
function onLoop(points: readonly RoutePoint[], line: Line, taken: readonly TurnHint[]): { points: RoutePoint[]; hints: TurnHint[] } {
  const own = new Set(points);
  const kept = line.points.map((p, i) => own.has(p) || taken.some((h) => h.at === i));
  const index: number[] = [];
  kept.reduce((n, keep, i) => ((index[i] = n), n + (keep ? 1 : 0)), 0);
  return { points: line.points.filter((_, i) => kept[i]), hints: [...taken].sort((a, b) => a.at - b.at).map((h) => ({ ...h, at: index[h.at] })) };
}

/** The tips of the pieces there and back. */
function turningBack(line: Line): TurnHint[] {
  const { points, along } = line;
  const samePath = (tip: number, widths: Widths) =>
    widths.every(([d, width]) => {
      const [before, after] = [along[tip] - d, along[tip] + d];
      if (before < 0 || after > along[along.length - 1]) return false;
      const back = pointAt(points, along, after);
      return points.some((p, i) => i > 0 && along[i] >= before - STEP_M * 2 && along[i - 1] <= before + STEP_M * 2 && toSegment(back, points[i - 1], p) <= width);
    });
  // Close to the tip every point sees the whole bend; the line itself flips at one of them.
  const flip = (i: number) => (i < 1 || i > points.length - 2 ? 0 : Math.abs(signedAngle(bearing(points[i - 1], points[i]), bearing(points[i], points[i + 1]))));
  const tipNear = (at: number) => points.reduce((best, _, i) => (Math.abs(along[i] - along[at]) <= LOOK_M && flip(i) > flip(best) ? i : best), at);
  const tips: TurnHint[] = [];
  const seen: number[] = [];
  for (const { at, angle } of sharpestFirst(bends(line))) {
    if (Math.abs(angle) < MIN_BACK_DEG) break;
    // Only the sharpest point of a bend can be the tip.
    if (seen.some((m) => Math.abs(m - along[at]) <= SAME_TURN_M)) continue;
    seen.push(along[at]);
    const tip = tipNear(at);
    if (tips.some((t) => Math.abs(along[t.at] - along[tip]) <= SAME_TURN_M)) continue;
    if (samePath(tip, BACK_WIDTHS) || samePath(tip, STUB_WIDTHS)) tips.push({ at: tip, kind: 'around', angle: 180 });
  }
  return tips;
}

const sharpestFirst = (found: TurnHint[]): TurnHint[] => found.sort((a, b) => Math.abs(b.angle) - Math.abs(a.angle));

/**
 * The named turns on the loop: the places, in order, that suit most turns and their distances best. One turn that does
 * not fit is left out and does not pull the others along; its bend is still there.
 */
function place(line: Line, turns: readonly NamedTurn[]): { hint: TurnHint; lengthM: number }[] {
  const { along } = line;
  interface Spot {
    turn: NamedTurn;
    nth: number;
    at: number;
    score: number;
    before?: Spot;
  }
  const spots: Spot[] = [];
  const cost = (differs: number) => Math.min(1, Math.abs(differs) / DRIFT_M);
  for (const [nth, turn] of turns.entries()) {
    for (const at of spotsOf(line, turn)) {
      const own = 1 - cost(turn.part === 0 ? along[at] - turn.partM : Math.min(0, along[at] - turn.partM * 0.97 + SLACK_M) / 2);
      const spot: Spot = { turn, nth, at, score: own };
      for (const before of spots) {
        if (before.nth === nth || before.at > at) continue;
        // Two parts can both name the turn between them.
        if (before.turn.part !== turn.part && before.turn.side === turn.side && along[at] - along[before.at] <= SAME_PLACE_M) continue;
        const score = before.score + (before.turn.part === turn.part ? 1 - cost(along[at] - along[before.at] - (turn.partM - before.turn.partM)) : own);
        if (score > spot.score + TIE) Object.assign(spot, { score, before });
      }
      spots.push(spot);
    }
  }
  const placed: { hint: TurnHint; lengthM: number }[] = [];
  let spot = spots.reduce<Spot | undefined>((best, s) => (!best || s.score > best.score + TIE ? s : best), undefined);
  for (; spot; spot = spot.before) {
    const { kind, side, angle, lengthM } = spot.turn;
    if (kind === 'around' || (kind === 'turn' && bendAt(line, spot.at) * (side === 'left' ? -1 : 1) < Math.abs(angle) * MIN_SEEN_PART)) continue;
    placed.unshift({ hint: { at: spot.at, kind, ...(side ? { side } : {}), angle }, lengthM });
  }
  return placed.filter((_, i) => !stepsAside(line, placed[i]?.hint, placed[i + 1]?.hint) && !stepsAside(line, placed[i - 1]?.hint, placed[i]?.hint));
}

/** A small step aside to cross a street: two turns that take each other back, after which you go on as before. */
function stepsAside({ points, along }: Line, a: TurnHint | undefined, b: TurnHint | undefined): boolean {
  if (a?.kind !== 'turn' || b?.kind !== 'turn' || a.side === b.side || along[b.at] - along[a.at] > SAME_PLACE_M) return false;
  const before = bearing(pointAt(points, along, along[a.at] - LOOK_M), points[a.at]);
  const after = bearing(points[b.at], pointAt(points, along, along[b.at] + LOOK_M));
  return Math.abs(signedAngle(before, after)) < MIN_TURN_DEG;
}

/** Every time the loop passes the place of a turn, coming from the same way: the nearest point of each time. */
function spotsOf({ points, along }: Line, turn: NamedTurn): number[] {
  const spots: number[] = [];
  const far = (i: number) => metersBetween(points[i], turn);
  for (let i = 1; i < points.length; i++) {
    if (far(i) > ON_LINE_M || Math.abs(signedAngle(bearing(points[i - 1], points[i]), turn.heading)) > SAME_WAY_DEG) continue;
    const last = spots[spots.length - 1];
    if (last !== undefined && along[i] - along[last] <= ON_LINE_M * 2) {
      if (far(i) < far(last)) spots[spots.length - 1] = i;
    } else spots.push(i);
  }
  return spots;
}

const bendAt = ({ points, along }: Line, at: number): number =>
  signedAngle(bearing(pointAt(points, along, along[at] - LOOK_M), points[at]), bearing(points[at], pointAt(points, along, along[at] + LOOK_M)));

function bends(line: Line): TurnHint[] {
  const found: TurnHint[] = [];
  for (let at = 1; at < line.points.length - 1; at++) {
    const angle = bendAt(line, at);
    if (Math.abs(angle) >= MIN_TURN_DEG) found.push({ at, kind: 'turn', side: angle < 0 ? 'left' : 'right', angle });
  }
  return found;
}
