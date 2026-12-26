import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, GoalEngineConfigRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { computeScheduleFit } from '../../engine/planning/scheduleFit';
import type { PlannedSession } from '../../models/training';
import type { DailyTimeBudget, Weekday } from '../../models/goalEngineConfig';

// Your training time per day and two trainings a day are read by every planning run. So they are stored with Akkoord
// only, together with everything that run then moves.

const TODAY = '2026-10-21';
const rowsOf = (list: PlannedSession[]) => JSON.stringify([...list].sort((a, b) => a.id.localeCompare(b.id)));
const rows = async () => rowsOf(await PlannedSessionsRepo.getAll());

async function pairingOff(): Promise<HorizonChangeInput> {
  const { strategy, availability } = await GoalEngineConfigRepo.get();
  const fit = computeScheduleFit({
    plannedSessions: await PlannedSessionsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(), sessionLogs: [], program: (await ProgramsRepo.getAll())[0],
    dailyTimeBudget: availability.dailyTimeBudget, sameDayPairingPreference: 'never', asOf: TODAY, settingLabel: 'Twee trainingen per dag', restDay: 1,
  }).proposal;
  return {
    title: 'Twee trainingen per dag', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed',
    engineConfig: { strategy: { ...strategy, sameDayPairingPreference: 'never' } }, ...(fit.changes.length > 0 ? { startItems: fit.changes } : {}),
  };
}

describe('training time and two trainings a day as a proposal with Akkoord', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-setting-config', stepLimitMs: 120_000 });
    const g = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...g, status: 'active', targetDate: '2027-04-01' });
    for (let i = 0; i < 3; i++) await syncProgramHorizon();
    // An upper body training beside an easy run, two weeks ahead: allowed, until you want one training a day.
    const all = await PlannedSessionsRepo.getAll();
    const inWeek = (id: string) => all.find((s) => s.templateId === id && s.weekStartDate === '2026-11-02' && s.status !== 'skipped')!;
    await PlannedSessionsRepo.put({ ...inWeek('tpl_upper_a'), scheduledDate: inWeek('tpl_easy_run').scheduledDate });
    for (let i = 0; i < 3; i++) await syncProgramHorizon();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('stores nothing before Akkoord, and the proposal is all that changes: the next opening moves nothing more', async () => {
    const before = await rows();
    const config = JSON.stringify((await GoalEngineConfigRepo.get()).strategy);
    const plan = await computeHorizonPlan(await pairingOff());
    expect(plan.proposal.changes.length).toBeGreaterThan(0);
    expect(await rows()).toBe(before);
    expect(JSON.stringify((await GoalEngineConfigRepo.get()).strategy)).toBe(config);

    const result = await applyHorizonPlanNow(plan);
    expect(result.status).toBe('applied');
    expect((await GoalEngineConfigRepo.get()).strategy.sameDayPairingPreference).toBe('never');
    const after = await rows();
    await syncProgramHorizon();
    expect(await rows()).toBe(after);
  }, 60_000);

  it('one minute-limit for a day goes through the preview, and the run reads it', async () => {
    const { availability } = await GoalEngineConfigRepo.get();
    const day = (m: number): DailyTimeBudget => ({ preferredMinutes: m, softFlexMinutes: 15 });
    const tight = Object.fromEntries((['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as Weekday[]).map((d) => [d, day(60)]));
    const plan = await computeHorizonPlan({ title: 'Trainingstijd per dag', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', engineConfig: { availability: { ...availability, dailyTimeBudget: tight } } });
    expect((await GoalEngineConfigRepo.get()).availability).toEqual(availability);
    const result = await applyHorizonPlanNow(plan);
    expect(['applied', 'unchanged']).toContain(result.status);
    const after = await rows();
    await syncProgramHorizon();
    expect(await rows()).toBe(after);
  }, 60_000);

  it('a training you put beside another yourself stays, the other one gives way', async () => {
    const all = await PlannedSessionsRepo.getAll();
    const upper = all.find((s) => s.templateId === 'tpl_upper_a' && s.weekStartDate === '2026-11-02')!;
    await PlannedSessionsRepo.put({ ...upper, lock: { by: 'user', at: '2026-10-21T08:00:00.000Z' } });
    const plan = await computeHorizonPlan(await pairingOff());
    expect(plan.proposal.changes.some((c) => c.plannedSessionId === upper.id)).toBe(false);
    expect(plan.proposal.changes.length).toBeGreaterThan(0);
  }, 60_000);

  it('undo puts the plan and the setting back', async () => {
    const before = await rows();
    const was = (await GoalEngineConfigRepo.get()).strategy;
    const plan = await computeHorizonPlan(await pairingOff());
    const result = await applyHorizonPlanNow(plan);
    if (!('before' in result)) throw new Error(result.status);
    expect(result.restore.config).toEqual({ strategy: was });
    await undoPlanChangeNow({
      id: plan.proposal.id, trigger: plan.proposal.trigger, title: '', lines: [], why: '', before: result.before, addedIds: result.addedIds,
      configBefore: result.restore.config, createdAt: new Date().toISOString(),
    });
    expect(await rows()).toBe(before);
    expect((await GoalEngineConfigRepo.get()).strategy).toEqual(was);
  }, 60_000);

  it('a run that fails puts the setting back too', async () => {
    const was = (await GoalEngineConfigRepo.get()).strategy;
    const before = await rows();
    const plan = await computeHorizonPlan(await pairingOff());
    const result = await applyHorizonPlanNow(plan, { sync: () => Promise.reject(new Error('stuk')) });
    expect(result.status).toBe('failed');
    expect(await rows()).toBe(before);
    expect((await GoalEngineConfigRepo.get()).strategy).toEqual(was);
  }, 60_000);
});
