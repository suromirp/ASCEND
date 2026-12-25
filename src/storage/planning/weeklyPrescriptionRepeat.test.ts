// A proposal that does not land may not come back at every opening: the prescription keeps only what the planning
// run leaves in place. Made-up data only, with the demo program, a race and a trek.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// The day changes at midnight in the Netherlands, also when the environment runs in UTC.
vi.stubEnv('TZ', 'Europe/Amsterdam');
import { runBootMigrations } from '../core/bootMigrations';
import { runWeeklyPrescriptionStep, keptByPlanningRound } from './weeklyPrescriptionStep';
import { wipeAllData, syncProgramHorizon, SettingsRepo, TrainingGoalsRepo, PlannedSessionsRepo, PlanChangeProposalsRepo, GoalEngineConfigRepo } from '../core/database';
import { primePlanningRegisters } from '../../state/planningSync';
import { mondayOfWeek } from '../../utils/dates';
import type { PlannedSession } from '../../models/training';
import type { TrainingGoal } from '../../models/goals';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type * as engine from '../../engine/planning/weeklyPrescriptionEngine';

// What the prescription wants at every opening. The rest of the step is real: closed days, the log and the run.
const wanted = vi.hoisted(() => ({ changes: [] as unknown[] }));
vi.mock('../../engine/planning/weeklyPrescriptionEngine', async (original) => {
  const real = await original<typeof engine>();
  return {
    ...real,
    computeWeeklyPrescriptionPlan: (...args: Parameters<typeof real.computeWeeklyPrescriptionPlan>) => {
      const out = real.computeWeeklyPrescriptionPlan(...args);
      return { ...out, proposal: { ...out.proposal, changes: wanted.changes as PlanChangeItem[] } };
    },
  };
});

const req = (id: string, kind: string, amount: number, unit: string, scope: string, discipline?: string) =>
  ({ id, kind, scope, target: { amount, unit }, ...(discipline ? { discipline } : {}) });

async function open(build: string) {
  await runBootMigrations({ build });
  await primePlanningRegisters();
  const sync = await syncProgramHorizon();
  const weekly = await runWeeklyPrescriptionStep();
  // After a change the app reads again and does the run over the result.
  if (weekly.wrote) { await primePlanningRegisters(); await syncProgramHorizon(); }
  return { sync, weekly };
}

const live = (planned: PlannedSession[], date: string) => planned.filter((s) => s.scheduledDate === date && s.status !== 'skipped');
// A Saturday far ahead: with room for a second training the run leaves a recovery run there.
const SATURDAY = '2027-03-06';
const add = (date: string, extra: Partial<PlanChangeItem> = {}): PlanChangeItem => ({
  action: 'add', newSessionDraft: { templateId: 'tpl_recovery_run', scheduledDate: date, weekStartDate: mondayOfWeek(date) }, reason: 'nagemaakt', generatedBy: ['engine/weeklyPrescriptionEngine.ts'], ...extra,
});
const weeklyLog = async () => (await PlanChangeProposalsRepo.getAll()).filter((p) => p.trigger === 'weekly_prescription_computed');

async function state(now: string) {
  vi.setSystemTime(new Date(now));
  wanted.changes = [];
  await wipeAllData();
  await SettingsRepo.set({ marathonRaceType: 'half', marathonTargetDate: '2027-03-27' });
  await runBootMigrations({ seedProgram: true });
  const gr5 = (await TrainingGoalsRepo.getAll()).find((g) => g.id === 'obj_gr5')!;
  await TrainingGoalsRepo.put({
    ...gr5, status: 'active', targetDate: '2027-08-01', execution: 'stages',
    requirements: [req('q1', 'distance', 600, 'km', 'TOTAL_EVENT', 'hiking'), req('q2', 'elevationGain', 30000, 'm', 'TOTAL_EVENT'), req('q4', 'packWeight', 12, 'kg', 'SINGLE_EVENT')] as TrainingGoal['requirements'],
  });
  // Saturday has a budget for a second training.
  const config = await GoalEngineConfigRepo.get();
  await GoalEngineConfigRepo.set({ ...config, availability: { ...config.availability, dailyTimeBudget: { sat: { preferredMinutes: 240, softFlexMinutes: 30 } } } });
  await open('stand');
  await open('stand-2');
}

// A hiking day next to the training that already stands on Saturday.
async function hikeDayNextToSaturday(): Promise<PlanChangeItem> {
  const now = live(await PlannedSessionsRepo.getAll(), SATURDAY);
  return {
    action: 'add', newSessionDraft: { templateId: 'tpl_hike_day_one', scheduledDate: SATURDAY, weekStartDate: mondayOfWeek(SATURDAY) },
    reason: 'Weekprescriptie: Wandeldag 1 van 2 toegevoegd volgens de berekende weekprescriptie.', generatedBy: ['engine/weeklyPrescriptionEngine.ts#computeWeeklyPrescriptionPlan'], coPlacedWithSessionIds: now.map((s) => s.id),
  };
}
async function nothingForThreeOpenings(prefix: string) {
  for (const build of [1, 2, 3]) expect((await open(`${prefix}-${build}`)).weekly.kind).toBe('unchanged');
  expect(live(await PlannedSessionsRepo.getAll(), SATURDAY).some((s) => s.templateId === 'tpl_hike_day_one')).toBe(false);
  expect(await weeklyLog()).toHaveLength(0);
}

describe('a proposal of the week prescription that cannot land does not come, not at every opening either', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    await state('2026-11-12T08:00:00');
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // The phase of that week wants no hiking day, so the run does not keep it next to the run of Saturday. The
  // prescription must then not propose it: no notice and no line in the log.
  it('a Wandeldag beside the Duurloop with strides on Saturday: three openings, no proposal and no line', async () => {
    const saturday = live(await PlannedSessionsRepo.getAll(), SATURDAY)[0];
    await PlannedSessionsRepo.put({ ...saturday, templateId: 'tpl_strides_run' });
    await open('stand-3');
    wanted.changes = [await hikeDayNextToSaturday()];
    await nothingForThreeOpenings('opening');
  });

  it('with Altijd eerst vragen it is not asked either', async () => {
    await SettingsRepo.set({ changeApplyMode: 'always_ask' });
    wanted.changes = [await hikeDayNextToSaturday()];
    await nothingForThreeOpenings('vragen');
  });

  it('a row you pinned yourself on that Saturday stays yours', async () => {
    const saturday = live(await PlannedSessionsRepo.getAll(), SATURDAY)[0];
    await PlannedSessionsRepo.put({ ...saturday, lock: { by: 'user', at: '2026-11-12T08:00:00.000Z' } });
    await open('stand-3');
    wanted.changes = [await hikeDayNextToSaturday()];
    await nothingForThreeOpenings('slot');
    const after = (await PlannedSessionsRepo.getAll()).find((s) => s.id === saturday.id)!;
    expect(after).toMatchObject({ templateId: saturday.templateId, scheduledDate: SATURDAY, lock: { by: 'user' } });
  });

  it('a training the round does leave is asked first, and nothing is written until the answer', async () => {
    wanted.changes = [add(SATURDAY)];
    const before = JSON.stringify(await PlannedSessionsRepo.getAll());
    for (const build of ['opening-1', 'opening-2']) expect((await open(build)).weekly.kind).toBe('ask');
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
    expect(await weeklyLog()).toHaveLength(0);
  });

  it('with Alles zelf it comes once, with a line in the log book', async () => {
    await SettingsRepo.set({ changeApplyMode: 'auto_all' });
    wanted.changes = [add(SATURDAY)];
    expect((await open('opening-1')).weekly.kind).toBe('applied');
    expect(live(await PlannedSessionsRepo.getAll(), SATURDAY).map((s) => s.templateId)).toContain('tpl_recovery_run');
    // The real prescription does not miss it after that and proposes nothing.
    wanted.changes = [];
    expect((await open('opening-2')).weekly.kind).toBe('unchanged');
    expect(await weeklyLog()).toHaveLength(1);
  });

  it('a vacation or trek on that day: the proposal does not come', async () => {
    for (const kind of ['no_training', 'trek'] as const) {
      await SettingsRepo.set({ leavePeriods: [{ id: 'lv_nagemaakt', kind, startDate: SATURDAY, endDate: SATURDAY }] });
      wanted.changes = [add(SATURDAY)];
      expect((await open(`opening-${kind}`)).weekly.kind).toBe('unchanged');
    }
    expect(await weeklyLog()).toHaveLength(0);
  });

  // The real run reads the log and brings back a test run that the prescription removed
  // (`revivePrescriptionRemovedTests` in `raceBlock.ts`). So the trial run must already count the proposal in.
  it('a test run that the prescription would remove comes back: the removal and its replacement drop out', async () => {
    // A test run that the planning placed itself, far enough ahead.
    const planned = await PlannedSessionsRepo.getAll();
    const test = planned.filter((s) => s.templateId === 'tpl_test_run' && s.status === 'planned' && !s.lock && s.scheduledDate >= '2026-11-26').sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
    expect(test).toBeDefined();
    const source = ['engine/weeklyPrescriptionEngine.ts#computeWeeklyPrescriptionPlan'];
    const remove: PlanChangeItem = { action: 'remove', plannedSessionId: test.id, fromDate: test.scheduledDate, toDate: test.scheduledDate, reason: 'nagemaakt', generatedBy: source };
    const swapIn = add(test.scheduledDate, { replacesSessionId: test.id, generatedBy: source });
    const proposal: PlanChangeProposal = { id: 'p_nagemaakt', trigger: 'weekly_prescription_computed', issue: 'Weekplan bijgewerkt', changes: [remove, swapIn], alternatives: [], consequences: '', explanation: '', createdAt: '2026-11-12T08:00:00.000Z' };
    // Without the proposal in the log the trial run does not see the test come back.
    expect(await keptByPlanningRound([remove, swapIn], planned)).toContainEqual(remove);
    // With the proposal in it the test is back, so there is no removal and no training in its place.
    expect(await keptByPlanningRound([remove, swapIn], planned, proposal)).toEqual([]);
  });
});

describe('boundaries in Europe/Amsterdam', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('midnight on a week and month boundary: the opening after twelve proposes nothing either', async () => {
    // A Sunday right before midnight, and then the Monday and the Tuesday after it.
    await state('2026-11-29T23:50:00');
    wanted.changes = [await hikeDayNextToSaturday()];
    expect((await open('voor-middernacht')).weekly.kind).toBe('unchanged');
    vi.setSystemTime(new Date('2026-11-30T00:10:00'));
    expect((await open('na-middernacht')).weekly.kind).toBe('unchanged');
    vi.setSystemTime(new Date('2026-12-01T00:10:00'));
    expect((await open('nieuwe-maand')).weekly.kind).toBe('unchanged');
    expect(await weeklyLog()).toHaveLength(0);
  });

  it('the day itself: an addition today or in this week does not come by itself, it is asked first', async () => {
    await state('2026-11-12T08:00:00');
    wanted.changes = [add('2026-11-12')];
    const today = (await open('vandaag')).weekly;
    expect(today.kind).toBe('ask');
    expect(await weeklyLog()).toHaveLength(0);
    expect(live(await PlannedSessionsRepo.getAll(), '2026-11-12').some((s) => s.templateId === 'tpl_recovery_run')).toBe(false);
  });
});
