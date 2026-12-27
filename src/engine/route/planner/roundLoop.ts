// The round loop ('adventure'): shape before length. The backbone is a circle through the start;
// three directions in fixed order, one call per try, at most MAX_ROUTE_CALLS (a run on time one more), each answer pruned.
// Clean and in band (a run on time: close to its minutes): done. Clean but wrong length: scale the radius. Not clean: next direction.
// A point is never dropped because of a branch.

import type { RouteFailure, RouteFn, RoutePoint, RouteProposal, RouteTarget } from '../../../models/route';
import { crossesAny, insideAny, tooTiny } from '../routeAdjust';
import { isCleanLoop, loopRepeatedShare, metersBetween } from '../routeGeometry';
import { LOOP_HALF, closeOnTime, isTimedRun, lengthOff, withinLoopBand, loopRepeatOf } from './loopBand';
import { type AscentLean, type PlanInput, type PlanOutcome, MAX_ROUTE_CALLS, MAX_RESERVE_LOOP_CALLS, MAX_TIMED_LOOP_CALLS, SHORT_ASCENT } from './planInput';
import { askedSize, loopSize } from './runTime';
import { ascentMiss, missScore } from './loopScore';
import { type AdventureShape, VIA_TOUCH_M, type Via, viaLoopVias, adventureVias, prunedLine } from './loopVias';
import { loopDirections, pulledRing, loopRing, asksAscent } from './loopCircle';
import { DETOUR, usableHill, routeOptions, failed, stops, anchorLine, proposal, START_GAP_NOTE_M, leanOf } from './searchSteps';

interface LoopTry {
  p: RouteProposal;
  clean: boolean;
  // Repeated share outside the approach (loopRepeatedShare), not `repeatedShare` of the whole
  // line.
  repeat: number;
  order: number;
}
// Choice between tries: a real loop first, then in band (even when a cleaner one is outside),
// then clean, then smallest miss, then least repeat, then the first try, which makes it
// deterministic.
const isRealLoop = (t: LoopTry): boolean => t.clean || ((t.p.deadEnds ?? 0) === 0 && t.repeat <= LOOP_HALF);

// For a run on time: an easy or long run puts time first and climb second, a hill training climb first within the time.
// Undefined when neither decides.
function betterOnTime(a: RouteProposal, b: RouteProposal, target: RouteTarget, lean: AscentLean): boolean | undefined {
  const climbOff = (p: RouteProposal) => (asksAscent(target) ? ascentMiss((p.ascentM - target.ascentM) / target.ascentM, lean) : 0);
  const climb = climbOff(a) - climbOff(b);
  const time = lengthOff(a, target) - lengthOff(b, target);
  const fits = target.hillRepeats ? withinLoopBand : closeOnTime;
  if (fits(a, target) !== fits(b, target)) return fits(a, target);
  if (fits(a, target) && Math.abs(climb) > 1e-9) return climb < 0;
  return Math.abs(time) > 1e-9 ? time < 0 : undefined;
}
function betterLoop(a: LoopTry, b: LoopTry | undefined, target: RouteTarget, lean: AscentLean = 'exact'): boolean {
  if (!b) return true;
  const realA = isRealLoop(a);
  if (realA !== isRealLoop(b)) return realA;
  const inA = withinLoopBand(a.p, target);
  if (inA !== withinLoopBand(b.p, target)) return inA;
  if (a.clean !== b.clean) return a.clean;
  const onTime = isTimedRun(target) ? betterOnTime(a.p, b.p, target, lean) : undefined;
  if (onTime !== undefined) return onTime;
  const off = missScore(a.p, target, lean) - missScore(b.p, target, lean);
  if (Math.abs(off) > 1e-9) return off < 0;
  if (Math.abs(a.repeat - b.repeat) > 1e-9) return a.repeat < b.repeat;
  return a.order < b.order;
}

// The radius scales at most this much per try, so a far-off answer (a barrier) does not upset
// everything.
const SCALE_MIN = 0.6;
const SCALE_MAX = 1.6;

// The next scale for a loop of the wrong length. With one answer in this direction: asked over got. With two the streets
// have shown how the length follows the circle, so the line through both says where the asked length lies.
function nextScale(asked: number, scale: number, got: number, before: { scale: number; got: number } | undefined): number {
  const plain = scale * Math.min(SCALE_MAX, Math.max(SCALE_MIN, asked / Math.max(1, got)));
  if (!before || Math.abs(got - before.got) < 1 || (got - before.got) * (scale - before.scale) <= 0) return plain;
  const line = scale + ((asked - got) * (scale - before.scale)) / (got - before.got);
  return Math.min(scale * SCALE_MAX, Math.max(scale * SCALE_MIN, line));
}

export async function proposeAdventure(input: PlanInput, route: RouteFn, shape: AdventureShape = {}): Promise<PlanOutcome> {
  const d = input.target.distanceKm * 1000;
  const keepTip = shape.via ? (tip: RoutePoint) => metersBetween(tip, shape.via as RoutePoint) <= VIA_TOUCH_M : undefined;
  // The setting for how much may repeat outside the approach.
  const maxRepeat = loopRepeatOf(input.target);
  const isVia = (v: RoutePoint) => !!shape.via && v.lat === shape.via.lat && v.lon === shape.via.lon;
  const touches = (p: RouteProposal) => !shape.via || p.points.some((pt) => metersBetween(pt, shape.via as RoutePoint) <= VIA_TOUCH_M);
  // The plain loop follows the circle in three directions; a loop in an arc, of a kind or via a
  // point keeps its own points and only adjusts length.
  const ringed = !shape.arc && !shape.kind && !shape.via;
  const directions = ringed ? shape.headings ?? loopDirections(input) : [0];
  const timed = ringed && isTimedRun(input.target);
  const fits = (p: RouteProposal) => (timed ? closeOnTime(p, input.target) && withinLoopBand(p, input.target) : withinLoopBand(p, input.target));
  const hasHills = !!input.terrain?.features.some(usableHill);
  // The map is there and has no hill: another direction brings no climb either.
  const noHills = timed && !!input.terrain && !hasHills;
  const maxCalls = !timed ? MAX_ROUTE_CALLS : input.target.hillRepeats && !shape.headings && hasHills ? MAX_RESERVE_LOOP_CALLS : MAX_TIMED_LOOP_CALLS;
  let dir = 0;
  let scale = 1;
  // The answer before in the same direction.
  let before: { scale: number; got: number } | undefined;
  const viasFor = (): Via[] => {
    const aim = d * scale;
    const list = ringed ? pulledRing(loopRing(input.start, aim, directions[dir]), input, aim / (2 * Math.PI * DETOUR)) : shape.via ? viaLoopVias(input.start, shape.via, aim) : adventureVias(input, 0.25 * scale, shape.arc, shape.kind);
    return list.filter((v) => !insideAny(v, input.avoid) && !unmapped.some((x) => x.lat === v.lat && x.lon === v.lon));
  };
  // A map point without a path does not return in a later try.
  const unmapped: RoutePoint[] = [];
  let best: LoopTry | undefined;
  let lastFailure: RouteFailure | undefined;
  for (let call = 0; call < maxCalls; call++) {
    if (dir >= directions.length) break;
    const vias = viasFor();
    if (vias.length === 0) break;
    const answer = await route([input.start, ...vias, input.start], routeOptions(input));
    if (failed(answer)) {
      lastFailure = answer.reason;
      if (stops(answer.reason)) break;
      // No path at the start point itself: another direction changes nothing.
      if (answer.reason === 'unmapped' && (answer.waypoint === 0 || answer.waypoint === vias.length + 1)) return { ok: false, reason: 'unmapped', at: 'start' };
      // The user's own point: without a path there is no loop through it.
      const at = answer.reason === 'unmapped' && answer.waypoint !== undefined ? vias[answer.waypoint - 1] : undefined;
      if (at && isVia(at)) return { ok: false, reason: 'unmapped' };
      // A point without a path: the circle turns; a loop with own points drops that one (or
      // stops when the source does not say which). A point is never dropped because of a branch.
      if (ringed) dir++;
      else if (at) unmapped.push(at);
      else break;
      continue;
    }
    // Always prune: a branch in and out leaves the line, except to a point you chose. Shown
    // line, distance and ascent come from the pruned line.
    const line = prunedLine(answer.line, shape.via);
    const anchored = input.anchor ? anchorLine(line.points, input.start, true) : { points: line.points, gapM: 0 };
    const made = proposal('adventure', line, anchored.points, { hills: vias.filter((v) => v.hill).length });
    // Through an avoided stretch: the planner found no way around, and asking again gives the
    // same.
    if (crossesAny(made.points, input.avoid)) break;
    if (anchored.gapM >= START_GAP_NOTE_M) made.startGapM = anchored.gapM;
    const clean = isCleanLoop(made.points, { maxRepeat, allowTip: keepTip });
    const attempt: LoopTry = { p: made, clean, repeat: loopRepeatedShare(made.points), order: call };
    const usableTry = !tooTiny(made) && touches(made);
    if (usableTry && betterLoop(attempt, best, input.target, leanOf(input))) best = attempt;
    // When the training asks ascent, a loop with too little climb is not done: try another
    // direction.
    const climbs = noHills || !asksAscent(input.target) || made.ascentM >= input.target.ascentM * SHORT_ASCENT;
    const inBand = fits(made);
    if (usableTry && best === attempt && isRealLoop(attempt)) input.onLoop?.('adventure', made, clean && inBand && climbs);
    if (clean && inBand && (climbs || !ringed)) break;
    // Own points, unclean but on length: nothing to scale or turn, and the same points give the
    // same.
    if (!ringed && !clean && inBand) break;
    // Clean but wrong length (or own points): scale the radius by asked over got.
    if ((clean || !ringed) && !inBand) {
      const got = loopSize(made, input.target);
      const now = scale;
      scale = nextScale(askedSize(input.target), now, got, timed ? before : undefined);
      before = { scale: now, got };
    }
    // Unclean or too little climb: another direction, keeping the scale. A run on time gets its length right first.
    if (ringed && (!clean || (!climbs && (!timed || inBand)))) {
      dir++;
      before = undefined;
    }
  }
  if (best) return { ok: true, proposal: best.p };
  return { ok: false, reason: lastFailure ?? 'nothing' };
}
