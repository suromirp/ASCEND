import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SettingsRepo, SessionTemplatesRepo, ProgramsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, horizonLogWorthy, type HorizonChangeInput } from '../planning/horizonPlan';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { primePlanningRegisters } from '../../state/planningSync';
import { resolveEffectiveFullDuration, setDurationAdjustments } from '../../engine/planning/substitutions';
import { addDays } from '../../utils/dates';

// Easing in after a break through the real planning round, with made-up data.
const TODAY = '2026-10-21';

describe('gentler return as a proposal of the planning round', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-reentry', stepLimitMs: 120_000 });
  });
  afterEach(() => { vi.useRealTimers(); setDurationAdjustments([]); });

  it('only lengths: the proposal names them, no row changes, Akkoord saves the week', async () => {
    await syncProgramHorizon();
    const before = JSON.stringify(await PlannedSessionsRepo.getAll());
    const week = { from: TODAY, until: addDays(TODAY, 6), factor: 0.5 };
    const input: HorizonChangeInput = { title: 'Rustiger instap', why: 'Test.', explanation: 'Test.', trigger: 'reentry_planned', settings: { reentryWeeks: [week] } };
    const plan = await computeHorizonPlan(input);
    expect(plan.lengths.length).toBeGreaterThan(0);
    expect(plan.proposal.changes).toEqual([]);
    // The heading says what changes, not that the planning does not need to change.
    expect(plan.proposal.consequences).toBe(`${plan.lengths.length} trainingen krijgen een andere lengte. Wat je al deed en wat je zelf vastzette blijft staan.`);
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
    expect((await SettingsRepo.get()).reentryWeeks).toBeUndefined();
    const result = await applyHorizonPlanNow(plan);
    expect(result.status).toMatch(/applied|unchanged/);
    expect((await SettingsRepo.get()).reentryWeeks).toEqual([week]);
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
    // The registers that Week and Vandaag read (refresh sets them with the same step): shorter during the reentry,
    // and the normal duration again after restoring in the settings, without reloading.
    const templates = await SessionTemplatesRepo.getAll();
    const run = (await PlannedSessionsRepo.getAll()).find((s) => s.scheduledDate > TODAY && s.scheduledDate <= week.until && s.status !== 'skipped' && templates.find((t) => t.id === s.templateId)?.type === 'cardio')!;
    const tpl = templates.find((t) => t.id === run.templateId)!;
    const program = (await ProgramsRepo.getAll())[0];
    await primePlanningRegisters();
    const eased = resolveEffectiveFullDuration(tpl, run.scheduledDate, program);
    await SettingsRepo.set({ reentryWeeks: [] });
    await primePlanningRegisters();
    const plain = resolveEffectiveFullDuration(tpl, run.scheduledDate, program);
    expect(eased).toBeLessThan(plain);
    await SettingsRepo.set({ reentryWeeks: [week] });
    if (result.status === 'failed' || result.status === 'stale') throw new Error(result.status);
    // Only lengths: still in the log of changes.
    expect(horizonLogWorthy(plan, result)).toBe(true);
    expect(horizonLogWorthy({ lengths: [] }, { status: 'unchanged', restore: {} })).toBe(false);
    // Ongedaan maken restores the settings: no reentry any more.
    await undoPlanChangeNow({ id: plan.proposal.id, trigger: 'reentry_planned', title: 'Rustiger instap', lines: [], why: '', before: result.before, addedIds: result.addedIds, settingsBefore: result.restore.settings, createdAt: new Date().toISOString() });
    expect((await SettingsRepo.get()).reentryWeeks).toBeUndefined();
  });
});
