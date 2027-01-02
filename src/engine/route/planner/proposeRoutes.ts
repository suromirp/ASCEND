// Two loops for a training from a start point: out and back and a round loop. The caller passes the
// route planner (RouteFn), so the same input and answers give the same loop. A proposal only:
// plans and stores nothing.

import type { HillKind, RouteFn, RouteProposal, RouteTarget, RoutedLine } from '../../../models/route';
import { type PlanInput, type RoutePlans, type PlanOutcome, type LoopPriority, FAR_OFF } from './planInput';
import { terrainFound, notedOutcome, mapAge, NO_PATH_AT_START } from './outcomeNotes';
import { proposeAdventure } from './roundLoop';
import { proposeHillRoutes } from './hillRoute';
import { proposeSimpleChoices, proposeSimple } from './outAndBack';
import { askedSize, loopSize } from './runTime';
import { LOOP_HALF, isTimedRun } from './loopBand';
import { loopRepeatedShare } from '../routeGeometry';
import { fitsDistance } from './loopScore';

// Both loops, the round one first (its line is the reserve for out and back). Never throws:
// every outcome is a loop or a reason.
export async function proposeRoutes(input: PlanInput, route: RouteFn): Promise<RoutePlans> {
  const safe = (p: Promise<PlanOutcome>) => p.catch((): PlanOutcome => ({ ok: false, reason: 'error' }));
  const found = terrainFound(input.terrain);
  const noted = (o: PlanOutcome): PlanOutcome => notedOutcome(o, input.target, found);
  // Every early loop carries the same notes as at the end.
  const heard: PlanInput = input.onLoop ? { ...input, onLoop: (style, p, fits) => { const o = noted({ ok: true, proposal: p }); if (o.ok) input.onLoop?.(style, o.proposal, fits); } } : input;
  // The hill you start at goes first: it is what you chose the place for, and it takes the place of out and back.
  const over = await proposeHillRoutes(input, route).catch(() => undefined);
  const hill = over && { varied: notedHill(over.varied, noted), steepest: notedHill(over.steepest, noted) };
  const kind = input.hillKind ?? 'varied';
  if (hill) {
    input.onHill?.(hill);
    input.onLoop?.('simple', hill[kind], true);
  }
  const adventure = await safe(proposeAdventure(heard, route));
  // What is on the screen first stays there, so never one with a dead end in it.
  if (adventure.ok && !mostlyBack(adventure.proposal)) heard.onLoop?.('adventure', adventure.proposal, true);
  // No path at the start point: out and back asks the same point and gets the same answer.
  const noStart = !adventure.ok && adventure.at === 'start';
  const spare: RoutedLine | undefined = adventure.ok ? { source: adventure.proposal.source, points: adventure.proposal.points, ...(adventure.proposal.height ? { height: adventure.proposal.height } : {}) } : undefined;
  const { loop } = input;
  const errorBoth = (): Record<LoopPriority, PlanOutcome> => ({ ascent: { ok: false, reason: 'error' }, distance: { ok: false, reason: 'error' } });
  const choices = loop && !noStart && !hill ? await proposeSimpleChoices({ ...heard, loop }, route, spare).catch(errorBoth) : undefined;
  const simple: PlanOutcome = hill ? { ok: true, proposal: hill[kind] } : noStart ? adventure : choices && loop ? choices[loop.priority] : await safe(proposeSimple(heard, route, spare));
  const plans: RoutePlans = { simple: noted(simple), adventure: noted(adventure) };
  if (hill) plans.hill = hill;
  if (choices && loop) {
    plans.choices = { simple: { ascent: noted(choices.ascent), distance: noted(choices.distance) }, adventure: plans.adventure };
    plans.simple = plans.choices.simple[loop.priority];
  }
  dropUnfit(plans, input.target);
  if (found) plans.found = found;
  const age = mapAge(input.terrain, input.now ?? new Date());
  if (age) plans.map = age;
  if ((noStart && !hill) || (!simple.ok && simple.at === 'start' && !adventure.ok)) plans.notice = NO_PATH_AT_START;
  return plans;
}

const notedHill = (p: RouteProposal, noted: (o: PlanOutcome) => PlanOutcome): RouteProposal => {
  const o = noted({ ok: true, proposal: p });
  return o.ok ? o.proposal : p;
};

/** The same search with the other route over the hill, without a call. */
export function plansWithHill(plans: RoutePlans, kind: HillKind): RoutePlans {
  return plans.hill ? { ...plans, simple: { ok: true, proposal: plans.hill[kind] } } : plans;
}

// A round loop that turns back in a dead end, or mostly comes back over its own way, is no loop. Cutting the dead ends
// off can leave less than half of it (loopVias.ts#prunedLine), so it comes here as the planner gave it.
const mostlyBack = (p: RouteProposal): boolean => p.style === 'adventure' && ((p.deadEnds ?? 0) > 0 || loopRepeatedShare(p.points) > LOOP_HALF);

// Out and back turns once and says so: it goes before a loop that sends you back halfway. Without it that loop stays,
// with its amber line, and so does one with clearly more of the climb that was asked.
function dropUnfit(plans: RoutePlans, target: RouteTarget): void {
  const { simple, adventure } = plans;
  const climbs = adventure.ok && simple.ok && target.ascentM > 0 && adventure.proposal.ascentM > simple.proposal.ascentM * MORE_CLIMB;
  if (adventure.ok && simple.ok && !climbs && mostlyBack(adventure.proposal) && loopSize(simple.proposal, target) >= askedSize(target) * FAR_OFF) plans.adventure = { ok: false, reason: 'nothing', farOff: true };
  dropFarOff(plans, target);
}

// So much more climb than the other one keeps a short loop of a hill training.
const MORE_CLIMB = 1.2;

// A proposal far under the distance shows only when no other fits. For a plain training with
// ascent (hillRepeats false) the round loop always stays; its own line says too short.
function dropFarOff(plans: RoutePlans, target: RouteTarget): void {
  for (const [style, other] of [['simple', 'adventure'], ['adventure', 'simple']] as const) {
    if (style === 'adventure' && target.hillRepeats === false) continue;
    const mine = plans[style];
    const rival = plans[other];
    // A hill training wants the climb: a shorter one with clearly more of it stays, the rest is easy running around it.
    if (target.hillRepeats && isTimedRun(target) && mine.ok && rival.ok && mine.proposal.ascentM > rival.proposal.ascentM * MORE_CLIMB) continue;
    if (mine.ok && rival.ok && loopSize(mine.proposal, target) < askedSize(target) * FAR_OFF && fitsDistance(rival.proposal, target)) plans[style] = { ok: false, reason: 'nothing', farOff: true };
  }
}

// Loops for a choice without a new search: out and back from `choices`, round loop as it came,
// with the same rules for what does not fit.
export function plansWithPriority(plans: RoutePlans, priority: LoopPriority, target: RouteTarget): RoutePlans {
  if (!plans.choices) return plans;
  const next: RoutePlans = { ...plans, simple: plans.choices.simple[priority], adventure: plans.choices.adventure };
  dropUnfit(next, target);
  return next;
}
