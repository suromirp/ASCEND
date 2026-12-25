// Which of the two loops comes first. Made-up loops, only their size and climb count.
import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteStyle, RouteTarget } from '../../../models/route';
import type { PlanOutcome } from './planInput';
import { firstLoop } from './firstLoop';

const start = { lat: 50, lon: 5 };
const target = (minutes: number, ascentM = 0, hillRepeats = false): RouteTarget => {
  const flatKm = minutes / 6;
  return { distanceKm: flatKm - ascentM * 0.005, ascentM, ...(hillRepeats ? { hillRepeats } : {}), run: { paceSecKm: 360, flatKm, minutes } };
};
// A loop that takes `minutes` with `ascentM` of climb, 5 flat metres per metre up.
const loop = (style: RouteStyle, minutes: number, ascentM = 0): PlanOutcome => ({ ok: true, proposal: { style, source: 'brouter', points: [start], distanceM: (minutes * 1000) / 6 - ascentM * 5, ascentM, repeatedShare: 0 } as RouteProposal });
const plans = (round: PlanOutcome, back: PlanOutcome) => ({ adventure: round, simple: back });
const none: PlanOutcome = { ok: false, reason: 'nothing' };

describe('an easy or long run: time first, climb second', () => {
  it('takes the loop that fits over the named one that does not', () => {
    expect(firstLoop(plans(loop('adventure', 34), loop('simple', 40)), 'adventure', target(40))).toBe('simple');
    expect(firstLoop(plans(loop('adventure', 75, 50), loop('simple', 85, 10)), 'adventure', target(85, 300))).toBe('simple');
  });
  it('keeps the named one while it fits, and between two that fit takes the one with clearly more climb', () => {
    expect(firstLoop(plans(loop('adventure', 39), loop('simple', 40)), 'adventure', target(40))).toBe('adventure');
    expect(firstLoop(plans(loop('adventure', 85, 40), loop('simple', 84, 200)), 'adventure', target(85, 300))).toBe('simple');
    expect(firstLoop(plans(loop('adventure', 85, 180), loop('simple', 84, 200)), 'adventure', target(85, 300))).toBe('adventure');
  });
  it('when neither fits takes the clearly closer one', () => {
    expect(firstLoop(plans(loop('adventure', 30), loop('simple', 36)), 'adventure', target(40))).toBe('simple');
    expect(firstLoop(plans(loop('adventure', 36), loop('simple', 36.4)), 'adventure', target(40))).toBe('adventure');
  });
});

describe('a hill training: climb first, within the time', () => {
  it('takes more climb, but not from a loop that runs past the training', () => {
    expect(firstLoop(plans(loop('adventure', 35, 60), loop('simple', 30, 20)), 'simple', target(35, 110, true))).toBe('adventure');
    expect(firstLoop(plans(loop('adventure', 45, 110), loop('simple', 30, 60)), 'simple', target(35, 110, true))).toBe('simple');
  });
});

it('a missing loop, a walk and a fixed distance keep the named one', () => {
  expect(firstLoop(plans(loop('adventure', 30), none), 'adventure', target(40))).toBe('adventure');
  for (const t of [{ distanceKm: 6.7, ascentM: 0 }, { ...target(40), minutes: 40 }] as RouteTarget[]) expect(firstLoop(plans(loop('adventure', 30), loop('simple', 40)), 'adventure', t)).toBe('adventure');
});
