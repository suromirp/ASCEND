import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteTarget } from '../../models/route';
import { partialPlans, roughlyRight, settleShown, takeBetter } from './earlyLoop';
import type { RoutePlans } from './planner/planInput';

// Made-up loops: only the length and the points matter.
const loop = (km: number, style: 'simple' | 'adventure' = 'adventure', lat = 52.1): RouteProposal => ({ style, source: 'brouter', points: [{ lat, lon: 5.9 }, { lat: lat + 0.01, lon: 5.9 }], distanceM: km * 1000, ascentM: 0, repeatedShare: 0 });
const target: RouteTarget = { distanceKm: 6, ascentM: 0 } as RouteTarget;
const final = (adventure: RouteProposal, simple?: RouteProposal): RoutePlans => ({ adventure: { ok: true, proposal: adventure }, simple: simple ? { ok: true, proposal: simple } : { ok: false, reason: 'nothing' } });

describe('the first loop on the screen', () => {
  it('is only the one loop while the search runs', () => {
    const p = partialPlans('adventure', loop(6));
    expect(p).toMatchObject({ more: true, shown: 'adventure', simple: { ok: false } });
    expect(p.adventure.ok).toBe(true);
  });
  it('is worth running only near the asked length', () => {
    expect(roughlyRight(loop(6.8), target)).toBe(true);
    expect(roughlyRight(loop(3), target)).toBe(false);
    expect(roughlyRight(loop(10), target)).toBe(false);
  });
});

describe('when the search ends', () => {
  it('leaves what you see where it is and only marks a clearly better loop', () => {
    const shown = loop(7.2);
    const better = loop(6.05, 'adventure', 52.2);
    const plans = settleShown(final(better), { style: 'adventure', proposal: shown }, target);
    expect(plans.adventure).toEqual({ ok: true, proposal: shown });
    expect(plans.better).toEqual({ style: 'adventure', proposal: better });
    expect(plans.more).toBeUndefined();
    const taken = takeBetter(plans);
    expect(taken.adventure).toEqual({ ok: true, proposal: better });
    expect(taken.better).toBeUndefined();
  });
  it('marks nothing when the end is no better', () => {
    const shown = loop(6.05);
    expect(settleShown(final(loop(7.2, 'adventure', 52.2)), { style: 'adventure', proposal: shown }, target).better).toBeUndefined();
    expect(settleShown(final(shown), { style: 'adventure', proposal: shown }, target).better).toBeUndefined();
  });
  it('keeps the shown loop when the end has none of that kind', () => {
    const shown = loop(6);
    const none: RoutePlans = { adventure: { ok: false, reason: 'timeout' }, simple: { ok: false, reason: 'timeout' } };
    expect(settleShown(none, { style: 'adventure', proposal: shown }, target).adventure).toEqual({ ok: true, proposal: shown });
  });
  it('marks the other kind when that one takes the time clearly better', () => {
    const timed: RouteTarget = { ...target, minutes: undefined, run: { paceSecKm: 360, flatKm: 6 } };
    const plans = settleShown(final(loop(7.5), loop(6, 'simple')), { style: 'adventure', proposal: loop(7.5) }, timed);
    expect(plans.better).toEqual({ style: 'simple' });
    expect(takeBetter(plans).shown).toBe('simple');
  });
  it('changes nothing without an early loop', () => {
    const plans = final(loop(6));
    expect(settleShown(plans, undefined, target)).toBe(plans);
  });
});
