import { describe, expect, it } from 'vitest';
import { isWish, resolveGoalWithoutDate, steeringGoals } from './wishGoal';

type G = Parameters<typeof isWish>[0];
const wish: G = { status: 'paused', kind: 'trek_hut', targetDate: undefined };
const dated: G = { status: 'active', kind: 'trek_hut', targetDate: '2027-07-01' };

describe('wens', () => {
  it('een gepauzeerd doel zonder datum is een wens, ook zonder soort', () => {
    expect(isWish(wish)).toBe(true);
    expect(isWish({ status: 'paused', targetDate: undefined })).toBe(true);
  });
  it('een doel met een datum of een actief doel is geen wens', () => {
    expect(isWish(dated)).toBe(false);
    expect(isWish({ status: 'paused', kind: 'trek_hut', targetDate: '2027-07-01' })).toBe(false);
  });
  it('Fit blijven en Sterker worden zijn geen wens', () => {
    expect(isWish({ status: 'paused', kind: 'fit' as G['kind'], targetDate: undefined })).toBe(false);
    expect(isWish({ status: 'paused', kind: 'stronger' as G['kind'], targetDate: undefined })).toBe(false);
  });
  it('een afgerond of gearchiveerd doel is geen wens', () => {
    expect(isWish({ status: 'completed', targetDate: undefined })).toBe(false);
    expect(isWish({ status: 'archived', targetDate: undefined })).toBe(false);
  });
});

describe('steeringGoals', () => {
  it('laat een wens weg en houdt de rest', () => {
    expect(steeringGoals([wish, dated])).toEqual([dated]);
    expect(steeringGoals([wish])).toEqual([]);
  });
  it('Stuurt je plan al houdt de wens erbij', () => {
    expect(steeringGoals([wish, dated], { goalWithoutDate: 'steer' })).toEqual([wish, dated]);
  });
  it('de instelling valt terug op het advies bij een onbekende waarde', () => {
    expect(resolveGoalWithoutDate(undefined)).toBe('wait');
    expect(resolveGoalWithoutDate('onzin')).toBe('wait');
    expect(resolveGoalWithoutDate('steer')).toBe('steer');
  });
});
