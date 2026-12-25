// An existing plan with a wish next to a goal with a date does not change silently. The first planning pass records
// that the wish keeps steering (steer); choosing "Wacht op een datum" is a proposal with Akkoord and changes the plan
// then. The data is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, ProgramsRepo, PlannedSessionsRepo, SettingsRepo, SessionTemplatesRepo, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { TrainingGoal } from '../../models/goals';

const TODAY = '2026-10-26';

async function plan(): Promise<string> {
  const from = mondayOfWeek(TODAY);
  const until = addDays(from, 52 * 7 - 1);
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.scheduledDate >= from && s.scheduledDate <= until)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order || a.templateId.localeCompare(b.templateId))
    .map((s) => `${s.scheduledDate} ${s.templateId} ${s.status}`).join('\n');
}

describe('a wish beside a goal with a date in an existing plan', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-wens', seedProgram: true });
    const main = (await TrainingGoalsRepo.getAll())[0];
    // The wish: a trek without a date.
    const { targetDate: _gone, ...rest } = main as TrainingGoal & { targetDate?: string };
    void _gone;
    await TrainingGoalsRepo.put({ ...rest, status: 'paused' } as TrainingGoal);
    const race = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13' }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`).goals[0];
    await TrainingGoalsRepo.put({ ...race, id: 'goal-wens-10k' });
    await SettingsRepo.set({ restDay: 1 });
  });
  afterEach(() => vi.useRealTimers());

  it('the first round already records Stuurt je plan al and leaves the plan', async () => {
    expect((await SettingsRepo.get()).goalWithoutDate).toBeUndefined();
    await syncProgramHorizon();
    expect((await SettingsRepo.get()).goalWithoutDate).toBe('steer');
    const first = await plan();
    await syncProgramHorizon();
    expect(await plan()).toBe(first);
  });

  it('choosing Wacht op een datum is a proposal; after Akkoord the plan changes', async () => {
    await syncProgramHorizon();
    const before = await plan();
    const input: HorizonChangeInput = { title: 'Doel zonder datum', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: { goalWithoutDate: 'wait' } };
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
    await syncProgramHorizon();
    expect((await SettingsRepo.get()).goalWithoutDate).toBe('wait');
    expect(await plan()).not.toBe(before);
    expect((await ProgramsRepo.getAll()).length).toBeGreaterThan(0);
  });
});
