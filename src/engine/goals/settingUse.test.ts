import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { goalSettingUse } from './settingUse';

const TODAY = '2027-01-10';
const goal = (over: Partial<TrainingGoal>): TrainingGoal => ({
  id: 'g', name: 'Doel', priority: 'hoofd', status: 'active', requirements: [], targetDate: '2027-06-01',
  createdAt: `${TODAY}T08:00:00.000Z`, updatedAt: `${TODAY}T08:00:00.000Z`, ...over,
} as TrainingGoal);
const use = (over: Partial<TrainingGoal>) => goalSettingUse([goal(over)], new Set(), TODAY);
const NONE = { timedRace: false, strength: false, limit: false };

describe('goalSettingUse', () => {
  it('a trek and a day without a limit use none of the choices', () => {
    expect(use({ kind: 'trek_tent' })).toEqual(NONE);
    expect(use({ kind: 'day_hike', details: { distanceKm: 30 } })).toEqual(NONE);
    expect(use({ kind: 'run_race', details: { distanceKm: 10 } })).toEqual(NONE);
    expect(goalSettingUse([], new Set(), TODAY)).toEqual(NONE);
  });

  it('a target time, a strength goal and a limit each count', () => {
    expect(use({ kind: 'run_race', details: { distanceKm: 10, targetMinutes: 50 } })).toEqual({ ...NONE, timedRace: true });
    expect(use({ kind: 'stronger' })).toEqual({ ...NONE, strength: true });
    expect(use({ kind: 'day_hike', details: { distanceKm: 40, timeLimitMinutes: 600 } })).toEqual({ ...NONE, limit: true });
    expect(use({ kind: 'trail', details: { variant: 'ultra', cutoffMinutes: 600 } })).toEqual({ ...NONE, limit: true });
  });

  it('a goal that is done no longer counts, one that waits for closing still does', () => {
    expect(use({ kind: 'stronger', status: 'completed' })).toEqual(NONE);
    expect(use({ kind: 'run_race', targetDate: '2027-01-08', details: { distanceKm: 10, targetMinutes: 50 } })).toEqual({ ...NONE, timedRace: true });
  });
});
