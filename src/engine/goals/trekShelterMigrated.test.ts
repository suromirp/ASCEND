// A main goal from before the kinds existed, without a tent night in the stages, became trek_hut with shelter 'hut'
// in the migration. Such a goal never silently changes its packing list and tasks: the app asks once.
import { describe, it, expect } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { migrateTrainingGoals } from '../../storage/core/migrations';
import { JOURNEY_TASKS } from '../../data/journeyTasks';
import { journeyShelter, needsShelterCheck, shelterCheckGoal, withShelter, withShelterAsked } from '../route/trekShelter';
import { tasksForShelter } from './journey';
import { buildGoalDraft } from './goalDraft';

const legacy: TrainingGoal = {
  id: 'oud', name: 'Lange tocht', status: 'active', targetDate: '2027-08-01',
  requirements: [{ id: 'r1', kind: 'distance', scope: 'TOTAL_EVENT', target: { amount: 600, unit: 'km' }, discipline: 'hiking' }],
  createdAt: '2026-05-01T08:00:00Z', updatedAt: '2026-05-01T08:00:00Z',
} as TrainingGoal;
const ladder = new Set(['oud']);
const TODAY = '2026-11-16';

describe('a migrated goal without tent night', () => {
  const [migrated] = migrateTrainingGoals([legacy], ladder, { choices: {} } as never);

  it('is on huts after the migration, without own choice', () => {
    expect(migrated.kind).toBe('trek_hut');
    expect(migrated.details?.shelter).toBe('hut');
    expect(migrated.details?.shelterChosen).toBeUndefined();
    expect(journeyShelter([migrated], ladder, TODAY)).toBe('hut');
  });

  it('gets the question once, and after an answer no more', () => {
    expect(needsShelterCheck(migrated, true, undefined)).toBe(true);
    expect(shelterCheckGoal([migrated], ladder, TODAY, undefined)?.id).toBe('oud');
    const asked = withShelterAsked(undefined, 'oud');
    expect(needsShelterCheck(migrated, true, asked)).toBe(false);
    expect(shelterCheckGoal([migrated], ladder, TODAY, asked)).toBeUndefined();
    // Recording it twice gives one entry.
    expect(withShelterAsked(asked, 'oud')).toEqual(['oud']);
  });

  it('the question itself changes nothing: until an answer the goal stays as it is', () => {
    // The Reisplanner now shows the list for huts. The difference with a tent is what the question shows.
    expect(tasksForShelter(JOURNEY_TASKS, 'hut').length).toBeLessThan(tasksForShelter(JOURNEY_TASKS, 'tent').length);
    expect(migrated.details?.shelter).toBe('hut');
  });

  it('Tent or Beide becomes a proposal with the choice as own choice', () => {
    const next = withShelter(migrated, 'tent', '2026-11-16T08:00:00Z');
    expect(next.kind).toBe('trek_tent');
    expect(next.details?.shelterChosen).toBe(true);
    expect(needsShelterCheck(next, true, undefined)).toBe(false);
    // The pack weight and the requirements stay.
    expect(next.requirements).toEqual(migrated.requirements);
  });

  it('a migration with tent night or a self-chosen hut gets no question', () => {
    const [tent] = migrateTrainingGoals([legacy], ladder, { choices: { a: { sleep: 'tent' } } } as never);
    expect(tent.kind).toBe('trek_tent');
    expect(needsShelterCheck(tent, true, undefined)).toBe(false);
    const chosen = buildGoalDraft({ id: 'n', now: '2026-11-16T08:00:00Z', tile: 'trek', details: { shelter: 'hut' }, date: '2027-08-01', name: '', priority: 'top', order: 0 });
    expect(chosen.details?.shelterChosen).toBe(true);
    expect(needsShelterCheck(chosen, true, undefined)).toBe(false);
  });

  it('the storage keeps the own choice', async () => {
    const { readGoalDetails } = await import('../../storage/core/migrations');
    expect(readGoalDetails({ shelter: 'hut', shelterChosen: true })).toEqual({ shelter: 'hut', shelterChosen: true });
    expect(readGoalDetails({ shelter: 'hut', shelterChosen: 'ja' })).toEqual({ shelter: 'hut' });
  });
});
