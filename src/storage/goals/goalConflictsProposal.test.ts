import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, withAcceptedConflicts, withResolvedConflicts, type HorizonChangeInput } from '../planning/horizonPlan';
import type { TrainingGoal } from '../../models/goals';

// A goal too close to another one is named in the proposal, in plain words. "Toch allebei" is stored on the goal, and
// then the message does not come back. The data is made up.

const TODAY = '2026-10-21';
const base = { why: 'Test.', explanation: 'Test.', trigger: 'goal_created' as const };

function marathon(date: string, over: Partial<TrainingGoal> = {}): TrainingGoal {
  return {
    id: 'goal-test-marathon', name: 'Marathon', status: 'active', targetDate: date, createdAt: TODAY, updatedAt: TODAY,
    requirements: [{ id: 'req-m', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 42.2, unit: 'km' }, discipline: 'running' }],
    kind: 'run_race', details: { variant: 'marathon', distanceKm: 42.2 }, priority: 'top',
    ...over,
  } as TrainingGoal;
}

describe('conflicting goals in the proposal', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-goal-conflicts', stepLimitMs: 120_000 });
    const main = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...main, status: 'active', targetDate: '2027-08-01' } as TrainingGoal);
    await syncProgramHorizon();
  }, 90_000);
  afterEach(() => vi.useRealTimers());

  it('a Top goal just before the trek: the proposal says it in plain words, and nothing changes before Akkoord', async () => {
    const input: HorizonChangeInput = { ...base, title: 'Marathon erbij', goals: [marathon('2027-07-04')] };
    const plan = await computeHorizonPlan(input);
    expect(plan.conflicts).toHaveLength(1);
    expect(plan.conflicts![0]).toMatchObject({ rule: 'TOP-TOP', gapDays: 28 });
    expect(plan.notes).toContain(plan.conflicts![0].message);
    expect(plan.notes).toContain(plan.conflicts![0].suggestion);
    expect(plan.conflicts![0].message).toContain('28 dagen ertussen');
    expect((await TrainingGoalsRepo.getAll()).some((g) => g.id === 'goal-test-marathon')).toBe(false);
  }, 90_000);

  it('a goal well enough before or after it gives no notice', async () => {
    const plan = await computeHorizonPlan({ ...base, title: 'Marathon erbij', goals: [marathon('2027-03-14')] });
    expect(plan.conflicts).toBeUndefined();
  }, 90_000);

  it('"Toch allebei" is saved after Akkoord as date of the other goal, and then the notice does not come back', async () => {
    const input: HorizonChangeInput = { ...base, title: 'Marathon erbij', goals: [marathon('2027-07-04')] };
    const first = await computeHorizonPlan(input);
    const accepted = await withAcceptedConflicts(input, first.conflicts!);
    const plan = await computeHorizonPlan(accepted);
    expect(plan.conflicts).toBeUndefined();
    expect((await applyHorizonPlanNow(plan)).status).toMatch(/applied|unchanged/);

    const stored = await TrainingGoalsRepo.getAll();
    const loser = stored.find((g) => g.id === first.conflicts![0].goalId)!;
    const other = stored.find((g) => g.id === first.conflicts![0].otherGoalId)!;
    expect(loser.conflictAccepted).toEqual([[loser.targetDate, other.targetDate].sort().join('|')]);

    // Proposing the same situation again, with the date unchanged, gives no new message.
    const again = await computeHorizonPlan({ ...base, title: 'Nog eens', goals: [{ ...stored.find((g) => g.id === 'goal-test-marathon')!, name: 'Marathon in de zomer' }] });
    expect(again.conflicts).toBeUndefined();
  }, 90_000);

  it('ASCEND\'s own proposal (one label lower) is the same change with that label, also only after Akkoord', async () => {
    // Recovery 14, a week of training and the taper of the trek fit in 35 days.
    const input: HorizonChangeInput = { ...base, title: 'Marathon erbij', goals: [marathon('2027-06-27')] };
    const first = await computeHorizonPlan(input);
    const resolved = await withResolvedConflicts(input, first.conflicts!);
    const changed = resolved.goals!.find((g) => g.id === first.conflicts![0].goalId)!;
    expect(changed.priority).toBe('voortop');
    const plan = await computeHorizonPlan(resolved);
    expect(plan.conflicts).toBeUndefined();
  }, 90_000);
});
