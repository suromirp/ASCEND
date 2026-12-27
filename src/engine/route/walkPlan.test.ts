import { describe, expect, it } from 'vitest';
import { WALK_KM_ADVICE, resolveWalkKm, validWalkAscent, validWalkKm, walkAscent, walkDurationLine, walkPlanMinutes, walkPlanTarget, walkPlanText } from './walkPlan';
import { aimWord, missScore } from './planner/loopScore';
import { failureLine } from './planner/outcomeNotes';
import { proposalNotes, shortLine } from './planner/proposalText';
import { stepDistance } from './routeAdjust';
import type { RouteProposal } from '../../models/route';

describe('Wandeling plannen: from distance and elevation wish to the target of the search', () => {
  it('the advice is 5 km; the setting knows only the four chips', () => {
    expect(WALK_KM_ADVICE).toBe(5);
    expect(resolveWalkKm(undefined)).toBe(5);
    expect(resolveWalkKm(8)).toBe(8);
    expect(resolveWalkKm('12')).toBe(12);
    expect(resolveWalkKm(7)).toBe(5);
  });

  it('no preference and flat aim at zero; hilly and tough per kilometre, never under 20 m', () => {
    expect(walkAscent({ km: 5, climb: 'none' })).toBe(0);
    expect(walkAscent({ km: 5, climb: 'flat' })).toBe(0);
    expect(walkAscent({ km: 5, climb: 'hilly' })).toBe(50);
    expect(walkAscent({ km: 5, climb: 'steep' })).toBe(130);
    expect(walkAscent({ km: 1, climb: 'hilly' })).toBe(20);
    // Your own number goes first, to ten metres, up to 2000.
    expect(walkAscent({ km: 5, climb: 'none', ascentM: 234 })).toBe(230);
    expect(walkAscent({ km: 5, climb: 'none', ascentM: 5000 })).toBe(2000);
  });

  it('the target: distance leading (no duration), marked as a walk, flat only with Vlak', () => {
    expect(walkPlanTarget({ km: 5, climb: 'none' })).toEqual({ distanceKm: 5, ascentM: 0, plannedWalk: true });
    expect(walkPlanTarget({ km: 5, climb: 'flat' })).toEqual({ distanceKm: 5, ascentM: 0, plannedWalk: true, flat: true });
    expect(walkPlanTarget({ km: 3.3, climb: 'hilly' }).distanceKm).toBe(3.5);
    expect(walkPlanTarget({ km: 80, climb: 'none' }).distanceKm).toBe(40);
    expect(walkPlanTarget({ km: 5, climb: 'none' }).minutes).toBeUndefined();
  });

  it('the duration at the walking norm, without breaks', () => {
    expect(walkPlanMinutes({ distanceKm: 5, ascentM: 0 })).toBe(75);
    expect(walkDurationLine({ distanceKm: 5, ascentM: 0 })).toBe('Ongeveer 1 uur 15, zonder pauzes.');
    expect(walkPlanText({ distanceKm: 5, ascentM: 0 })).toBe('Je wandeling: 5 km, ongeveer 1 uur 15.');
    expect(walkPlanText({ distanceKm: 8, ascentM: 200 })).toMatch(/^Je wandeling: 8 km, 200 hoogtemeters, ongeveer /);
    // Ascent costs time.
    expect(walkPlanMinutes({ distanceKm: 5, ascentM: 300 })).toBeGreaterThan(75);
  });

  it('Anders: only a number that is possible', () => {
    expect(validWalkKm(undefined)).toBe(false);
    expect(validWalkKm(0.5)).toBe(false);
    expect(validWalkKm(1)).toBe(true);
    expect(validWalkKm(40)).toBe(true);
    expect(validWalkKm(41)).toBe(false);
    expect(validWalkAscent(0)).toBe(true);
    expect(validWalkAscent(2001)).toBe(false);
  });
});

describe('the sentences of the planner for a walk', () => {
  const walk = walkPlanTarget({ km: 5, climb: 'hilly' });
  const p = { style: 'adventure', source: 'brouter', points: [], distanceM: 3000, ascentM: 10, repeatedShare: 0 } as unknown as RouteProposal;

  it('"je wandeling" instead of "je training"; a training stays the same', () => {
    expect(aimWord(walk)).toBe('je wandeling');
    expect(aimWord({})).toBe('je training');
    expect(shortLine(p, walk)).toBe('3 km, korter dan de 5 km van je wandeling.');
    expect(shortLine(p, { distanceKm: 5, ascentM: 0 })).toBe('3 km, korter dan de 5 km van je training.');
    // A walk repeats no hill: the sentence names none.
    expect(failureLine('simple', { ok: false, reason: 'nothing' }, false, walk)).toBe('Geen pad gevonden vanaf je plek.');
    expect(failureLine('simple', { ok: false, reason: 'nothing' }, false, { plannedWalk: true })).toBe('Geen helling op loopafstand gevonden die bij je wandeling past.');
    expect(failureLine('simple', { ok: false, reason: 'nothing' }, false)).toBe('Geen helling op loopafstand gevonden die bij je training past.');
    expect(stepDistance(5, 3, 'longer', true)).toMatchObject({ ok: false, line: expect.stringContaining('niet bij deze wandeling') });
    expect(stepDistance(5, 3, 'longer')).toMatchObject({ ok: false, line: expect.stringContaining('niet bij deze training') });
  });

  it('never "training" in the lines of a loop for a walk', () => {
    for (const d of [3000, 5600, 6000]) {
      const notes = proposalNotes({ ...p, distanceM: d }, walk);
      expect(notes.join(' ')).not.toMatch(/training/);
    }
  });

  it('Vlak: of two equally long loops the flattest wins; without Vlak the climb does not count', () => {
    const flat = walkPlanTarget({ km: 5, climb: 'flat' });
    const none = walkPlanTarget({ km: 5, climb: 'none' });
    const level = { distanceM: 5000, ascentM: 10 };
    const hilly = { distanceM: 5000, ascentM: 120 };
    expect(missScore(level, flat)).toBeLessThan(missScore(hilly, flat));
    expect(missScore(level, none)).toBe(missScore(hilly, none));
    // A run without ascent counts as usual.
    expect(missScore(hilly, { distanceKm: 5, ascentM: 0 })).toBe(0);
  });
});
