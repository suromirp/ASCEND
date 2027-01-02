// Which of the two loops comes first. Your setting and the kind of training name one, and for a run on time the loops
// themselves decide when that one does not fit: an easy or long run puts time first and climb second, a hill training
// climb first, within its time. A walk and a run with a fixed distance keep the named one.
// Decision: ascend-admin/docs/decisions/2026-12-24-time-first-in-the-choice-of-a-loop.md.

import type { RouteProposal, RouteStyle, RouteTarget } from '../../../models/route';
import { loopRepeatedShare } from '../routeGeometry';
import { LOOP_HALF, TIME_CLOSE, isTimedRun, lengthOff, withinLoopBand } from './loopBand';
import { ADVISED_ASCENT_LEAN, MIN_ASCENT_TARGET_M, type AscentLean, type RoutePlans } from './planInput';
import { ascentMiss } from './loopScore';
import { askedSize, loopSize } from './runTime';

// Below this difference in time the named loop stays, or two loops a few seconds apart would trade places.
const CLEARLY_CLOSER = 0.02;
// The same for climb, as a share of what the training asks.
const CLEARLY_MORE_CLIMB = 0.15;

const other = (style: RouteStyle): RouteStyle => (style === 'simple' ? 'adventure' : 'simple');

export function firstLoop(plans: Pick<RoutePlans, 'simple' | 'adventure'>, named: RouteStyle, target: RouteTarget, lean: AscentLean = ADVISED_ASCENT_LEAN): RouteStyle {
  const mine = plans[named];
  const rival = plans[other(named)];
  if (!isTimedRun(target) || !mine.ok || !rival.ok) return named;
  return beats(rival.proposal, mine.proposal, target, lean) ? other(named) : named;
}

export function beats(rival: RouteProposal, mine: RouteProposal, target: RouteTarget, lean: AscentLean): boolean {
  const climbOff = (p: RouteProposal) => (target.ascentM >= MIN_ASCENT_TARGET_M ? ascentMiss((p.ascentM - target.ascentM) / target.ascentM, lean) : 0);
  const moreClimb = climbOff(mine) - climbOff(rival) > CLEARLY_MORE_CLIMB;
  if (target.hillRepeats) {
    // Too short is no fault here: the rest is easy running before and after the repeats.
    const inTime = (p: RouteProposal) => loopSize(p, target) <= askedSize(target) || withinLoopBand(p, target);
    return inTime(rival) !== inTime(mine) ? inTime(rival) : moreClimb;
  }
  const mineOff = lengthOff(mine, target);
  const rivalOff = lengthOff(rival, target);
  // A route over the hill goes up a whole number of times, so it may be a little further off the time.
  if (mine.hill && withinLoopBand(mine, target)) return rivalOff <= TIME_CLOSE && moreClimb;
  // Two loops that both take the time: only clearly more climb decides, and a loop that repeats itself is no loop.
  if (mineOff <= TIME_CLOSE && !mostlyDouble(mine)) return rivalOff <= TIME_CLOSE && moreClimb;
  return mineOff <= TIME_CLOSE ? rivalOff <= TIME_CLOSE : mineOff - rivalOff > CLEARLY_CLOSER;
}

const mostlyDouble = (p: RouteProposal): boolean => p.style === 'adventure' && loopRepeatedShare(p.points) > LOOP_HALF;
