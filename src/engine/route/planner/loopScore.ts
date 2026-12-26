import { routeWayText } from '../../../text/routeWay';
import type { RouteProposal, RouteTarget } from '../../../models/route';
import { askedSize, loopSize } from './runTime';
import { SHORT_LIMIT, type AscentLean, MIN_ASCENT_TARGET_M, ASCENT_LEAN_MAX, CLOSE_ENOUGH } from './planInput';

// After a loop that does not fit, the next try aims here (share of the distance): just above.
const AIM_LONG = 1.03;
// For a run with a limit (RouteTarget.overLimit) the search aims at the middle of the allowed
// band, at most at the distance: just above would put half of it outside. Walking and no limit:
// AIM_LONG.
export const aimOf = (target: Pick<RouteTarget, 'minutes' | 'overLimit'>): number =>
  target.minutes === undefined && target.overLimit !== undefined ? Math.min(1, 1 + (target.overLimit - SHORT_LIMIT) / 2) : AIM_LONG;
// A loop over a running training's limit; never for walking or without a limit.
const tooLong = (p: Pick<RouteProposal, 'distanceM' | 'ascentM'>, target: RouteTarget): boolean =>
  target.minutes === undefined && target.overLimit !== undefined && loopSize(p, target) > askedSize(target) * (1 + target.overLimit);

// Distance of a loop from the training: length (in time for a run on time) and, when asked, ascent. Without `lean`
// deviations up and down weigh the same.
export function missScore(p: Pick<RouteProposal, 'distanceM' | 'ascentM'>, target: RouteTarget, lean: AscentLean = 'exact'): number {
  const d = askedSize(target);
  const dist = d > 0 ? Math.abs(loopSize(p, target) - d) / d : 0;
  const asc = target.ascentM >= MIN_ASCENT_TARGET_M ? ascentMiss((p.ascentM - target.ascentM) / target.ascentM, lean) : 0;
  // With flat chosen: every 20 m of climb per kilometre weighs like a loop half too long.
  const flat = target.flat && target.distanceKm > 0 ? p.ascentM / target.distanceKm / FLAT_ASCENT_PER_KM : 0;
  return dist + asc + flat;
}

// Ascent miss as a share of the target (positive is above). Inside the band on the chosen side
// counts as a hit; outside it the whole miss counts, so 11 percent over does not beat 10 percent
// under.
export function ascentMiss(off: number, lean: AscentLean): number {
  if (lean === 'more' && off >= 0 && off <= ASCENT_LEAN_MAX) return 0;
  if (lean === 'less' && off <= 0 && off >= -ASCENT_LEAN_MAX) return 0;
  return Math.abs(off);
}

// With flat: this many metres of climb per kilometre count as a distance miss of one whole
// distance.
const FLAT_ASCENT_PER_KM = 40;

// The word differs for a walk you plan yourself (engine/route/walkPlan.ts).
export const aimWord = (target: Pick<RouteTarget, 'plannedWalk'> | undefined): string => (target?.plannedWalk ? routeWayText.proposal.aimWalk : routeWayText.proposal.aimTraining);

export const tooShort = (p: Pick<RouteProposal, 'distanceM' | 'ascentM'>, target: RouteTarget): boolean => loopSize(p, target) < askedSize(target) * (1 - SHORT_LIMIT);
// The distance fits: at most SHORT_LIMIT short and CLOSE_ENOUGH long. A run uses the setting for
// how much longer (RouteTarget.overLimit), a walk always CLOSE_ENOUGH.
export const overLimitOf = (target: Pick<RouteTarget, 'minutes' | 'overLimit'>): number => (target.minutes !== undefined ? CLOSE_ENOUGH : target.overLimit ?? CLOSE_ENOUGH);
export const fitsDistance = (p: Pick<RouteProposal, 'distanceM' | 'ascentM'>, target: RouteTarget): boolean => !tooShort(p, target) && loopSize(p, target) <= askedSize(target) * (1 + overLimitOf(target));

// Expected dead ends: one for out and back, none for a round loop.
const allowedDeadEnds = (style: RouteProposal['style']): number => (style === 'simple' ? 1 : 0);
export const extraDeadEnds = (p: Pick<RouteProposal, 'style' | 'deadEnds'>): number => Math.max(0, (p.deadEnds ?? 0) - allowedDeadEnds(p.style));


// A fitting distance beats one that does not, then fewer extra dead ends (a Y shape loses), then
// the score (lower is better).
export function better(a: RouteProposal, b: RouteProposal | undefined, target: RouteTarget, score: (p: RouteProposal) => number): boolean {
  if (!b) return true;
  const ea = extraDeadEnds(a);
  const eb = extraDeadEnds(b);
  const fa = fitsDistance(a, target);
  if (fa !== fitsDistance(b, target)) return fa;
  // For running duration comes first: when neither fits, the loop that is not too long wins,
  // even if too short.
  if (!fa && tooLong(a, target) !== tooLong(b, target)) return !tooLong(a, target);
  if (ea !== eb) return ea < eb;
  return score(a) < score(b);
}
