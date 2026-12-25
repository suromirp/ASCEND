import { describe, it, expect } from 'vitest';
import { acceptConflicts, applyResolution, conflictGoalsFrom, conflictsForGoals, goalConflicts, newConflicts, conflictPairKey, type ConflictGoal } from './goalConflicts';
import type { GoalDetails, GoalKindId, GoalPriority, TrainingGoal } from '../../models/goals';
import { addDays } from '../../utils/dates';

// Recovery and taper come from data/goalKinds.ts, in days: marathon recovery 14, taper top 18, voortop 7; half
// marathon 6, 12 and 5; 10 km 4, 8 and 4; a trek of 8 days with huts recovery 4, taper top 10, voortop 3.
const TODAY = '2027-01-04';
const BASE = '2027-03-14';
const at = (days: number) => addDays(BASE, days);

let n = 0;
const goal = (name: string, date: string, kind: GoalKindId, priority: GoalPriority, details: GoalDetails, over: Partial<ConflictGoal> = {}): ConflictGoal => ({
  id: `g${++n}-${name}`, name, date, kind, priority, details, order: n, accepted: [], ...over,
});
const marathon = (date: string, priority: GoalPriority = 'top', over: Partial<ConflictGoal> = {}) => goal('Marathon', date, 'run_race', priority, { variant: 'marathon' }, over);
const trek = (date: string, priority: GoalPriority = 'top', over: Partial<ConflictGoal> = {}) => goal('Trektocht', date, 'trek_hut', priority, { days: 8 }, over);
const tenK = (date: string, priority: GoalPriority = 'voortop', over: Partial<ConflictGoal> = {}) => goal('Tien kilometer', date, 'run_race', priority, { variant: '10k' }, over);

describe('two Tops', () => {
  it('say in plain words why it does not fit, with the sum', () => {
    // Marathon (recovery 14) and a trek of 8 days (taper 10): 14 + 21 + 10 = 45.
    const m = marathon(BASE);
    const t = trek(at(35));
    const [c] = goalConflicts([m, t], TODAY);
    expect(c).toMatchObject({ rule: 'TOP-TOP', gapDays: 35, neededDays: 45, firstId: m.id, secondId: t.id });
    expect(c.message).toContain('Je Top-doel Marathon staat op');
    expect(c.message).toContain('35 dagen ertussen');
    expect(c.message).toContain('Marathon vraagt 14 dagen herstel en 21 dagen opbouw en 10 dagen afbouw, samen 45 dagen');
    expect(c.message).not.toContain('sowieso minstens');
    // A half marathon (recovery 6) and the same trek: 6 + 21 + 10 = 37, so the lower limit of 42 applies.
    const [low] = goalConflicts([goal('Halve', BASE, 'run_race', 'top', { variant: 'half' }), t], TODAY);
    expect(low).toMatchObject({ rule: 'TOP-TOP', gapDays: 35, neededDays: 42 });
    expect(low.message).toContain('Tussen twee Top-doelen zit sowieso minstens 42 dagen');
    expect(c.message).not.toMatch(/[\u2013\u2014]/);
    expect(c.suggestion).not.toMatch(/[\u2013\u2014]/);
  });

  it('fit when there are enough days between them, and each only from the limit', () => {
    expect(goalConflicts([marathon(BASE), trek(at(45))], TODAY)).toEqual([]);
    expect(goalConflicts([marathon(BASE), trek(at(44))], TODAY)).toHaveLength(1);
    // Two marathons: 14 + 21 + 18 = 53, well above 42.
    expect(goalConflicts([marathon(BASE), marathon(at(52))], TODAY)).toHaveLength(1);
    expect(goalConflicts([marathon(BASE), marathon(at(53))], TODAY)).toEqual([]);
  });

  it('a goal without a build-up asks for no taper', () => {
    // A half marathon (recovery 6) and 7 ordinary days before a trail run as Top: 13, and nothing gets calmer for it.
    const half = goal('Halve', BASE, 'run_race', 'voortop', { variant: 'half' });
    const [found] = goalConflicts([half, goal('Trailrun', at(9), 'trail', 'top', { distanceKm: 30 })], TODAY);
    expect(found.message).not.toContain('afbouw');
    expect(goalConflicts([half, goal('Trailrun', at(14), 'trail', 'top', { distanceKm: 30 })], TODAY)).toEqual([]);
  });

  it('the lower limit of 42 days stays, also when the taper gets shorter', () => {
    // Trek (recovery 4), then a marathon as Top (taper 18): 4 + 21 + 18 = 43. At 40 days a shorter taper does not
    // help, because of the lower limit of 42, so the label goes down.
    const [c] = goalConflicts([trek(BASE), marathon(at(40))], TODAY);
    expect(c.neededDays).toBe(43);
    expect(c.resolution.kind).toBe('lower_label');
  });

  it('shortens the taper when the sum then fits and the lower limit of 42 days is met', () => {
    // Marathon (recovery 14), then a half marathon as Top (taper 12): 14 + 21 + 12 = 47. So 47 days fit and 46 do
    // not.
    const m = marathon(BASE);
    const half = goal('Halve', at(46), 'run_race', 'top', { variant: 'half' });
    const [c] = goalConflicts([m, half], TODAY);
    expect(c).toMatchObject({ rule: 'TOP-TOP', gapDays: 46, neededDays: 47, goalId: half.id });
    // 14 + 21 + t <= 46 gives t = 11.
    expect(c.resolution).toEqual({ kind: 'shorten_taper', taperDays: 11 });
    expect(c.suggestion).toContain('krijgt 11 dagen afbouw in plaats van 12 dagen');
  });

  it('goes one label lower when shortening is not enough, and says it honestly when nothing helps', () => {
    // Two marathons 30 days apart: with a taper of 7 it is still 14 + 21 + 7 = 42, and 30 is below that.
    const a = marathon(BASE);
    const b = marathon(at(30));
    const [c] = goalConflicts([a, b], TODAY);
    expect(c.goalId).toBe(b.id);
    // A Voortop after a Top: outside the recovery of 14 days plus its own taper of 7, and 30 >= 21.
    expect(c.resolution).toEqual({ kind: 'lower_label', to: 'voortop' });
    expect(c.suggestion).toContain('Marathon wordt Voortop');
    // So close that a Voortop does not fit either: 16 days apart, 14 + 7 = 21 needed.
    const [d] = goalConflicts([marathon(BASE), marathon(at(16))], TODAY);
    expect(d.resolution).toEqual({ kind: 'lower_label', to: 'verkenning' });
    // Within the recovery itself (5 days) a Verkenning does not fit either, and the text says so.
    const [e] = goalConflicts([marathon(BASE), marathon(at(5))], TODAY);
    expect(e.resolution).toEqual({ kind: 'tell' });
    expect(e.suggestion).toContain('lost dit niet op');
  });

  it('makes the goal lower in the list give way, also when it is the first in time', () => {
    const early = marathon(BASE, 'top', { order: 5 });
    const late = trek(at(20), 'top', { order: 1 });
    const [c] = goalConflicts([early, late], TODAY);
    expect(c.goalId).toBe(early.id);
    expect(c.otherGoalId).toBe(late.id);
    // The taper of the first goal is not in the sum, so the label goes down at once.
    expect(c.resolution.kind).toBe('lower_label');
  });
});

describe('a Voortop before a Top', () => {
  it('not in the taper of the Top and not within 10 days before it', () => {
    // 10 km (recovery 4) before a trek with taper 10: 4 + 7 + 10 = 21 days.
    const t = trek(BASE);
    const v = tenK(at(-20));
    expect(goalConflicts([t, v], TODAY)).toHaveLength(1);
    expect(goalConflicts([t, tenK(at(-21))], TODAY)).toEqual([]);
    const [c] = goalConflicts([t, v], TODAY);
    expect(c).toMatchObject({ rule: 'VOORTOP-VOOR-TOP', neededDays: 21, goalId: v.id });
    expect(c.resolution).toEqual({ kind: 'lower_label', to: 'verkenning' });
  });

  it('with the lower limit of 10 days when the sum is smaller', () => {
    // A 5 km (recovery 3) before a 10 km as Top (taper 8): 3 + 7 + 8 = 18.
    const top = tenK(BASE, 'top');
    const early = goal('Vijf', at(-17), 'run_race', 'voortop', { variant: '5k' });
    expect(goalConflicts([top, early], TODAY)).toHaveLength(1);
    expect(goalConflicts([top, goal('Vijf', at(-18), 'run_race', 'voortop', { variant: '5k' })], TODAY)).toEqual([]);
  });

  it('a Verkenning may go anywhere, except in the taper of a Top', () => {
    const top = trek(BASE);
    expect(goalConflicts([top, tenK(at(-9), 'verkenning')], TODAY)).toHaveLength(1);
    expect(goalConflicts([top, tenK(at(-10), 'verkenning')], TODAY)).toEqual([]);
    const [c] = goalConflicts([top, tenK(at(-5), 'verkenning')], TODAY);
    expect(c.rule).toBe('IN-AFBOUW');
    expect(c.message).toContain('heeft 10 dagen afbouw');
  });
});

describe('after a goal', () => {
  it('a Voortop not within the recovery of the goal before, the recovery follows the kind and not the label', () => {
    // A marathon as Top: 14 days of recovery plus the taper of 4 days of the Voortop.
    const [c] = goalConflicts([marathon(BASE), tenK(at(9))], TODAY);
    expect(c).toMatchObject({ rule: 'NA-HERSTEL', gapDays: 9, neededDays: 18, goalId: expect.stringContaining('Tien') });
    // The same marathon as Verkenning, run easily: half the recovery, so 7 + 4 = 11 days.
    expect(goalConflicts([marathon(BASE, 'verkenning'), tenK(at(11))], TODAY)).toEqual([]);
    expect(goalConflicts([marathon(BASE, 'verkenning'), tenK(at(10))], TODAY)).toHaveLength(1);
  });

  it('shortening the taper of a Voortop further to 3 days', () => {
    // Recovery 14 plus taper 4 (10 km as Voortop) is 18. At 17 days a taper of 3 fits.
    const m = marathon(BASE, 'top');
    const v = tenK(at(17));
    const [c] = goalConflicts([m, v], TODAY);
    expect(c.resolution).toEqual({ kind: 'shorten_taper', taperDays: 3 });
    expect(applyResolution({ id: 'x', taperDays: undefined } as unknown as TrainingGoal, c.resolution).taperDays).toBe(3);
  });
});

describe('both anyway', () => {
  const stored = (g: ConflictGoal): TrainingGoal => ({
    id: g.id, name: g.name, status: 'active', targetDate: g.date, kind: g.kind, priority: g.priority, details: g.details, requirements: [], createdAt: '', updatedAt: '',
  });

  it('is saved as the pair of both dates, and the notice then does not return', () => {
    const a = marathon(BASE);
    const b = trek(at(30));
    const conflicts = goalConflicts([a, b], TODAY);
    expect(conflicts).toHaveLength(1);
    const patched = acceptConflicts([stored(a), stored(b)], conflicts);
    expect(patched).toHaveLength(1);
    expect(patched[0].id).toBe(conflicts[0].goalId);
    expect(patched[0].conflictAccepted).toEqual([conflictPairKey(a.date, b.date)]);
    const goals = [stored(a), stored(b)].map((g) => patched.find((p) => p.id === g.id) ?? g);
    expect(conflictsForGoals(goals, new Set(), TODAY)).toEqual([]);
  });

  it('no longer applies when one of both goals changes date, whichever goal', () => {
    const a = marathon(BASE);
    const b = trek(at(30));
    const [c] = goalConflicts([a, b], TODAY);
    const patched = acceptConflicts([stored(a), stored(b)], [c])[0];
    const accepted = [stored(a), stored(b)].map((g) => (g.id === patched.id ? patched : g)) as TrainingGoal[];
    for (const moving of [a.id, b.id]) {
      const goals = accepted.map((g) => (g.id === moving ? { ...g, targetDate: addDays(g.targetDate!, 1) } : g));
      expect(conflictsForGoals(goals, new Set(), TODAY), `verschoven: ${moving}`).toHaveLength(1);
    }
    expect(conflictsForGoals(accepted, new Set(), TODAY)).toEqual([]);
  });

  it('finds only the new conflicts after a change', () => {
    const a = marathon(BASE);
    const before = goalConflicts([a, trek(at(60))], TODAY);
    const after = goalConflicts([a, trek(at(60)), tenK(at(5))], TODAY);
    expect(before).toEqual([]);
    expect(newConflicts(before, after).length).toBeGreaterThan(0);
    expect(newConflicts(after, after)).toEqual([]);
  });
});

describe('from goals to conflicts', () => {
  const base = { createdAt: '', updatedAt: '' };
  const runRequirement = (km: number) => [{ id: 'r', kind: 'distance' as const, scope: 'SINGLE_EVENT' as const, target: { amount: km, unit: 'km' as const }, discipline: 'running' }];

  it('reads a running race without kind as run_race, the label from the old role, and skips goals without date', () => {
    const goals: TrainingGoal[] = [
      { ...base, id: 'a', name: 'Marathon', status: 'active', targetDate: BASE, requirements: runRequirement(42.2), priority: 'top' },
      { ...base, id: 'b', name: 'Tien', status: 'active', targetDate: at(8), requirements: runRequirement(10) },
      { ...base, id: 'c', name: 'Zonder datum', status: 'paused', requirements: [] },
      { ...base, id: 'd', name: 'Gearchiveerd', status: 'archived', requirements: runRequirement(10) },
    ];
    const list = conflictGoalsFrom(goals, undefined);
    expect(list.map((g) => [g.id, g.kind, g.priority])).toEqual([['a', 'run_race', 'top'], ['b', 'run_race', 'voortop']]);
    expect(conflictsForGoals(goals, new Set(), TODAY)).toHaveLength(1);
  });

  it('ignores goals in the past', () => {
    expect(goalConflicts([marathon('2026-12-01'), trek('2026-12-10')], TODAY)).toEqual([]);
  });

  it('the chosen order of the tab (TrainingGoal.order) goes before the place of storage', () => {
    const goals: TrainingGoal[] = [
      { ...base, id: 'a', name: 'Eerste in opslag', status: 'active', targetDate: BASE, requirements: runRequirement(10), order: 1 },
      { ...base, id: 'b', name: 'Tweede in opslag', status: 'active', targetDate: at(8), requirements: runRequirement(10), order: 0 },
    ];
    expect(conflictGoalsFrom(goals, undefined).map((g) => [g.id, g.order])).toEqual([['b', 0], ['a', 1]]);
  });
});
