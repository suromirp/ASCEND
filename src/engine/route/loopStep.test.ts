// Langer and Korter for a run on time: made-up loops, 6 minutes per kilometre.
import { describe, expect, it } from 'vitest';
import type { RouteProposal, RouteStyle, RouteTarget } from '../../models/route';
import type { PlanOutcome, RoutePlans } from './planner/planInput';
import { loopStep, settleStep, stepFromShown } from './loopStep';
import { NO_ADJUST, stepDistance } from './routeAdjust';
import { INITIAL_SEARCH_STATE, searchKey, searchReducer } from './routeSearchState';

const forty: RouteTarget = { distanceKm: 6.5, ascentM: 0, run: { paceSecKm: 360, flatKm: 6.7, minutes: 40 } };
const loop = (minutes: number, style: RouteStyle = 'adventure', extra: Partial<RouteProposal> = {}): RouteProposal => ({ style, source: 'brouter', points: [], distanceM: (minutes * 1000) / 6, ascentM: 0, repeatedShare: 0, ...extra });
const deltaOf = (shown: number, delta: number, dir: 'longer' | 'shorter') => {
  const step = stepFromShown(forty, delta, dir, loop(shown));
  return step.ok ? step.deltaKm : undefined;
};

describe('the length to search for', () => {
  it('stops at the time of the training when that lies on the way', () => {
    expect(deltaOf(44, 0, 'shorter')).toBe(0);
    expect(deltaOf(44, 0.7, 'shorter')).toBe(0);
    expect(deltaOf(35, -0.8, 'longer')).toBe(0);
    expect(deltaOf(47, 1.2, 'shorter')).toBeCloseTo(0.2, 5);
  });
  it('from a loop that fits it goes one step, up and down again', () => {
    expect(deltaOf(39, 0, 'shorter')).toBe(-1);
    expect(deltaOf(41, 0, 'longer')).toBe(1);
    expect(deltaOf(46, 1, 'shorter')).toBe(0);
    expect(deltaOf(34, -1, 'longer')).toBe(0);
  });
  it('hill repeats go one time up and down more or less, never to the search that fills the climb', () => {
    const hills: RouteTarget = { ...forty, ascentM: 110, hillRepeats: true };
    const shown = loop(30, 'simple', { repeats: 3, climbLengthM: 500, climbM: 0 });
    expect(stepFromShown(hills, 0, 'longer', shown)).toEqual({ ok: true, deltaKm: -0.7 });
    expect(stepFromShown(hills, 0, 'shorter', shown)).toEqual({ ok: true, deltaKm: -2.7 });
    expect(stepFromShown(hills, 0, 'longer', loop(34.2, 'simple', { repeats: 3, climbLengthM: 500, climbM: 0 }))).toEqual({ ok: true, deltaKm: 0.1 });
  });
  it('hill repeats stay within the shortest and longest loop, whatever one repeat takes', () => {
    const hills: RouteTarget = { distanceKm: 5, ascentM: 110, hillRepeats: true, run: { paceSecKm: 360, flatKm: 5.6, minutes: 34 } };
    const one = loop(12, 'simple', { repeats: 1, climbLengthM: 900, climbM: 0 });
    expect(stepFromShown(hills, 0, 'shorter', one)).toMatchObject({ ok: false, line: 'Korter dan 1 km: geen lus.' });
    expect(stepFromShown(hills, 0, 'longer', loop(34, 'simple', { repeats: 1, climbLengthM: 2500, climbM: 0 }))).toMatchObject({ ok: false });
  });
  it('a walk and a fixed distance keep their own steps', () => {
    expect(stepFromShown({ distanceKm: 10, ascentM: 0 }, 1, 'longer', loop(30))).toEqual(stepDistance(10, 1, 'longer'));
    expect(stepFromShown({ distanceKm: 10, ascentM: 0, minutes: 120 }, 0, 'shorter', loop(30))).toEqual(stepDistance(10, 0, 'shorter'));
  });
});

describe('a tap always does something', () => {
  const tap = (shown: number, lead: number, dir: 'longer' | 'shorter') => loopStep({ training: forty, deltaKm: 0, dir, shown: loop(shown), lead: loop(lead) });
  it('when the time was asked already it shows the first loop, but only when that lies the right way', () => {
    expect(tap(47, 40, 'shorter')).toEqual({ kind: 'search', deltaKm: 0.1 });
    expect(tap(45, 40, 'shorter')).toEqual({ kind: 'lead' });
    expect(tap(35, 34, 'longer')).toEqual({ kind: 'search', deltaKm: 1 });
  });
  it('a loop turned the other way round is the same loop, also when its climb counts a little less', () => {
    const turned = loopStep({ training: forty, deltaKm: 0, dir: 'shorter', shown: loop(44.08), lead: loop(44) });
    expect(turned).toEqual({ kind: 'search', deltaKm: -1 });
  });
  it('when the first loop is what you see it goes on from the time asked', () => {
    expect(tap(44, 44, 'shorter')).toEqual({ kind: 'search', deltaKm: -1 });
    expect(tap(36, 36, 'longer')).toEqual({ kind: 'search', deltaKm: 1 });
  });
});

describe('the answer is judged on the loop you will see', () => {
  const plans = (round: number, back: number): RoutePlans => {
    const o = (p: RouteProposal): PlanOutcome => ({ ok: true, proposal: p });
    return { adventure: o(loop(round)), simple: o(loop(back, 'simple')) } as RoutePlans;
  };
  const from = (minutes: number, target = forty) => ({ sizeM: (minutes * 1000) / 6, target, named: 'adventure' as const, lean: 'more' as const, priority: 'distance' as const });
  it('keeps a loop that really moved and lies near the time asked', () => {
    expect(settleStep('shorter', from(47), plans(40, 60))).toEqual({ keep: true });
    expect(settleStep('shorter', from(47), plans(48, 60)).keep).toBe(false);
    expect(settleStep('shorter', from(47), plans(31, 60)).keep).toBe(false);
  });
  it('puts the other loop first when only that one moved, and refuses a hidden one far off', () => {
    expect(settleStep('shorter', from(39.5), plans(40, 38.5))).toEqual({ keep: true, lead: 'simple' });
    const hills: RouteTarget = { ...forty, ascentM: 110, hillRepeats: true };
    expect(settleStep('longer', { ...from(28, hills), named: 'simple' }, plans(55, 28)).keep).toBe(false);
  });
  it('the search remembers which loop leads, and a new step forgets it', () => {
    const next = { ...NO_ADJUST, deltaKm: -0.2 };
    const key = searchKey('k', next);
    const asked = searchReducer(INITIAL_SEARCH_STATE, { type: 'adjust', base: 'b', attempt: 0, keyBase: 'k', next, action: 'shorter', style: 'adventure', from: from(39.5) });
    const kept = searchReducer(asked, { type: 'answer', key, currentKey: key, answer: { kind: 'plans', plans: plans(40, 38.5) } });
    expect(kept.adjust.adjust).toMatchObject({ deltaKm: -0.2, lead: { key, style: 'simple' } });
    const again = searchReducer(kept, { type: 'adjust', base: 'b', attempt: 0, keyBase: 'k', next: { ...kept.adjust.adjust, deltaKm: 1 }, action: 'longer', style: 'simple' });
    expect(again.adjust.adjust.lead).toBeUndefined();
  });
});
