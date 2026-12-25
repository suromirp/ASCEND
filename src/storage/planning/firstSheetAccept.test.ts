import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SettingsRepo, ProgramsRepo, MetaRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';
import { REENTRY_TITLE, REENTRY_WHY } from '../../engine/body/reentry';
import { FIRST_SHEET_FAILED_NOTE } from '../../engine/today/adviceFirst';

// "Akkoord" in the sheet applies the calmer start at once, by the same route as the proposal. When it fails halfway
// everything is put back, the advice stays unanswered and the sheet says that nothing changed. Made-up data.

const TODAY = '2026-11-26';
const rows = async () => JSON.stringify([...(await PlannedSessionsRepo.getAll())].sort((a, b) => a.id.localeCompare(b.id)));

describe('Akkoord in the sheet that fails halfway', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-first-sheet' });
    await syncProgramHorizon();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('leaves the planning, the settings and the answers, and the outcome says nothing changed', async () => {
    const week = { from: TODAY, until: '2026-12-02', factor: 0.75 };
    const plan = await computeHorizonPlan({
      title: REENTRY_TITLE, why: 'Rustiger instap na een pauze.', explanation: REENTRY_WHY, trigger: 'reentry_planned',
      settings: { reentryWeeks: [week] },
    });
    const planBefore = await rows();
    const programBefore = JSON.stringify(await ProgramsRepo.getAll());
    const settingsBefore = (await SettingsRepo.get()).reentryWeeks;
    const answersBefore = await MetaRepo.get('adviceResponses');
    let calls = 0;
    const sync: typeof syncProgramHorizon = async () => {
      calls++;
      // The setting and the rows are already written when the planning run fails.
      throw new Error('de ronde faalt');
    };
    const result = await applyHorizonPlanNow(plan, { sync });
    expect(calls).toBe(1);
    expect(result.status).toBe('failed');
    expect(await rows()).toBe(planBefore);
    expect(JSON.stringify(await ProgramsRepo.getAll())).toBe(programBefore);
    expect((await SettingsRepo.get()).reentryWeeks).toEqual(settingsBefore);
    expect(await MetaRepo.get('adviceResponses')).toEqual(answersBefore);
    // The sheet uses the same sentence as the proposal when it does not work.
    expect(FIRST_SHEET_FAILED_NOTE).toBe('Het lukte niet om je planning nu bij te werken. Er is niets aangepast; probeer het zo nog eens.');
  });
});
