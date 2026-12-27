import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, SessionTemplatesRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { planWeekReplan } from '../week/weekReplan';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';

// A 5 km test in a week whose first run comes a day or two after the long run: the hard run of that week is the test.
// Made-up profile and dates.

const TODAY = '2027-01-04';
const RACE = '2027-03-28';
const TEST = 'tpl_test_run';
const HILLS = ['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_intervals'];

async function open(times = 3): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}
async function apply(input: Partial<HorizonChangeInput>) {
  const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', ...input } as HorizonChangeInput, { prime: primePlanningRegisters });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  await open();
}
async function start(answers: Partial<StartAnswers>): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, beginner: false, running: 'short', ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  await apply({ trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: setup.settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } });
}
const rows = async () => (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped');
const testRow = async () => (await rows()).filter((s) => s.templateId === TEST).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
const shape = async () => (await rows()).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('a test in a week with a run right after the long run', () => {
  it('stands on the day of the hard run, stays there with the preparation, and is that run again without the race', async () => {
    await start({ allowedDays: [2, 5, 7], daysPerWeek: 3, strength: false });
    const test = await testRow();
    const day = mondayOfWeek(test.scheduledDate);
    expect(test).toMatchObject({ scheduledDate: addDays(day, 4), blockQuiet: true });
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await apply({ trigger: 'availability_changed', settings: { raceLeadIn: { goalId: goal.id, raceDate: RACE, from: TODAY, choice: 'opbouw', km: 10 } } as HorizonChangeInput['settings'] });
    expect(await testRow()).toMatchObject({ id: test.id, scheduledDate: test.scheduledDate });
    const prepared = await shape();
    await open();
    expect(await shape()).toEqual(prepared);
    await apply({ goals: [{ ...goal, status: 'archived' }] });
    expect(HILLS).toContain((await rows()).find((s) => s.id === test.id)?.templateId);
  }, 60_000);

  it('planning that week again does not bring it back to right after the long run', async () => {
    await start({ allowedDays: [1, 2, 3, 5, 7], daysPerWeek: 5 });
    const test = await testRow();
    const monday = mondayOfWeek(test.scheduledDate);
    expect(test.scheduledDate).toBe(addDays(monday, 4));
    vi.setSystemTime(new Date(`${monday}T08:00:00`));
    await open();
    const plan = await planWeekReplan(monday);
    expect(plan?.testMove).toBeUndefined();
    expect(plan?.after.find((s) => s.id === test.id)?.scheduledDate).toBe(test.scheduledDate);
  }, 60_000);
});
