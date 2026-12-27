// Replays the route search over made-up towns: does the first loop take the time of the training, do Langer and Korter
// do what they say, and does a direction give a real loop. Decision: 2026-12-24-time-first-in-the-choice-of-a-loop.md.
import { routeWayText } from '../../text/routeWay';
import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteTarget } from '../../models/route';
import { TOWN_START, madeUpTown } from '../../test/fixtures/madeUpTown';
import { firstLoop } from './planner/firstLoop';
import { LOOP_HALF, TIME_CLOSE, lengthOff } from './planner/loopBand';
import { proposeRoutes } from './planner/proposeRoutes';
import { kmWithClimb, loopSize, runMinutes } from './planner/runTime';
import { loopStep, settleStep } from './loopStep';
import { searchTarget } from './routeAdjust';
import { loopHeading, proposeOtherLoop } from './routeOtherLoop';
import { loopRepeatedShare } from './routeGeometry';

const PACE = 390;
function training(minutes: number, ascentM: number, hillRepeats?: boolean): RouteTarget {
  const flatKm = (minutes * 60) / PACE;
  return { distanceKm: Math.max(1, Math.round(kmWithClimb(flatKm, ascentM) * 2) / 2), ascentM, ...(hillRepeats === undefined ? {} : { hillRepeats }), run: { paceSecKm: PACE, flatKm, minutes } };
}

async function search(seed: number, hillM: number, target: RouteTarget) {
  const town = madeUpTown(seed, hillM, 5);
  const climb = target.ascentM > 0;
  const plans = await proposeRoutes({ start: TOWN_START, target, terrain: town.terrain, anchor: true, loop: { priority: climb ? 'ascent' : 'distance', maxLengthFactor: 1, ascentLean: 'more' } }, town.route);
  const lead = firstLoop(plans, target.hillRepeats ? 'simple' : 'adventure', target);
  // As the screen does: without the first kind you see the other.
  const shown = [plans[lead], plans.simple, plans.adventure].find((o) => o.ok);
  return { town, plans, lead, loop: shown?.ok ? shown.proposal : undefined, calls: town.route.calls };
}

const SEEDS = [1, 2, 3, 4, 5, 6];
// Four calls for the round loop and two for out and back, one second apart: the public planner is not asked more.
const MOST_CALLS = 6;

describe('the first loop takes the time of the training', () => {
  it.each([[25, 0], [40, 0], [60, 0], [85, 300]])('%i minutes with %i m of climb', async (minutes, ascentM) => {
    for (const hillM of [0, 40]) for (const seed of SEEDS) {
      const target = training(minutes, ascentM, ascentM > 0 ? false : undefined);
      const { loop, calls } = await search(seed, hillM, target);
      expect(loop, `town ${seed}`).toBeDefined();
      expect(lengthOff(loop!, target), `town ${seed}, hills ${hillM}: ${runMinutes(loop!, target)} min`).toBeLessThanOrEqual(TIME_CLOSE + 0.01);
      expect(calls).toBeLessThanOrEqual(MOST_CALLS);
    }
  });

  it('hill repeats never run past the training and take fewer calls', async () => {
    for (const seed of SEEDS) for (const [minutes, ascentM] of [[35, 110], [45, 150]]) {
      const target = training(minutes, ascentM, true);
      const { loop, calls } = await search(seed, 40, target);
      if (loop) expect(loopSize(loop, target), `town ${seed}`).toBeLessThanOrEqual((minutes * 60 * 1000) / PACE * 1.1);
      expect(calls).toBeLessThanOrEqual(MOST_CALLS - 1);
    }
  });
});

describe('Langer and Korter', () => {
  // Two taps in a row: each gives a loop that is really longer or shorter, or is refused with a line.
  it.each([[40, 0, undefined, 18], [85, 300, false, 12], [35, 110, true, 9]] as const)('%i minutes with %i m of climb', async (minutes, ascentM, hillRepeats, atLeast) => {
    const own = training(minutes, ascentM, hillRepeats);
    const lean = 'more' as const;
    const priority = ascentM > 0 ? 'ascent' as const : 'distance' as const;
    const named = hillRepeats ? 'simple' as const : 'adventure' as const;
    let kept = 0;
    for (const seed of SEEDS) for (const dir of ['longer', 'shorter'] as const) {
      const first = await search(seed, 40, own);
      let shown = first.loop;
      let deltaKm = 0;
      for (let tap = 0; tap < 2 && shown; tap++) {
        const step = loopStep({ training: own, deltaKm, dir, shown, lead: shown });
        expect(step.kind, `town ${seed} ${dir}`).not.toBe('lead');
        if (step.kind !== 'search') break;
        const asked = searchTarget(own, step.deltaKm);
        const next = await search(seed, 40, asked);
        const answer = settleStep(dir, { sizeM: loopSize(shown, own), target: asked, named, lean, priority }, next.plans);
        if (!answer.keep) break;
        const o = next.plans[answer.lead ?? next.lead];
        const after = o.ok ? loopSize(o.proposal, own) : NaN;
        expect(dir === 'longer' ? after > loopSize(shown, own) : after < loopSize(shown, own), `town ${seed} ${dir} ${tap}`).toBe(true);
        kept++;
        deltaKm = step.deltaKm;
        shown = o.ok ? o.proposal : undefined;
      }
    }
    expect(kept).toBeGreaterThanOrEqual(atLeast);
  });
});

describe('a direction', () => {
  it('gives a real loop that way, or says there is none', async () => {
    const target = training(40, 0);
    let loops = 0;
    for (const seed of SEEDS) {
      const { town, loop } = await search(seed, 40, target);
      for (const [choice, deg] of [['north', 0], ['south', 180], ['east', 90]] as const) {
        const out = await proposeOtherLoop({ start: TOWN_START, target, terrain: town.terrain, anchor: true }, town.route, choice, loop as RouteProposal);
        // A loop that way says so; any other note is that there is none.
        if (!out.ok || out.note !== routeWayText.other.heads(routeWayText.other.where[choice])) continue;
        loops++;
        expect(loopRepeatedShare(out.proposal.points), `town ${seed} ${choice}`).toBeLessThanOrEqual(LOOP_HALF);
        const heading = loopHeading(out.proposal.points, TOWN_START) as number;
        expect(Math.abs(((heading - deg + 540) % 360) - 180), `town ${seed} ${choice}`).toBeLessThanOrEqual(90);
      }
    }
    expect(loops).toBeGreaterThan(SEEDS.length * 2);
  });
});
