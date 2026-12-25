import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { isMarathonGoal, mainGoal } from './mainGoal';

const base = { requirements: [], createdAt: '2026-01-01', updatedAt: '2026-01-01' };
const goal = (id: string, status: TrainingGoal['status'], name = id): TrainingGoal =>
  status === 'active' ? { ...base, id, name, status, targetDate: '2027-01-01' } : { ...base, id, name, status };

describe('mainGoal', () => {
  const goals = [goal('a', 'paused'), goal('b', 'active'), goal('c', 'archived')];

  it('finds the active goal with a ladder', () => {
    expect(mainGoal(goals, [{ goalId: 'b' }])?.id).toBe('b');
  });

  it('ignores an active goal without ladder', () => {
    expect(mainGoal(goals, [{ goalId: 'a' }])).toBeUndefined();
  });

  it('live counts a paused goal but not an archived goal', () => {
    expect(mainGoal(goals, [{ goalId: 'a' }], 'live')?.id).toBe('a');
    expect(mainGoal(goals, [{ goalId: 'c' }], 'live')).toBeUndefined();
  });

  it('activeFirst gives the active goal before the paused one', () => {
    expect(mainGoal(goals, [{ goalId: 'a' }, { goalId: 'b' }], 'activeFirst')?.id).toBe('b');
    expect(mainGoal(goals, [{ goalId: 'a' }], 'activeFirst')?.id).toBe('a');
  });

  it('also accepts a set of ids', () => {
    expect(mainGoal(goals, new Set(['b']))?.id).toBe('b');
  });

  it('gives nothing without goals', () => {
    expect(mainGoal([], [{ goalId: 'b' }])).toBeUndefined();
  });
});

describe('isMarathonGoal', () => {
  it('recognises the marathon goal by name', () => {
    expect(isMarathonGoal({ name: 'Marathon' })).toBe(true);
    expect(isMarathonGoal({ name: 'Halve' })).toBe(false);
  });

  it('recognises the goal of the quick choice also under the name Halve marathon, not a normal goal with that name', () => {
    expect(isMarathonGoal({ name: 'Halve marathon', marathonSlot: true })).toBe(true);
    expect(isMarathonGoal({ name: 'Halve marathon' })).toBe(false);
  });
});
