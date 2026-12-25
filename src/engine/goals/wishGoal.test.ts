import { describe, expect, it } from 'vitest';
import { isWish, resolveGoalWithoutDate, steeringGoals } from './wishGoal';

type G = Parameters<typeof isWish>[0];
const wish: G = { status: 'paused', kind: 'trek_hut', targetDate: undefined };
const dated: G = { status: 'active', kind: 'trek_hut', targetDate: '2027-07-01' };

describe('wens', () => {
  it('a paused goal without date is a wish, also without kind', () => {
    expect(isWish(wish)).toBe(true);
    expect(isWish({ status: 'paused', targetDate: undefined })).toBe(true);
  });
  it('a goal with a date or an active goal is no wish', () => {
    expect(isWish(dated)).toBe(false);
    expect(isWish({ status: 'paused', kind: 'trek_hut', targetDate: '2027-07-01' })).toBe(false);
  });
  it('Fit blijven and Sterker worden are no wish', () => {
    expect(isWish({ status: 'paused', kind: 'fit' as G['kind'], targetDate: undefined })).toBe(false);
    expect(isWish({ status: 'paused', kind: 'stronger' as G['kind'], targetDate: undefined })).toBe(false);
  });
  it('a completed or archived goal is no wish', () => {
    expect(isWish({ status: 'completed', targetDate: undefined })).toBe(false);
    expect(isWish({ status: 'archived', targetDate: undefined })).toBe(false);
  });
});

describe('steeringGoals', () => {
  it('leaves out a wish and keeps the rest', () => {
    expect(steeringGoals([wish, dated])).toEqual([dated]);
    expect(steeringGoals([wish])).toEqual([]);
  });
  it('Stuurt je plan al keeps the wish', () => {
    expect(steeringGoals([wish, dated], { goalWithoutDate: 'steer' })).toEqual([wish, dated]);
  });
  it('the setting falls back to the advice on an unknown value', () => {
    expect(resolveGoalWithoutDate(undefined)).toBe('wait');
    expect(resolveGoalWithoutDate('onzin')).toBe('wait');
    expect(resolveGoalWithoutDate('steer')).toBe('steer');
  });
});
