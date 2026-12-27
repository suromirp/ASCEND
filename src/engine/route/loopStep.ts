// Langer and Korter. Every tap ends in a loop that is clearly longer or shorter than the one on the screen, or in a line
// with the old loop still there: the same holds for the loop shown early and for the finished search. A run on time counts
// its steps from the loop you see; a walk and a fixed distance keep the steps of routeAdjust.ts.

import type { RouteProposal, RouteStyle, RouteTarget } from '../../models/route';
import { adjustFailLine, adjustStepKm, searchTarget, stepDistance, withinLengths } from './routeAdjust';
import { firstLoop } from './planner/firstLoop';
import { TIME_CLOSE, isTimedRun, quietSizeM } from './planner/loopBand';
import type { AscentLean, LoopPriority, PlanOutcome, RoutePlans } from './planner/planInput';
import { plansWithPriority } from './planner/proposeRoutes';
import { askedSize, loopSize } from './planner/runTime';

type StepDirection = 'longer' | 'shorter';
type Step = ReturnType<typeof stepDistance>;
// Lengths are searched to 100 m.
const TENTH = 0.1;
const round = (km: number) => Math.round(km * 10) / 10;

// A step is this much wider than the quiet band, so a loop that hits the time asked lies clearly outside it.
const STEP_MARGIN = 1.25;
const gainOf = (dir: StepDirection, fromM: number, toM: number): number => (dir === 'longer' ? toM - fromM : fromM - toM);

// A walk and a fixed distance: under this share two loops are the same length.
const REALLY = 0.01;

/**
 * Longer or shorter than the loop it came from. For a run on time clearly so: the step the search aimed for, as near as
 * the planner hits a length, and never a difference within the quiet band. Whole hill repeats miss the aim by half a
 * repeat, so there the quiet band alone decides. A walk and a fixed distance only have to move.
 */
export function isClearStep(dir: StepDirection, fromM: number, toM: number, target: RouteTarget): boolean {
  const gain = gainOf(dir, fromM, toM);
  if (!isTimedRun(target) || !target.run) return gain > fromM * REALLY;
  const asked = askedSize(target);
  const aimed = gainOf(dir, fromM, asked) - asked * TIME_CLOSE;
  return gain > quietSizeM(fromM, target.run.paceSecKm) && (target.hillRepeats === true || gain >= aimed);
}

// Back on the time of the training from clearly above or below it is always a step worth taking.
function landsOnTraining(dir: StepDirection, fromM: number, toM: number, trainingM: number): boolean {
  return gainOf(dir, fromM, trainingM) > trainingM * TIME_CLOSE && Math.abs(toM - trainingM) <= trainingM * TIME_CLOSE;
}

/** The length to search for, seen from the loop on the screen. `ok` with the length already asked means: nothing new to ask. */
export function stepFromShown(training: RouteTarget, deltaKm: number, dir: StepDirection, shown: RouteProposal): Step {
  const trainingKm = training.run?.flatKm;
  if (!isTimedRun(training) || !training.run || trainingKm === undefined) return stepDistance(training.distanceKm, deltaKm, dir, training.plannedWalk === true);
  const shownKm = loopSize(shown, training) / 1000;
  const quietKm = quietSizeM(shownKm * 1000, training.run.paceSecKm) / 1000;
  if (training.hillRepeats && shown.repeats && shown.climbLengthM) {
    // One time up and down more or less; half a repeat does not exist.
    const oneKm = loopSize({ distanceM: 2 * shown.climbLengthM, ascentM: shown.climbM ?? 0 }, training) / 1000;
    const sign = dir === 'longer' ? 1 : -1;
    // As many as it takes to make a difference you notice.
    const next = round(shownKm + sign * (Math.floor(quietKm / oneKm) + 1) * oneKm - trainingKm);
    // Zero is the search of the training itself, which fills the climb and not the time.
    return withinLengths(training.distanceKm, next === 0 ? sign * TENTH : next, dir);
  }
  const askedKm = trainingKm + deltaKm;
  // A loop that already takes the time asked: steps count from that time, so they stay even.
  const fromKm = Math.abs(shownKm - askedKm) <= askedKm * TIME_CLOSE ? askedKm : shownKm;
  const step = stepDistance(training.distanceKm, round(fromKm - trainingKm), dir, false, stepKm(training, shown));
  if (!step.ok || training.hillRepeats) return step;
  // The time of the training lies on the way: stop there first.
  const nextKm = trainingKm + step.deltaKm;
  const passes = dir === 'longer' ? fromKm < trainingKm && trainingKm < nextKm : fromKm > trainingKm && trainingKm > nextKm;
  return passes && Math.abs(fromKm - trainingKm) > quietKm ? { ok: true, deltaKm: 0 } : step;
}

// The step of a run on time: at least the usual one, and wide enough to be noticed on this loop.
function stepKm(training: RouteTarget, shown: RouteProposal): number {
  const quietM = training.run ? quietSizeM(loopSize(shown, training), training.run.paceSecKm) : 0;
  return Math.max(adjustStepKm(training.distanceKm), Math.ceil((quietM * STEP_MARGIN) / 100) / 10);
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
  if (lead) {
    const [fromM, toM] = [loopSize(shown, training), loopSize(lead, training)];
    if (isClearStep(dir, fromM, toM, searchTarget(training, deltaKm)) || (isTimedRun(training) && landsOnTraining(dir, fromM, toM, askedSize(training)))) return { kind: 'lead' };
  }
  // That time was asked already and this is what lies here: go on from the time, or the button would do nothing.
  const further = stepDistance(training.distanceKm, deltaKm, dir, false, isTimedRun(training) ? stepKm(training, shown) : undefined);
  return further.ok ? { kind: 'search', deltaKm: further.deltaKm } : { kind: 'line', line: further.line };
}

/** What was on the screen at the tap, and how the loops of the new search are ranked. */
export interface AdjustedFrom {
  sizeM: number;
  // The size the training itself asks, before any step.
  trainingM?: number;
  target: RouteTarget;
  named: RouteStyle;
  lean: AscentLean;
  priority: LoopPriority;
}
// So far from the time asked a result still counts: more, and a tap on Korter would show half the time.
const STEP_REACH = 0.15;
// Whole repeats, on perhaps another hill.
const HILL_REACH = 0.25;

/** Whether this loop may follow the one you tapped on: clearly longer or shorter, and near what was asked. */
export function stepFits(dir: StepDirection, from: AdjustedFrom, proposal: RouteProposal): boolean {
  const asked = askedSize(from.target);
  const size = loopSize(proposal, from.target);
  if (isTimedRun(from.target) && from.trainingM !== undefined && landsOnTraining(dir, from.sizeM, size, from.trainingM)) return true;
  const reach = from.target.hillRepeats ? HILL_REACH : STEP_REACH;
  return isClearStep(dir, from.sizeM, size, from.target) && Math.abs(size - asked) <= asked * reach;
}

const UNSTEPPED: PlanOutcome = { ok: false, reason: 'nothing', unstepped: true };

// Every loop of the search that does not make the step goes out, so no row, tap or offer brings it back.
function onlySteps(plans: RoutePlans, fits: (p: RouteProposal) => boolean): RoutePlans {
  const keep = (o: PlanOutcome): PlanOutcome => (o.ok && !fits(o.proposal) ? UNSTEPPED : o);
  const { better, choices, ...rest } = plans;
  const next: RoutePlans = { ...rest, simple: keep(plans.simple), adventure: keep(plans.adventure) };
  if (choices) next.choices = { simple: { ascent: keep(choices.simple.ascent), distance: keep(choices.simple.distance) }, adventure: keep(choices.adventure) };
  if (better) {
    const offered = better.proposal ?? (next[better.style].ok ? (next[better.style] as Extract<PlanOutcome, { ok: true }>).proposal : undefined);
    if (offered && fits(offered)) next.better = better;
  }
  return next;
}

/** Judged on the loop you will see. When only the other one made the step, that one comes first. */
export function settleStep(dir: StepDirection, from: AdjustedFrom, searched: RoutePlans): { keep: true; plans: RoutePlans; lead?: RouteStyle } | { keep: false; line: string } {
  const plans = plansWithPriority(searched, from.priority, from.target);
  const fits = (p: RouteProposal) => stepFits(dir, from, p);
  const good = (style: RouteStyle) => { const o = plans[style]; return o.ok && fits(o.proposal); };
  const first = firstLoop(searched, from.named, from.target, from.lean);
  const other = first === 'simple' ? 'adventure' : 'simple';
  // Only a run on time takes the other loops of the search out: a walk and a fixed distance keep what was found.
  const kept = () => (isTimedRun(from.target) ? onlySteps(searched, fits) : searched);
  if (good(first)) return { keep: true, plans: kept() };
  return good(other) ? { keep: true, plans: kept(), lead: other } : { keep: false, line: adjustFailLine(dir, 'failed') };
}
