import { describe, expect, it } from 'vitest';
import { GENERIC_GOAL_EXPLANATION, goalCreatedExplanation } from './raceGoalText';
import type { GoalMilestone, TrainingGoal } from '../../models/goals';

const race = {
  id: 'race', name: 'Wedstrijd', status: 'active', targetDate: '2027-03-06', createdAt: '', updatedAt: '',
  requirements: [{ id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }],
} as TrainingGoal;

describe('help with a new race', () => {
  it('tells the truth for a race without ladder', () => {
    const text = goalCreatedExplanation(race, [], [], '2026-12-02');
    expect(text).toContain('Je plan loopt door en de indeling van je plan blijft gelijk');
    expect(text).toContain('wedstrijdblok van acht weken begint op');
    expect(text).toContain('4 jan');
    expect(text).toContain('Testlopen staan 9 en 4 weken');
    expect(text).toContain('Aanloop naar je wedstrijd');
    expect(text).not.toContain('bepaalt de fasen van je planning');
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });

  it('a goal with ladder and another kind of goal keep the fixed text', () => {
    expect(goalCreatedExplanation(race, [], [{ goalId: 'race' }] as unknown as GoalMilestone[], '2026-12-02')).toBe(GENERIC_GOAL_EXPLANATION);
    expect(goalCreatedExplanation({ ...race, requirements: [] }, [], [], '2026-12-02')).toBe(GENERIC_GOAL_EXPLANATION);
  });

  it('says running since when the block has already started', () => {
    expect(goalCreatedExplanation(race, [], [], '2026-12-02')).toContain('weken begint op');
    const late = goalCreatedExplanation({ ...race, targetDate: '2027-01-16' }, [], [], '2026-12-02');
    expect(late).toContain('loopt sinds');
    expect(late).not.toContain('begint op');
  });

  it('says that a trail run, a bike goal and a triathlon get no build-up', () => {
    for (const kind of ['trail', 'bike', 'triathlon'] as const) {
      const goal = { ...race, kind, requirements: [] };
      expect(goalCreatedExplanation(goal, [], [], '2026-12-02')).toMatch(/^ASCEND maakt nog geen opbouw naar een .* Je gewone trainingen lopen door/);
      expect(goalCreatedExplanation(goal, [], [], '2026-12-02', undefined, true)).not.toContain('gewone trainingen');
    }
  });

  it('promises no run-up when the block is about to start', () => {
    const text = goalCreatedExplanation({ ...race, targetDate: '2027-01-16' }, [], [], '2026-12-02');
    expect(text).not.toContain('Aanloop naar je wedstrijd');
  });
});

describe('help with a new race for somebody who builds up', () => {
  const ladder = (start: string) => ({ start, races: [{ date: '2027-03-06', minutes: 60, taper: true }] });

  it('does not promise the block of eight weeks while the build-up holds it', () => {
    const text = goalCreatedExplanation(race, [], [], '2026-12-02', ladder('2026-11-30'));
    expect(text).not.toContain('acht weken');
    expect(text).not.toContain('Aanloop naar je wedstrijd');
    expect(text).toContain('rustig');
  });

  it('keeps the block for a build-up that is long over', () => {
    expect(goalCreatedExplanation(race, [], [], '2026-12-02', ladder('2025-12-22'))).toContain('wedstrijdblok van acht weken begint op');
  });

  it('says since when once the later block runs, and names no run-up or test run', () => {
    const later = { ...race, targetDate: '2027-04-11' };
    const text = goalCreatedExplanation(later, [], [], '2027-03-24', { start: '2026-12-07', races: [{ date: '2027-04-11', minutes: 60, taper: true }] });
    expect(text).toContain('loopt sinds');
    expect(text).not.toContain('Testlopen');
    expect(text).not.toContain('Aanloop naar je wedstrijd');
  });
});
