import { describe, it, expect } from 'vitest';
import { effectivePriority, goalDetailsOf, goalKindOf, goalRecoveryDays, goalTaperDays, raceKmOn } from './goalLabels';
import type { TrainingGoal } from '../../models/goals';

const run = (km: number, over: Partial<TrainingGoal> = {}): TrainingGoal => ({
  id: 'race', name: 'Wedstrijd', status: 'active', targetDate: '2027-03-13', createdAt: '', updatedAt: '',
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: km, unit: 'km' }, discipline: 'running' }],
  ...over,
}) as TrainingGoal;

describe('the label the planning reads', () => {
  it('the main goal is always top; an own label wins over the old role', () => {
    expect(effectivePriority(run(10), 'race')).toBe('top');
    expect(effectivePriority(run(10, { priority: 'verkenning', planRole: 'secondary' }), undefined)).toBe('verkenning');
    expect(effectivePriority(run(10, { priority: 'top' }), 'ander')).toBe('top');
  });

  it('without label it falls back to the old role: a race is voortop, only following is verkenning', () => {
    expect(effectivePriority(run(10), 'gr5')).toBe('voortop');
    expect(effectivePriority(run(10, { planRole: 'track' }), 'gr5')).toBe('verkenning');
    expect(effectivePriority(run(10, { planRole: 'secondary' }), 'gr5')).toBe('voortop');
  });

  it('a broken label does not count', () => {
    expect(effectivePriority(run(10, { priority: 'heel belangrijk' as never }), 'gr5')).toBe('voortop');
  });
});

describe('kind, taper and recovery of a goal', () => {
  it('a running race without kind is run_race, with the distance from the demands', () => {
    expect(goalKindOf(run(10))).toBe('run_race');
    expect(goalDetailsOf(run(10))).toMatchObject({ distanceKm: 10, variant: '10k' });
    expect(goalDetailsOf(run(42.2)).variant).toBe('marathon');
  });

  it('the taper follows the kind and the label, and the own shorter taper only wins when it is shorter', () => {
    expect(goalTaperDays(run(10), 'voortop')).toBe(4);
    expect(goalTaperDays(run(10), 'top')).toBe(8);
    expect(goalTaperDays(run(10), 'verkenning')).toBe(0);
    expect(goalTaperDays(run(10, { taperDays: 3 }), 'voortop')).toBe(3);
    expect(goalTaperDays(run(10, { taperDays: 9 }), 'voortop')).toBe(4);
  });

  it('the recovery follows the distance and never the label', () => {
    expect(goalRecoveryDays(run(10))).toBe(4);
    expect(goalRecoveryDays(run(42.2))).toBe(14);
    expect(goalRecoveryDays(run(42.2, { priority: 'verkenning' }))).toBe(14);
    expect(goalRecoveryDays({ ...run(10), requirements: [], kind: undefined } as TrainingGoal)).toBe(0);
  });
});

describe('the distance of the race on a day', () => {
  const ten = run(10, { kind: 'run_race' } as Partial<TrainingGoal>);
  const half = run(21.1, { id: 'half', kind: 'run_race', targetDate: '2027-05-08' } as Partial<TrainingGoal>);
  it('is that of the race goal on that day, or of the one within a week of it', () => {
    expect(raceKmOn([half, ten], '2027-03-13')).toBe(10);
    expect(raceKmOn([half, ten], '2027-05-08')).toBe(21.1);
    // The race moved a day and the goal date did not: still the 10 km, never the half of May.
    expect(raceKmOn([half, ten], '2027-03-14')).toBe(10);
    expect(raceKmOn([half, ten], '2027-03-08')).toBe(10);
  });
  it('a practice race weeks before a goal gets no distance from it', () => {
    expect(raceKmOn([half, ten], '2027-02-01')).toBeUndefined();
    expect(raceKmOn([half, ten], '2027-04-01')).toBeUndefined();
  });
  it('is absent after the last race, without a race goal, and for a paused or archived one', () => {
    expect(raceKmOn([ten], '2027-06-01')).toBeUndefined();
    expect(raceKmOn([], '2027-03-13')).toBeUndefined();
    expect(raceKmOn([{ ...ten, status: 'paused' } as TrainingGoal], '2027-03-13')).toBeUndefined();
    expect(raceKmOn([{ ...ten, status: 'archived' } as TrainingGoal], '2027-03-13')).toBeUndefined();
  });
});
