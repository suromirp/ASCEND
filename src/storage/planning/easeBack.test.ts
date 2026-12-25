import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import type { RecentPlanChange } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';

// A leg day that a race made a walk, and that you then moved. Made-up profile and dates.

const TODAY = '2026-12-22';
const RACE = '2027-02-28';

async function open(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}
const compute = (input: Partial<HorizonChangeInput>) => computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', ...input } as HorizonChangeInput, { prime: primePlanningRegisters });
async function apply(input: Partial<HorizonChangeInput>) {
  const plan = await compute(input);
  const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  expect(result.status).toBe('applied');
  await open(3);
  return { plan, result };
}
const stored = async (id: string) => (await PlannedSessionsRepo.getAll()).find((s) => s.id === id);
const goal = async () => (await TrainingGoalsRepo.getAll())[0];

/** The plan of a beginner, with the leg day of race week, now a walk, moved to the day before by hand. */
async function movedWalk(): Promise<PlannedSession> {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, beginner: true, daysPerWeek: 5 }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
  void _type; void _date;
  await apply({ trigger: 'goal_created', program: setup.program, goals: setup.goals, settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } });
  const walk = (await PlannedSessionsRepo.getAll()).find((s) => s.raceEase?.templateId === 'tpl_lower_a' && mondayOfWeek(s.scheduledDate) === mondayOfWeek(RACE))!;
  const moved: PlannedSession = { ...walk, scheduledDate: addDays(walk.scheduledDate, -1), movedFromDate: walk.scheduledDate, status: 'moved', lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } };
  await PlannedSessionsRepo.put(moved);
  await open(2);
  expect(await stored(walk.id)).toEqual(moved);
  return moved;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('a leg day a race made a walk, moved by hand', () => {
  for (const [what, change] of [
    ['moves', { targetDate: addDays(RACE, 28) }],
    ['goes', { status: 'archived', targetDate: undefined }],
  ] as [string, Partial<TrainingGoal>][]) {
    it(`is a leg day again when the race ${what}, on your day, and undo gives the walk back`, async () => {
      const moved = await movedWalk();
      const was = await goal();
      const { plan, result } = await apply({ goals: [{ ...was, ...change } as TrainingGoal] });
      expect(plan.proposal.changes.find((c) => c.plannedSessionId === moved.id)).toMatchObject({ templateId: 'tpl_lower_a', reason: expect.stringContaining('weer zoals hij was') });
      const back = (await stored(moved.id))!;
      expect(back).toMatchObject({ templateId: 'tpl_lower_a', scheduledDate: moved.scheduledDate, lock: moved.lock });
      expect(back.raceEase).toBeUndefined();
      if (!('before' in result)) throw new Error(result.status);
      await undoPlanChangeNow({
        id: 'u', trigger: 'goal_changed', title: 'Test', lines: [], why: '', before: result.before, addedIds: result.addedIds,
        goalsBefore: result.restore.goals, createdAt: new Date().toISOString(),
      } as unknown as RecentPlanChange);
      await open(2);
      expect(await stored(moved.id)).toEqual(moved);
    }, 30_000);
  }

  it('stays a walk when the race moves by a day', async () => {
    const moved = await movedWalk();
    await apply({ goals: [{ ...(await goal()), targetDate: addDays(RACE, -1) }] });
    expect(await stored(moved.id)).toEqual(moved);
  }, 30_000);

  const later = async () => ({ goals: [{ ...(await goal()), targetDate: addDays(RACE, 42) }] });
  const lock = { by: 'user' as const, at: `${TODAY}T08:00:00.000Z` };

  it('another name or another goal is no reason, nor is an eased training far from the race', async () => {
    const moved = await movedWalk();
    // As the preparation of a race leaves it, weeks before the race.
    const early = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_lower_a' && s.scheduledDate > addDays(TODAY, 14) && s.scheduledDate < addDays(RACE, -28))!;
    const far: PlannedSession = { ...early, templateId: 'tpl_tempo_run', raceEase: { templateId: 'tpl_hills_descent' }, lock };
    await PlannedSessionsRepo.put(far);
    const was = await goal();
    expect((await compute({ goals: [{ id: 'fit', name: 'Fit', kind: 'fit', status: 'active', requirements: [], createdAt: TODAY, updatedAt: TODAY } as unknown as TrainingGoal] })).input.startItems).toBeUndefined();
    expect((await compute(await later())).input.startItems?.map((i) => i.plannedSessionId)).toEqual([moved.id]);
    expect((await compute({ goals: [{ ...was, name: 'Andere naam' }] })).input.startItems).toBeUndefined();
  }, 30_000);

  it('a length you agreed to later stays', async () => {
    const moved = await movedWalk();
    await PlannedSessionsRepo.put({ ...moved, templateId: 'tpl_long_run', plannedMinutes: 50, raceEase: { templateId: 'tpl_long_run', plannedMinutes: 80 }, lock: { by: 'proposal', at: `${TODAY}T08:00:00.000Z` } });
    const { plan } = await apply({ goals: [{ ...(await goal()), targetDate: addDays(RACE, 56) }] });
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === moved.id)).toMatchObject({ templateId: 'tpl_long_run', plannedMinutes: 50 });
    expect(plan.input.startItems ?? []).toEqual([]);
  }, 30_000);

  it('a kind you chose yourself stays', async () => {
    const moved = await movedWalk();
    const own: PlannedSession = { ...moved, templateId: 'tpl_recovery_run', kindFrom: { templateId: moved.templateId } as never };
    await PlannedSessionsRepo.put(own);
    expect((await compute(await later())).input.startItems).toBeUndefined();
  }, 30_000);

  it('two of them never come back beside each other', async () => {
    const moved = await movedWalk();
    await PlannedSessionsRepo.put({ ...moved, id: 'second', scheduledDate: addDays(moved.scheduledDate, 1) });
    const plan = await compute(await later());
    expect(plan.input.startItems).toHaveLength(1);
    expect(plan.notes.filter((n) => n.includes('zware training of testloop vlakbij'))).toHaveLength(1);
    // Worked out again, as after a conflict: once.
    const again = await compute(plan.input);
    expect([again.input.startItems?.length, again.notes.filter((n) => n.includes('zware training of testloop vlakbij')).length]).toEqual([1, 1]);
  }, 30_000);

  it('is checked against the plan it comes back in, where a test run can be new', async () => {
    let refused = 0;
    for (const offset of [-5, -4, 4]) for (const shift of [28, 35]) {
      await wipeAllData();
      await runBootMigrations({ build: 'test' });
      await primePlanningRegisters();
      const moved = await movedWalk();
      await SettingsRepo.set({ calmStart: undefined, calmLadder: undefined });
      await PlannedSessionsRepo.put({ ...moved, scheduledDate: addDays(RACE, offset), weekStartDate: mondayOfWeek(addDays(RACE, offset)), raceEase: { templateId: 'tpl_lower_a' } });
      const { plan } = await apply({ goals: [{ ...(await goal()), targetDate: addDays(RACE, shift) }] });
      const rows = (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped');
      const legs = rows.find((s) => s.id === moved.id)!;
      if (legs.templateId === 'tpl_lower_a') expect(rows.filter((s) => s.templateId === 'tpl_test_run' && Math.abs(daysBetween(s.scheduledDate, legs.scheduledDate)) < 2), `${offset} ${shift}`).toEqual([]);
      else {
        refused++;
        expect(plan.notes.some((n) => n.includes('testloop vlakbij'))).toBe(true);
      }
    }
    expect(refused).toBeGreaterThan(0);
  }, 60_000);

  it.each(['no_gym', 'no_training'])('stays a walk in a period %s, and the proposal says so', async (kind) => {
    const moved = await movedWalk();
    await SettingsRepo.set({ leavePeriods: [{ id: 'l', kind, startDate: moved.scheduledDate, endDate: moved.scheduledDate, createdAt: TODAY, updatedAt: TODAY } as never] });
    const plan = await compute(await later());
    expect(plan.input.startItems ?? []).toEqual([]);
    expect(plan.notes.some((n) => n.includes('die dag kun je dat niet doen'))).toBe(true);
  }, 30_000);

  it('never changes at an ordinary opening', async () => {
    const moved = await movedWalk();
    await TrainingGoalsRepo.put({ ...(await goal()), status: 'archived', targetDate: undefined });
    await open(3);
    expect(await stored(moved.id)).toEqual(moved);
  }, 30_000);

  it('stays a walk beside another leg day, and the proposal says so', async () => {
    const moved = await movedWalk();
    await PlannedSessionsRepo.put({ id: 'own', templateId: 'tpl_lower_b', scheduledDate: addDays(moved.scheduledDate, 1), weekStartDate: moved.weekStartDate, status: 'planned', order: 9, lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    const { plan } = await apply({ goals: [{ ...(await goal()), status: 'archived', targetDate: undefined }] });
    expect(plan.notes.some((n) => n.includes('komt op') && n.includes('niet terug'))).toBe(true);
    expect(await stored(moved.id)).toEqual(moved);
  }, 30_000);
});
