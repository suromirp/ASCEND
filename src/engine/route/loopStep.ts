// Langer and Korter for a run on time. They count from the loop on the screen, and every tap ends in a loop that is really
// longer or shorter, or in a line. A walk and a fixed distance keep the steps of routeAdjust.ts.

import type { RouteProposal, RouteStyle, RouteTarget } from '../../models/route';
import { adjustFailLine, stepDistance, withinLengths } from './routeAdjust';
import { firstLoop } from './planner/firstLoop';
import { TIME_CLOSE, isTimedRun } from './planner/loopBand';
import type { AscentLean, LoopPriority, RoutePlans } from './planner/planInput';
import { plansWithPriority } from './planner/proposeRoutes';
import { askedSize, loopSize } from './planner/runTime';

type StepDirection = 'longer' | 'shorter';
type Step = ReturnType<typeof stepDistance>;
// Lengths are searched to 100 m.
const TENTH = 0.1;
const round = (km: number) => Math.round(km * 10) / 10;

// Under this share two loops take the same time: turning a loop counts its climb again and shifts it by a few metres.
const REALLY = 0.01;
const isLoopMoved = (dir: StepDirection, beforeM: number, afterM: number): boolean => (dir === 'longer' ? afterM - beforeM : beforeM - afterM) > beforeM * REALLY;

/** The length to search for, seen from the loop on the screen. `ok` with the length already asked means: nothing new to ask. */
export function stepFromShown(training: RouteTarget, deltaKm: number, dir: StepDirection, shown: RouteProposal): Step {
  const trainingKm = training.run?.flatKm;
  if (!isTimedRun(training) || trainingKm === undefined) return stepDistance(training.distanceKm, deltaKm, dir, training.plannedWalk === true);
  const shownKm = loopSize(shown, training) / 1000;
  if (training.hillRepeats && shown.repeats && shown.climbLengthM) {
    // One time up and down more or less; half a repeat does not exist.
    const oneKm = loopSize({ distanceM: 2 * shown.climbLengthM, ascentM: shown.climbM ?? 0 }, training) / 1000;
    const sign = dir === 'longer' ? 1 : -1;
    const next = round(shownKm + sign * oneKm - trainingKm);
    // Zero is the search of the training itself, which fills the climb and not the time.
    return withinLengths(training.distanceKm, next === 0 ? sign * TENTH : next, dir);
  }
  const askedKm = trainingKm + deltaKm;
  // A loop that already takes the time asked: steps count from that time, so they stay even.
  const fromKm = Math.abs(shownKm - askedKm) <= askedKm * TIME_CLOSE ? askedKm : shownKm;
  const step = stepDistance(training.distanceKm, round(fromKm - trainingKm), dir);
  if (!step.ok || training.hillRepeats) return step;
  // The time of the training lies on the way: stop there first.
  const nextKm = trainingKm + step.deltaKm;
  const passes = dir === 'longer' ? fromKm < trainingKm && trainingKm < nextKm : fromKm > trainingKm && trainingKm > nextKm;
  return passes && Math.abs(fromKm - trainingKm) > trainingKm * TIME_CLOSE ? { ok: true, deltaKm: 0 } : step;
}

/**
 * What a tap does: search, show the first loop of this search again, or say why not. `lead` is that first loop, and only
 * when something else is on the screen: the other kind or an "Andere lus".
 */
export function loopStep(i: { training: RouteTarget; deltaKm: number; dir: StepDirection; shown: RouteProposal; lead: RouteProposal | undefined }): { kind: 'search'; deltaKm: number } | { kind: 'lead' } | { kind: 'line'; line: string } {
  const { training, deltaKm, dir, shown, lead } = i;
  const step = stepFromShown(training, deltaKm, dir, shown);
  if (!step.ok) return { kind: 'line', line: step.line };
  if (step.deltaKm !== deltaKm) return { kind: 'search', deltaKm: step.deltaKm };
  if (lead && isLoopMoved(dir, loopSize(shown, training), loopSize(lead, training))) return { kind: 'lead' };
  // That time was asked already and this is what lies here: go on from the time, or the button would do nothing.
  const further = stepDistance(training.distanceKm, deltaKm, dir);
  return further.ok ? { kind: 'search', deltaKm: further.deltaKm } : { kind: 'line', line: further.line };
}

/** What was on the screen at the tap, and how the loops of the new search are ranked. */
export interface AdjustedFrom {
  sizeM: number;
  target: RouteTarget;
  named: RouteStyle;
  lean: AscentLean;
  priority: LoopPriority;
}
// So far from the time asked a result still counts: more, and a tap on Korter would show half the time.
const STEP_REACH = 0.15;
// Whole repeats, on perhaps another hill.
const HILL_REACH = 0.25;

/** Judged on the loop you will see. When only the other one moved, that one comes first. */
export function settleStep(dir: StepDirection, from: AdjustedFrom, searched: RoutePlans): { keep: true; lead?: RouteStyle } | { keep: false; line: string } {
  const plans = plansWithPriority(searched, from.priority, from.target);
  const asked = askedSize(from.target);
  const reach = from.target.hillRepeats ? HILL_REACH : STEP_REACH;
  const fits = (style: RouteStyle) => {
    const o = plans[style];
    if (!o.ok) return false;
    const size = loopSize(o.proposal, from.target);
    return isLoopMoved(dir, from.sizeM, size) && Math.abs(size - asked) <= asked * reach;
  };
  const first = firstLoop(searched, from.named, from.target, from.lean);
  if (fits(first)) return { keep: true };
  const other = first === 'simple' ? 'adventure' : 'simple';
  return fits(other) ? { keep: true, lead: other } : { keep: false, line: adjustFailLine(dir, 'failed') };
}
