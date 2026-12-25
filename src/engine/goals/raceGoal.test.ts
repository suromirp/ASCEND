import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { upcomingRaceGoal } from './raceGoal';

const TODAY = '2026-12-22';
const race = (over: Partial<TrainingGoal> = {}) => ({
  id: 'r', name: '10 km', status: 'active', targetDate: '2027-02-28',
  requirements: [{ id: 'q', discipline: 'running', kind: 'distance', target: 10 }],
  ...over,
}) as unknown as TrainingGoal;

describe('upcomingRaceGoal', () => {
  it('names an active running race that is still to come', () => {
    expect(upcomingRaceGoal([race()], TODAY)).toEqual({ name: '10 km', date: '2027-02-28' });
  });

  it('skips a race that is over, a wish, an archived one and a goal that is no race', () => {
    expect(upcomingRaceGoal([
      race({ targetDate: '2026-12-01' }),
      race({ status: 'paused', targetDate: undefined }),
      race({ status: 'archived' }),
      race({ requirements: [] }),
    ], TODAY)).toBeNull();
  });

  it('takes the first one, and a Verkenning only when there is nothing else', () => {
    const trial = race({ id: 'v', name: 'Proefloop', priority: 'verkenning', targetDate: '2027-01-10' });
    const later = race({ id: 'l', name: 'Halve', targetDate: '2027-04-01' });
    expect(upcomingRaceGoal([later, trial, race()], TODAY)?.name).toBe('10 km');
    expect(upcomingRaceGoal([trial], TODAY)?.name).toBe('Proefloop');
  });
});
