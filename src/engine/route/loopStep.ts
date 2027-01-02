// Langer and Korter for a run on time. They count from the loop on the screen, and every tap ends in a loop that is
// clearly longer or shorter, or in a line with the old loop still there: the same holds for the loop shown early and for
// the finished search. A walk and a fixed distance keep the steps of routeAdjust.ts and are not judged here.

import type { RouteProposal, RouteStyle, RouteTarget } from '../../models/route';
import { routeWayText } from '../../text/routeWay';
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

/**
 * Clearly longer or shorter than the loop it came from: the step the search aimed for, as near as the planner hits a
 * length, and never a difference within the quiet band. Whole hill repeats miss the aim by half a repeat, so there the
 * quiet band alone decides.
 */
export function isClearStep(dir: StepDirection, fromM: number, toM: number, target: RouteTarget, whole = target.hillRepeats === true): boolean {
  const gain = gainOf(dir, fromM, toM);
  if (!target.run) return false;
  const asked = askedSize(target);
  const aimed = gainOf(dir, fromM, asked) - asked * TIME_CLOSE;
  return gain > quietSizeM(fromM, target.run.paceSecKm) && (whole || gain >= aimed);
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
    const step = withinLengths(training.distanceKm, next === 0 ? sign * TENTH : next, dir);
    return step.ok || dir === 'longer' ? step : { ok: false, line: routeWayText.adjust.fewestTimes };
  }
  const askedKm = trainingKm + deltaKm;
  // Over a hill only whole times up exist: wide enough that one more or less is always found, and noticed.
  const lapKm = (shown.hill?.lapM ?? 0) / 1000;
  // A loop that already takes the time asked: steps count from that time, so they stay even.
  const fromKm = Math.abs(shownKm - askedKm) <= askedKm * TIME_CLOSE ? askedKm : shownKm;
  const usual = stepDistance(training.distanceKm, round(fromKm - trainingKm), dir, false, lapKm > 0 ? Math.max(stepKm(training, shown), Math.ceil((quietKm + (dir === 'longer' ? lapKm : askedKm * TIME_CLOSE)) * 10) / 10) : stepKm(training, shown));
  const step = lapKm > 0 && dir === 'shorter' ? shorterOverHill(training, shown, usual) : usual;
  if (!step.ok || training.hillRepeats) return step;
  // The time of the training lies on the way: stop there first.
  const nextKm = trainingKm + step.deltaKm;
  const passes = dir === 'longer' ? fromKm < trainingKm && trainingKm < nextKm : fromKm > trainingKm && trainingKm > nextKm;
  // Over a hill only when one time up more fits before it, or the training gives this same route again.
  const reaches = dir === 'shorter' || trainingKm - fromKm >= lapKm;
  return passes && reaches && Math.abs(fromKm - trainingKm) > quietKm ? { ok: true, deltaKm: 0 } : step;
}

// Over a hill the route fills the time asked with whole times up. So that time lies a difference you notice under the
// route on the screen, and with a few times up left no further, or nothing fits in it any more.
const FEW_TIMES = 3;
function shorterOverHill(training: RouteTarget, shown: RouteProposal, usual: Step): Step {
  const shownM = loopSize(shown, training);
  const mostKm = Math.floor((shownM - quietSizeM(shownM, training.run?.paceSecKm ?? 0)) / (1 + TIME_CLOSE) / 100) / 10;
  const most = round(mostKm - (training.run?.flatKm ?? 0));
  if (usual.ok && usual.deltaKm <= most && (shown.repeats ?? 0) > FEW_TIMES) return usual;
  const step = withinLengths(training.distanceKm, most, 'shorter');
  return step.ok ? step : { ok: false, line: routeWayText.adjust.fewestTimes };
}

// The step of a run on time: at least the usual one, and wide enough to be noticed on this loop.
function stepKm(training: RouteTarget, shown: RouteProposal): number {
  const quietM = training.run ? quietSizeM(loopSize(shown, training), training.run.paceSecKm) : 0;
  return Math.max(adjustStepKm(training.distanceKm), Math.ceil((quietM * STEP_MARGIN) / 100) / 10);
}

/**
 * What a tap does: search, show the first loop of this search again, or say why not. `lead` is that first loop, and only
 * when something else is on the screen: the other kind or an "Andere route".
 */
export function loopStep(i: { training: RouteTarget; deltaKm: number; dir: StepDirection; shown: RouteProposal; lead: RouteProposal | undefined }): { kind: 'search'; deltaKm: number } | { kind: 'lead' } | { kind: 'line'; line: string } {
  const { training, deltaKm, dir, shown, lead } = i;
  const step = stepFromShown(training, deltaKm, dir, shown);
  if (!step.ok) return { kind: 'line', line: step.line };
  if (step.deltaKm !== deltaKm) return { kind: 'search', deltaKm: step.deltaKm };
  if (lead) {
    const [fromM, toM] = [loopSize(shown, training), loopSize(lead, training)];
    if (isClearStep(dir, fromM, toM, searchTarget(training, deltaKm)) || landsOnTraining(dir, fromM, toM, askedSize(training))) return { kind: 'lead' };
  }
  // That time was asked already and this is what lies here: go on from the time, or the button would do nothing.
  const further = stepDistance(training.distanceKm, deltaKm, dir, false, stepKm(training, shown));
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
  if (from.trainingM !== undefined && landsOnTraining(dir, from.sizeM, size, from.trainingM)) return true;
  const whole = from.target.hillRepeats === true || !!proposal.hill;
  const reach = whole ? HILL_REACH : STEP_REACH;
  return isClearStep(dir, from.sizeM, size, from.target, whole) && Math.abs(size - asked) <= asked * reach;
}

const UNSTEPPED: PlanOutcome = { ok: false, reason: 'nothing', unstepped: true };

// Every loop of the search that does not make the step goes out, so no row, tap or offer brings it back.
function onlySteps(plans: RoutePlans, fits: (p: RouteProposal) => boolean): RoutePlans {
  const keep = (o: PlanOutcome): PlanOutcome => (o.ok && !fits(o.proposal) ? UNSTEPPED : o);
  const { better, choices, hill, ...rest } = plans;
  const next: RoutePlans = { ...rest, simple: keep(plans.simple), adventure: keep(plans.adventure) };
  if (choices) next.choices = { simple: { ascent: keep(choices.simple.ascent), distance: keep(choices.simple.distance) }, adventure: keep(choices.adventure) };
  // One route over the hill left is that one, with nothing to choose.
  const over = hill && [hill.varied, hill.steepest].filter(fits);
  if (over && over.length > 0) next.hill = { varied: over[0], steepest: over[over.length - 1] };
  if (over?.length && !next.simple.ok) next.simple = { ok: true, proposal: over[0] };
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
  const good = (style: RouteStyle) => { const o = plans[style]; return (o.ok && fits(o.proposal)) || (style === 'simple' && !!plans.hill && (fits(plans.hill.varied) || fits(plans.hill.steepest))); };
  const first = firstLoop(searched, from.named, from.target, from.lean);
  const other = first === 'simple' ? 'adventure' : 'simple';
  const kept = () => onlySteps(searched, fits);
  if (good(first)) return { keep: true, plans: kept() };
  return good(other) ? { keep: true, plans: kept(), lead: other } : { keep: false, line: adjustFailLine(dir, 'failed') };
}
