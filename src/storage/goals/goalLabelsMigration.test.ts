import { describe, it, expect } from 'vitest';
import { migrateTrainingGoal, readAcceptedConflicts } from '../core/migrations';
import type { TrainingGoal } from '../../models/goals';

// Two optional fields on a goal: a shorter taper of its own and the accepted conflicts. An old file without them
// stays as it was, and an invalid value is dropped.
const NOW = '2026-10-26T00:00:00.000Z';
const goal = (over: Record<string, unknown> = {}): TrainingGoal => ({
  id: 'g', name: 'Wedstrijd', status: 'active', targetDate: '2027-03-14', createdAt: NOW, updatedAt: NOW,
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }],
  ...over,
}) as TrainingGoal;
const ctx = { isMain: false, tent: false };

describe('taperDays and conflictAccepted on a goal', () => {
  it('a goal without the fields does not get them', () => {
    const next = migrateTrainingGoal(goal(), ctx);
    expect('taperDays' in next).toBe(false);
    expect('conflictAccepted' in next).toBe(false);
  });

  it('valid values stay, and reading a second time changes nothing', () => {
    const once = migrateTrainingGoal(goal({ taperDays: 3, conflictAccepted: ['2027-07-25', '2027-07-25', '2027-05-01', '2027-05-01|2027-07-25'] }), ctx);
    expect(once.taperDays).toBe(3);
    expect(once.conflictAccepted).toEqual(['2027-07-25', '2027-05-01', '2027-05-01|2027-07-25']);
    expect(migrateTrainingGoal(once, ctx)).toEqual(once);
  });

  it('what is wrong is removed: no negative or text number, no date that is no date', () => {
    const next = migrateTrainingGoal(goal({ taperDays: -2, conflictAccepted: ['morgen', 5, null] }), ctx);
    expect('taperDays' in next).toBe(false);
    expect('conflictAccepted' in next).toBe(false);
    expect('taperDays' in migrateTrainingGoal(goal({ taperDays: 'drie' }), ctx)).toBe(false);
    expect(readAcceptedConflicts('2027-07-25')).toBeUndefined();
    expect(readAcceptedConflicts([])).toBeUndefined();
  });
});

describe('priorityChosen: only your own choice of a label', () => {
  it('the migration never sets it, also not on a goal that went from "alleen volgen" to a Verkenning', () => {
    const next = migrateTrainingGoal(goal({ planRole: 'track' }), ctx);
    expect(next.priority).toBe('verkenning');
    expect('priorityChosen' in next).toBe(false);
  });

  it('a real true stays, everything else is removed', () => {
    expect(migrateTrainingGoal(goal({ priority: 'verkenning', priorityChosen: true }), ctx).priorityChosen).toBe(true);
    for (const bad of ['ja', 1, false, null]) expect('priorityChosen' in migrateTrainingGoal(goal({ priorityChosen: bad }), ctx)).toBe(false);
    const once = migrateTrainingGoal(goal({ priority: 'verkenning', priorityChosen: true }), ctx);
    expect(migrateTrainingGoal(once, ctx)).toEqual(once);
  });
});
