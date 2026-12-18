import { describe, expect, it } from 'vitest';
import { GENERIC_GOAL_EXPLANATION, goalCreatedExplanation } from './raceGoalText';
import type { GoalMilestone, TrainingGoal } from '../models/goals';

const race = {
  id: 'race', name: 'Wedstrijd', status: 'active', targetDate: '2027-03-20', createdAt: '', updatedAt: '',
  requirements: [{ id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }],
} as TrainingGoal;

describe('uitleg bij een nieuwe wedstrijd', () => {
  it('zegt de waarheid voor een wedstrijd zonder ladder', () => {
    const text = goalCreatedExplanation(race, [], [], '2026-12-16');
    expect(text).toContain('Je plan loopt door en de indeling van je plan blijft gelijk');
    expect(text).toContain('wedstrijdblok van acht weken begint op');
    expect(text).toContain('18 jan');
    expect(text).toContain('Testlopen staan 9 en 4 weken');
    expect(text).toContain('Aanloop naar je wedstrijd');
    expect(text).not.toContain('bepaalt de fasen van je planning');
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });

  it('een doel met ladder en een ander soort doel houden de vaste tekst', () => {
    expect(goalCreatedExplanation(race, [], [{ goalId: 'race' }] as unknown as GoalMilestone[], '2026-12-16')).toBe(GENERIC_GOAL_EXPLANATION);
    expect(goalCreatedExplanation({ ...race, requirements: [] }, [], [], '2026-12-16')).toBe(GENERIC_GOAL_EXPLANATION);
  });

  it('zegt loopt sinds als het blok al begonnen is', () => {
    expect(goalCreatedExplanation(race, [], [], '2026-12-16')).toContain('weken begint op');
    const late = goalCreatedExplanation({ ...race, targetDate: '2027-01-30' }, [], [], '2026-12-16');
    expect(late).toContain('loopt sinds');
    expect(late).not.toContain('begint op');
  });

  it('belooft geen aanloop als het blok al bijna begint', () => {
    const text = goalCreatedExplanation({ ...race, targetDate: '2027-01-30' }, [], [], '2026-12-16');
    expect(text).not.toContain('Aanloop naar je wedstrijd');
  });
});
