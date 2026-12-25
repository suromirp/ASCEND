import { describe, it, expect } from 'vitest';
import { afterMainGoalChange, planEndDay, programAnchorDate } from './programLayout';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { GoalMilestone, TrainingGoal } from '../../models/goals';

// The plan must also end at the goal during and after the trip, so no ordinary weeks appear there.

const gr5: TrainingGoal = {
  id: 'g', name: 'GR5', createdAt: '', updatedAt: '', status: 'active', targetDate: '2027-08-01',
  requirements: [{ id: 'e', kind: 'eventDays', scope: 'TOTAL_EVENT', target: { amount: 30, unit: 'days' } }],
};
const ladder = [{ id: 'm', goalId: 'g', order: 1, title: 'x', requirement: { kind: 'manual' } }] as unknown as GoalMilestone[];

describe('planEndDay: the plan ends on the day of your main goal', () => {
  it('before the goal it is the goal date, like the countdown', () => {
    expect(planEndDay([gr5], ladder, '2027-03-01')).toBe('2027-08-01');
    expect(programAnchorDate([gr5], ladder, '2027-03-01')).toBe('2027-08-01');
  });
  it('during and after the trek it stays the goal date (advice: plan nothing more)', () => {
    expect(planEndDay([gr5], ladder, '2027-08-02')).toBe('2027-08-01');
    expect(planEndDay([gr5], ladder, '2027-09-15')).toBe('2027-08-01');
  });
  it('with maintenance weeks: nothing during the trek, then planning again without a goal', () => {
    expect(planEndDay([gr5], ladder, '2027-08-30', 'maintain')).toBe('2027-08-01');
    expect(planEndDay([gr5], ladder, '2027-09-15', 'maintain')).toBeUndefined();
  });
  it('a goal you marked as achieved is no longer an end', () => {
    expect(planEndDay([{ ...gr5, status: 'completed' }], ladder, '2027-09-15')).toBeUndefined();
  });
});

describe('changing "Na je hoofddoel": a proposal when the goal is already past', () => {
  const session = (id: string, date: string, status: PlannedSession['status'] = 'planned'): PlannedSession => ({ id, templateId: 'tpl_easy_run', scheduledDate: date, weekStartDate: date, status, order: 0 });
  const planned = [session('a', '2027-09-10'), session('b', '2027-09-20'), session('c', '2027-09-21'), session('d', '2027-09-22', 'skipped')];
  const logs = [{ id: 'l', plannedSessionId: 'c' }] as unknown as SessionLog[];

  it('before and during the goal: immediately, nothing changes in the planning now', () => {
    expect(afterMainGoalChange([gr5], ladder, '2027-03-01', planned, logs, 'stop', 'maintain').proposal).toBe(false);
    expect(afterMainGoalChange([gr5], ladder, '2027-08-15', planned, logs, 'maintain', 'stop').proposal).toBe(false);
  });

  it('past, to maintenance weeks: a proposal', () => {
    const r = afterMainGoalChange([gr5], ladder, '2027-09-15', planned, logs, 'stop', 'maintain');
    expect(r.proposal).toBe(true);
    expect(r.lines.join(' ')).toContain('onderhoudsweken');
  });

  it('past, to plan nothing more: a proposal that counts what goes away (open, from today)', () => {
    const r = afterMainGoalChange([gr5], ladder, '2027-09-15', planned, logs, 'maintain', 'stop');
    expect(r.proposal).toBe(true);
    expect(r.lines.join(' ')).toContain('1 geplande training');
  });

  it('past, but nothing is open any more: immediately', () => {
    expect(afterMainGoalChange([gr5], ladder, '2027-09-25', planned, logs, 'maintain', 'stop').proposal).toBe(false);
  });

  it('the same choice: nothing', () => {
    expect(afterMainGoalChange([gr5], ladder, '2027-09-15', planned, logs, 'stop', 'stop').proposal).toBe(false);
  });
});

// A closed main goal is no end day any more: the plan ends the day after the recovery, and a direction chosen after
// the closing lifts that.
describe('planEndDay after a closure', () => {
  const closed = (next: 'stop' | 'goal' | 'direction' | 'later'): TrainingGoal => ({
    ...gr5, status: 'completed',
    closing: { outcome: 'done', closedAt: '2027-08-02T08:00:00.000Z', next, recovery: { from: '2027-08-02', noHardUntil: '2027-08-04', until: '2027-08-08' } },
  });
  it('Niets plannen and Nieuw doel: the plan ends the day after recovery', () => {
    expect(planEndDay([closed('stop')], ladder, '2027-08-03')).toBe('2027-08-09');
    expect(planEndDay([closed('goal')], ladder, '2027-08-03')).toBe('2027-08-09');
  });
  it('Fit blijven: no end, the direction keeps planning', () => {
    expect(planEndDay([closed('direction')], ladder, '2027-08-03')).toBeUndefined();
    expect(planEndDay([closed('stop')], ladder, '2027-08-03', 'stop', { directionStart: '2027-08-09' })).toBeUndefined();
  });
  it('a new active goal takes over', () => {
    const next: TrainingGoal = { ...gr5, id: 'n', status: 'active', targetDate: '2027-10-10' };
    expect(planEndDay([closed('stop'), next], [{ ...ladder[0], goalId: 'n' }], '2027-08-03')).toBe('2027-10-10');
  });
});
