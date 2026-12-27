// The out and back loop ('simple'), with hill repeats when the training asks.

import type { RouteFailure, RouteFn, RoutePoint, RouteProposal, RouteTarget, RoutedLine } from '../../../models/route';
import { insideAny } from '../routeAdjust';
import { metersBetween, offsetPoint } from '../routeGeometry';
import { MIN_ASCENT_TARGET_M, type PlanInput, MAX_ROUTE_CALLS, type PlanOutcome, type LoopOptions, type LoopPriority } from './planInput';
import {
  usableHill,
  DETOUR,
  leanOf,
  routeOptions,
  failed,
  stops,
  anchorLine,
  usable,
  START_GAP_NOTE_M,
  reversed,
  withoutHeight,
} from './searchSteps';
import { askedSize, loopSize } from './runTime';
import { isTimedRun, withinLoopBand } from './loopBand';
import { missScore, better, fitsDistance, overLimitOf, extraDeadEnds } from './loopScore';
import { composeOutAndBack, composeSimple } from './hillRepeats';
import { tallestClimbLine } from './lineClimbs';

// Repeats only for a hill training that asks ascent; a steady run with ascent goes out and back
// once. Without `hillRepeats` the ascent alone decides.
const repeatsHill = (target: Pick<RouteTarget, 'ascentM' | 'hillRepeats'>): boolean => target.ascentM >= MIN_ASCENT_TARGET_M && target.hillRepeats !== false;
// A hill without known height: estimated with this and put last.
const UNKNOWN_HILL_M = 20;

// The hills to try, best first: the estimated loop closest to the training distance.
export function simpleCandidates(input: PlanInput): RoutePoint[] {
  const { start, target, terrain } = input;
  const d = target.distanceKm * 1000;
  if (!repeatsHill(target)) return flatCandidates(input);
  const hills = (terrain?.features ?? []).filter(usableHill).map((f) => {
    const crow = metersBetween(start, f);
    const height = f.heightM ?? UNKNOWN_HILL_M;
    const repeats = Math.max(1, Math.round(target.ascentM / height));
    const estimate = 2 * DETOUR * crow + 2 * repeats * (height / 0.06);
    return { f, crow, known: f.heightM !== undefined, miss: Math.abs(estimate - d) / d };
  });
  // A hill with known height goes first: an unknown one spends one of the three calls on a place
  // that may be flat.
  return hills
    .sort((a, b) => Number(b.known) - Number(a.known) || a.miss - b.miss || a.crow - b.crow || a.f.lat - b.f.lat || a.f.lon - b.f.lon)
    .slice(0, MAX_ROUTE_CALLS)
    .map(({ f }) => ({ lat: f.lat, lon: f.lon }));
}

// A way over streets is nearly always a tenth longer than the straight line.
const TIMED_REACH = 0.9;

// Flat: a turning point at half the distance, preferably on an unpaved path. The last one lies
// the full half away as the crow flies, so the way there is never shorter than half and gets
// cut.
function flatCandidates({ start, target, terrain }: PlanInput): RoutePoint[] {
  const full = askedSize(target) / 2;
  const timed = isTimedRun(target);
  // The way out is cut at the right length, so for a run on time a path a little further away fits at the first try.
  const half = timed ? full * TIMED_REACH : full / DETOUR;
  const paths = (terrain?.features ?? [])
    .filter((f) => f.kind === 'dirt_path')
    .map((f) => ({ f, off: Math.abs(metersBetween(start, f) - half) }))
    .sort((a, b) => a.off - b.off || a.f.lat - b.f.lat || a.f.lon - b.f.lon)
    .slice(0, MAX_ROUTE_CALLS - (timed ? 2 : 1))
    .map(({ f }) => ({ lat: f.lat, lon: f.lon }));
  return [...paths, offsetPoint(start, 0, full)];
}

// `spare`: an existing line (the round loop). When the map has no fitting hill, the hill comes
// from it without another call.
export async function proposeSimple(input: PlanInput, route: RouteFn, spare?: RoutedLine): Promise<PlanOutcome> {
  const flat = !repeatsHill(input.target);
  const score = (p: RouteProposal) => missScore(p, input.target, leanOf(input));
  let best: RouteProposal | undefined;
  let lastFailure: RouteFailure | undefined;
  const seen: RoutePoint[][] = [];
  for (const candidate of simpleCandidates(input).filter((c) => !insideAny(c, input.avoid))) {
    const answer = await route([input.start, candidate], routeOptions(input));
    if (failed(answer)) {
      lastFailure = answer.reason;
      if (stops(answer.reason)) break;
      // No path at the start point itself: another hill changes nothing.
      if (answer.reason === 'unmapped' && answer.waypoint === 0) return { ok: false, reason: 'unmapped', at: 'start' };
      continue;
    }
    seen.push(answer.line.points);
    const anchored = input.anchor ? anchorLine(answer.line.points, input.start, false) : { points: answer.line.points, gapM: 0 };
    const line: RoutedLine = { ...answer.line, points: anchored.points };
    const made = flat ? composeOutAndBack(line, input.target) : composeSimple(line, input.target);
    if (!made || !usable(input, made)) continue;
    if (anchored.gapM >= START_GAP_NOTE_M) made.startGapM = anchored.gapM;
    if (better(made, best, input.target, score)) {
      best = made;
      input.onLoop?.('simple', made, fitsDistance(made, input.target) && score(made) <= overLimitOf(input.target) && extraDeadEnds(made) === 0);
    }
    // A fitting loop close to the training ends the search. An extra dead end is no reason to
    // stop yet.
    if (best && fitsDistance(best, input.target) && score(best) <= overLimitOf(input.target) && extraDeadEnds(best) === 0) break;
  }
  if (!best && !flat && spare) {
    // Try the loop in both directions: the hill with the shortest approach usually fits best.
    for (const points of [spare.points, reversed(spare.points)]) {
      const line = tallestClimbLine(points);
      const made = line ? composeSimple({ ...spare, points: line }, input.target) : undefined;
      if (made && usable(input, made) && better(made, best, input.target, score)) best = made;
    }
  }
  if (best) return { ok: true, proposal: best };
  if (!flat && seen.length > 0 && withoutHeight(spare ? [...seen, spare.points] : seen)) return { ok: false, reason: 'noElevation' };
  return { ok: false, reason: lastFailure ?? 'nothing' };
}

// Hills with known height, highest first (the loop starts at the foot, so distance weighs
// after); unknown ones only when too few.
function steepCandidates(input: PlanInput): RoutePoint[] {
  const { start, terrain } = input;
  if (!repeatsHill(input.target)) return flatCandidates(input);
  return (terrain?.features ?? [])
    .filter(usableHill)
    .map((f) => ({ f, crow: metersBetween(start, f), height: f.heightM ?? -1 }))
    .sort((a, b) => b.height - a.height || a.crow - b.crow || a.f.lat - b.f.lat || a.f.lon - b.f.lon)
    .slice(0, MAX_ROUTE_CALLS)
    .map(({ f }) => ({ lat: f.lat, lon: f.lon }));
}

const steepness = (p: RouteProposal) => (p.climbM ?? 0) / Math.max(1, p.climbLengthM ?? 1);
// The steepest wins, then the highest, then the first.
function steeper(a: RouteProposal, b: RouteProposal | undefined): boolean {
  if (!b) return true;
  const d = steepness(a) - steepness(b);
  if (Math.abs(d) > 1e-9) return d > 0;
  return (a.climbM ?? 0) > (b.climbM ?? 0);
}

// For a run on time the climb goes first: clearly more of what the training asks, within its time, beats steeper.
const MORE_CLIMB = 0.1;
function betterHill(a: RouteProposal, b: RouteProposal | undefined, target: RouteTarget): boolean {
  if (!b || !isTimedRun(target)) return steeper(a, b);
  const inTime = (p: RouteProposal) => loopSize(p, target) <= askedSize(target) || withinLoopBand(p, target);
  if (inTime(a) !== inTime(b)) return inTime(a);
  const share = (p: RouteProposal) => Math.min(1, p.ascentM / target.ascentM);
  const more = share(a) - share(b);
  return Math.abs(more) > MORE_CLIMB ? more > 0 : steeper(a, b);
}
// Nothing left to win at another hill, so no more calls.
const reachesClimb = (p: RouteProposal, target: RouteTarget): boolean =>
  isTimedRun(target) && p.ascentM >= target.ascentM * (1 - MORE_CLIMB) && loopSize(p, target) <= askedSize(target);

function bothFrom(line: RoutedLine, input: PlanInput & { loop: LoopOptions }): Record<LoopPriority, RouteProposal> | undefined {
  const ascent = composeSimple(line, input.target, { ...input.loop, priority: 'ascent' });
  const distance = composeSimple(line, input.target, { ...input.loop, priority: 'distance' });
  if (!ascent || !distance || !usable(input, ascent) || !usable(input, distance)) return undefined;
  return { ascent, distance };
}

// Both choices from the same hill, the steepest of those asked. Without ascent in the training:
// plain out and back for both.
export async function proposeSimpleChoices(input: PlanInput & { loop: LoopOptions }, route: RouteFn, spare?: RoutedLine): Promise<Record<LoopPriority, PlanOutcome>> {
  if (!repeatsHill(input.target)) {
    const { loop: _loop, ...plain } = input;
    const o = await proposeSimple(plain, route, spare);
    return { ascent: o, distance: o };
  }
  let best: Record<LoopPriority, RouteProposal> | undefined;
  let lastFailure: RouteFailure | undefined;
  const seen: RoutePoint[][] = [];
  for (const candidate of steepCandidates(input).filter((c) => !insideAny(c, input.avoid))) {
    const answer = await route([input.start, candidate], routeOptions(input));
    if (failed(answer)) {
      lastFailure = answer.reason;
      if (stops(answer.reason)) break;
      if (answer.reason === 'unmapped' && answer.waypoint === 0) {
        const o: PlanOutcome = { ok: false, reason: 'unmapped', at: 'start' };
        return { ascent: o, distance: o };
      }
      continue;
    }
    seen.push(answer.line.points);
    const anchored = input.anchor ? anchorLine(answer.line.points, input.start, false) : { points: answer.line.points, gapM: 0 };
    const both = bothFrom({ ...answer.line, points: anchored.points }, input);
    if (!both) continue;
    // When the loop starts at the foot, your own nearest path is not on it: no line about it.
    if (anchored.gapM >= START_GAP_NOTE_M) {
      for (const p of [both.ascent, both.distance]) if (p.footStartM === undefined) p.startGapM = anchored.gapM;
    }
    if (betterHill(both.ascent, best?.ascent, input.target)) {
      best = both;
      input.onLoop?.('simple', both[input.loop.priority], reachesClimb(both.ascent, input.target));
    }
    if (reachesClimb(best?.ascent ?? both.ascent, input.target)) break;
  }
  if (!best && spare) {
    // No hill from the map (or no map): the highest hill on the round loop, in both directions.
    for (const points of [spare.points, reversed(spare.points)]) {
      const line = tallestClimbLine(points);
      const both = line ? bothFrom({ ...spare, points: line }, input) : undefined;
      if (both && steeper(both.distance, best?.distance)) best = both;
    }
  }
  if (best) return { ascent: { ok: true, proposal: best.ascent }, distance: { ok: true, proposal: best.distance } };
  const o: PlanOutcome = { ok: false, reason: seen.length > 0 && withoutHeight(spare ? [...seen, spare.points] : seen) ? 'noElevation' : (lastFailure ?? 'nothing') };
  return { ascent: o, distance: o };
}
