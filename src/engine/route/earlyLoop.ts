// The first loop is on the screen before the search is done. Which loop is good enough to show early, and what happens
// when the search ends with another one: what you see is never swapped under your finger, a clearly better one is
// only marked. Pure.

import type { RouteProposal, RouteStyle, RouteTarget } from '../../models/route';
import { beats, firstLoop } from './planner/firstLoop';
import { FAR_OFF, type AscentLean, type PlanOutcome, type RoutePlans } from './planner/planInput';
import { askedSize, loopSize } from './planner/runTime';

// After this long any real loop of about the right length is better than an empty map.
export const SHOW_ANY_AFTER_MS = 8_000;

// Near enough the asked length to be worth running: not under FAR_OFF of it, nor over it by as much.
export function roughlyRight(proposal: RouteProposal, target: RouteTarget): boolean {
  const share = loopSize(proposal, target) / askedSize(target);
  return share >= FAR_OFF && share <= 1 / FAR_OFF;
}

const NOT_YET: PlanOutcome = { ok: false, reason: 'nothing' };

// The plans with only the first loop in it.
export function partialPlans(style: RouteStyle, proposal: RouteProposal): RoutePlans {
  return { simple: NOT_YET, adventure: NOT_YET, [style]: { ok: true, proposal }, shown: style, more: true };
}

const samePath = (a: RouteProposal, b: RouteProposal): boolean =>
  a.points.length === b.points.length && a.points.every((p, i) => p.lat === b.points[i].lat && p.lon === b.points[i].lon);

function withLoop(plans: RoutePlans, style: RouteStyle, outcome: PlanOutcome): RoutePlans {
  const next: RoutePlans = { ...plans, [style]: outcome };
  if (!plans.choices) return next;
  const { simple, adventure } = plans.choices;
  next.choices = style === 'adventure' ? { simple, adventure: outcome } : { simple: { ascent: outcome, distance: outcome }, adventure };
  return next;
}

// The finished search with the loop that was shown left where it is.
export function settleShown(final: RoutePlans, shown: { style: RouteStyle; proposal: RouteProposal } | undefined, target: RouteTarget, lean?: AscentLean): RoutePlans {
  if (!shown) return final;
  const found = final[shown.style];
  const plans: RoutePlans = { ...withLoop(final, shown.style, { ok: true, proposal: shown.proposal }), shown: shown.style };
  if (found.ok && !samePath(found.proposal, shown.proposal) && beats(found.proposal, shown.proposal, target, lean ?? 'more')) plans.better = { style: shown.style, proposal: found.proposal };
  else {
    const first = firstLoop(plans, shown.style, target, lean);
    if (first !== shown.style) plans.better = { style: first };
  }
  return plans;
}

// The tap on the better one: it becomes the proposal.
export function takeBetter(plans: RoutePlans): RoutePlans {
  const { better, ...rest } = plans;
  if (!better) return plans;
  const next = better.proposal ? withLoop(rest, better.style, { ok: true, proposal: better.proposal }) : rest;
  return { ...next, shown: better.style };
}
