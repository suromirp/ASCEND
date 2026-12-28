// A line over one hill: how often to repeat it, out and back.

import type { RouteProposal, RouteTarget, RoutedLine } from '../../../models/route';
import { lineThresholdM } from '../elevation';
import { ascentOf, lineLength, metersBetween, withoutDeadEnds } from '../routeGeometry';
import { formatNumberNL } from '../../../utils/number';
import { driveMinutes, roadKm, WALKABLE_ROAD_KM } from '../trainingSpots';
import { type LoopOptions, ADVISED_ASCENT_LEAN, MAX_REPEATS, type AscentLean, ASCENT_LEAN_MAX, type LoopPriority } from './planInput';
import { askedSize, loopSize } from './runTime';
import { TIME_CLOSE, isTimedRun } from './loopBand';
import { climbOnLine, cutAt } from './lineClimbs';
import { reversed, proposal } from './searchSteps';

// When the foot of the hill is further than this from you, out and back starts at the foot.
const FOOT_START_M = 1000;

// From a line to a hill, a loop with repeats: to the foot, up and down as often as the ascent
// asks and the distance allows, and back. With `loop` and a reachable foot further than
// FOOT_START_M the loop starts at the foot.
export function composeSimple(line: RoutedLine, target: RouteTarget, loop?: LoopOptions): RouteProposal | undefined {
  const climb = climbOnLine(line.points, line.points.length - 1) ?? climbOnLine(line.points);
  if (!climb) return undefined;
  // A branch in the approach is only a detour: without removing it the loop draws a Y.
  const fullApproach = withoutDeadEnds(line.points.slice(0, climb.foot + 1));
  const footM = metersBetween(line.points[0], line.points[climb.foot]);
  const fromFoot = !!loop && lineLength(fullApproach) > FOOT_START_M && footReachable(footM, loop.driveLimitMin);
  const approach = fromFoot ? [line.points[climb.foot]] : fullApproach;
  const up = line.points.slice(climb.foot, climb.top + 1);
  const down = reversed(up);
  // The whole line's threshold also for the parts, or the parts would not add up to the whole.
  const threshold = lineThresholdM(line.points.map((p) => p.ele), line.height?.kind);
  const base = ascentOf(approach, threshold) + ascentOf(reversed(approach), threshold);
  const perRepeat = Math.max(climb.heightM, ascentOf(up, threshold) + ascentOf(down, threshold));
  // After Langer or Korter you asked a time, so the repeats fill that time and the climb follows.
  const byTime = !!loop && isTimedRun(target) && target.run?.moved === true;
  const repeats = byTime
    ? Math.max(1, Math.min(MAX_REPEATS, Math.round(repeatsThatFit(1, target, base, perRepeat, lineLength(approach), climb.lengthM))))
    : loop
    ? chosenRepeats(loop.priority, target, base, perRepeat, lineLength(approach), climb.lengthM, loop.maxLengthFactor, loop.ascentLean)
    : oldRepeats(target, base, perRepeat, lineLength(approach), climb.lengthM);
  const points = [...approach];
  for (let i = 0; i < repeats; i++) points.push(...up.slice(1), ...down.slice(1));
  points.push(...reversed(approach).slice(1));
  // Each repeat counts the whole hill: the dead band would otherwise shave some metres off the
  // top each time.
  const climbFromM = lineLength(approach);
  // When the distance limit cuts the repeats short, the loop says it holds less ascent.
  const factor = loop?.maxLengthFactor ?? MAX_LOOP_DISTANCE_FACTOR;
  // A loop that misses the height was cut by the distance limit or MAX_REPEATS: the sentence
  // names which. Choosing 'less' yourself is not being cut.
  const short = !!loop && !byTime && loop.priority === 'ascent' && repeats < repeatsForAscent(loop.ascentLean ?? ADVISED_ASCENT_LEAN, target, base, perRepeat) && target.ascentM > base + repeats * perRepeat;
  const byLength = short && repeats === ascentRepeatsCap(target, base, perRepeat, lineLength(approach), climb.lengthM, factor);
  const cap = byLength ? { ascentCapped: true, ascentCapFactor: factor } : short ? { ascentCapped: true, ascentCapRepeats: MAX_REPEATS } : {};
  return proposal('simple', line, points, { ...cap, ascentM: base + repeats * perRepeat, repeats, climbM: climb.heightM, climbLengthM: climb.lengthM, climbFromM, climbToM: climbFromM + climb.lengthM, repeatedShare: 1, ...(fromFoot ? { footStartM: footM } : {}) });
}

// How many repeats fit in `factor` times the training after the way there and back, not rounded. For a run on time a
// repeat also costs the time of its climb.
function repeatsThatFit(factor: number, target: RouteTarget, base: number, perRepeat: number, approachM: number, climbLengthM: number): number {
  const room = factor * askedSize(target) - loopSize({ distanceM: 2 * approachM, ascentM: base }, target);
  return room / loopSize({ distanceM: 2 * climbLengthM, ascentM: perRepeat }, target);
}

// Without `loop`: the smaller of what the ascent asks and what fits in one and a half times the
// distance.
function oldRepeats(target: RouteTarget, base: number, perRepeat: number, approachM: number, climbLengthM: number): number {
  const byAscent = Math.round((target.ascentM - base) / perRepeat);
  const byDistance = Math.floor(repeatsThatFit(1.5, target, base, perRepeat, approachM, climbLengthM));
  return Math.max(1, Math.min(byAscent, byDistance, MAX_REPEATS));
}

// To reach the height round up; to keep the distance take the closest, never more than the
// ascent asks. Reaching height may not exceed this factor of the distance (setting; this is the
// advice).
export const MAX_LOOP_DISTANCE_FACTOR = 1.3;
function ascentRepeatsCap(target: RouteTarget, base: number, perRepeat: number, approachM: number, climbLengthM: number, factor = MAX_LOOP_DISTANCE_FACTOR): number {
  // On time one more repeat may end just past the training: as close as any other loop that fits.
  const room = isTimedRun(target) ? Math.max(factor, 1 + TIME_CLOSE) : factor;
  return Math.max(1, Math.floor(repeatsThatFit(room, target, base, perRepeat, approachM, climbLengthM)));
}
export const ascentCappedLine = (target: RouteTarget, factor = MAX_LOOP_DISTANCE_FACTOR): string =>
  factor <= 1
    ? `Minder hoogtemeters dan de ${formatNumberNL(Math.round(target.ascentM), 0)} die je vroeg: met meer herhalingen werd de route langer dan je training.`
    : `Minder hoogtemeters dan de ${formatNumberNL(Math.round(target.ascentM), 0)} die je vroeg: met meer herhalingen werd de route meer dan ${formatNumberNL(factor, 1)} keer zo lang als je training.`;
export const ascentRepeatsLine = (target: RouteTarget): string =>
  `Minder hoogtemeters dan de ${formatNumberNL(Math.round(target.ascentM), 0)} die je vroeg: vaker dan ${MAX_REPEATS} keer dezelfde helling op plant de app niet.`;
// Number of repeats for the ascent, leaning as chosen: 'more' rounds up within ASCENT_LEAN_MAX
// over, 'less' rounds down within it, 'exact' and the fallbacks take the nearest. At least one.
export function repeatsForAscent(lean: AscentLean, target: RouteTarget, base: number, perRepeat: number): number {
  const need = Math.max(0, target.ascentM - base) / perRepeat;
  const nearest = Math.max(1, Math.round(need));
  if (lean === 'exact') return nearest;
  if (lean === 'less') {
    const down = Math.max(1, Math.floor(need));
    return base + down * perRepeat >= target.ascentM * (1 - ASCENT_LEAN_MAX) ? down : nearest;
  }
  const up = Math.max(1, Math.ceil(need));
  return base + up * perRepeat <= target.ascentM * (1 + ASCENT_LEAN_MAX) ? up : nearest;
}
export function chosenRepeats(priority: LoopPriority, target: RouteTarget, base: number, perRepeat: number, approachM: number, climbLengthM: number, factor = MAX_LOOP_DISTANCE_FACTOR, lean: AscentLean = ADVISED_ASCENT_LEAN): number {
  const byAscent = repeatsForAscent(lean, target, base, perRepeat);
  if (priority === 'ascent') return Math.max(1, Math.min(byAscent, MAX_REPEATS, ascentRepeatsCap(target, base, perRepeat, approachM, climbLengthM, factor)));
  const byDistance = Math.round(repeatsThatFit(1, target, base, perRepeat, approachM, climbLengthM));
  return Math.max(1, Math.min(byAscent, byDistance, MAX_REPEATS));
}

// Walking reaches up to WALKABLE_ROAD_KM by road; driving within the limit (same estimate as
// trainingSpots.ts#driveMinutes). 0 is no driving, undefined no limit.
export function footReachable(footM: number, driveLimitMin: number | undefined): boolean {
  if (roadKm(footM / 1000) <= WALKABLE_ROAD_KM) return true;
  if (driveLimitMin === undefined) return true;
  return driveLimitMin > 0 && driveMinutes(footM / 1000) <= driveLimitMin;
}

const TURN_TRIES = 12;
const TURN_CLOSE = 0.01;

// Without repeats: out to half of what the training asks and back over the same path.
export function composeOutAndBack(line: RoutedLine, target: RouteTarget): RouteProposal | undefined {
  if (line.points.length < 2) return undefined;
  const at = (halfM: number): RouteProposal => {
    const out = cutAt(line.points, halfM);
    return proposal('simple', line, [...out, ...reversed(out).slice(1)], { repeatedShare: 1 });
  };
  const asked = askedSize(target);
  const whole = at(asked / 2);
  if (loopSize(whole, target) <= asked * (1 + TURN_CLOSE)) return whole;
  // The climb is known only after the cut, so a run on time turns back earlier on a hilly road. Further is always more.
  let near = 0;
  let far = asked / 2;
  for (let i = 0; i < TURN_TRIES; i++) {
    const half = (near + far) / 2;
    if (loopSize(at(half), target) > asked) far = half;
    else near = half;
  }
  return at(near);
}
