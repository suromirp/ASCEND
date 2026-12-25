import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SessionLogsRepo, SettingsRepo, ProgramsRepo, GoalEngineConfigRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';
import { runWeeklyPrescriptionStep } from '../planning/weeklyPrescriptionStep';
import { computeSportDisableProposal, computeSportEnableProposal } from '../../engine/planning/scheduleFit';
import { isStrengthTemplate, STRENGTH_OFF_WARNING } from '../../engine/forge/program/strengthTraining';
import { DEFAULT_ENABLED_SPORTS, weeklyPatternTemplates } from '../../engine/history/sports';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays } from '../../utils/dates';

// Strength may go off, and the planning changes only through a proposal. This runs the real planning round.

const TODAY = '2026-11-16';
const UNTIL = addDays(TODAY, 27);

async function openStrength(): Promise<string[]> {
  const templates = await SessionTemplatesRepo.getAll();
  const logged = new Set((await SessionLogsRepo.getAll()).map((l) => l.plannedSessionId));
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.scheduledDate >= TODAY && s.scheduledDate <= UNTIL && s.status !== 'skipped' && !logged.has(s.id))
    .filter((s) => { const t = templates.find((x) => x.id === s.templateId); return !!t && isStrengthTemplate(t); })
    .map((s) => `${s.scheduledDate} ${s.templateId}`);
}

async function strengthInput(on: boolean) {
  const [planned, templates, logs, settings, programs, config] = await Promise.all([
    PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SessionLogsRepo.getAll(), SettingsRepo.get(), ProgramsRepo.getAll(), GoalEngineConfigRepo.get(),
  ]);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const items = on
    ? computeSportEnableProposal(
        weeklyPatternTemplates(templates, { ...settings, enabledSports: { ...DEFAULT_ENABLED_SPORTS, ...settings.enabledSports }, strengthTraining: undefined }).filter(isStrengthTemplate),
        'Krachttraining', planned, templates, programs[0], config.availability.dailyTimeBudget, 'automatic', TODAY,
      ).proposal.changes
    : computeSportDisableProposal((s) => { const t = byId.get(s.templateId); return !!t && isStrengthTemplate(t); }, 'Krachttraining', planned, logs, TODAY).changes;
  return {
    title: on ? 'Krachttraining weer aangezet' : 'Krachttraining uitgezet', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed' as const,
    settings: { strengthTraining: on ? undefined : (false as const) }, startItems: items, ...(on ? {} : { notes: [STRENGTH_OFF_WARNING] }),
  };
}

describe('strength training off and on again', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-strength-off', seedProgram: true });
    await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  it('off: first a proposal with the warning, only after Akkoord no more strength training', async () => {
    const strengthBefore = await openStrength();
    expect(strengthBefore.length).toBeGreaterThan(0);
    const stored = JSON.stringify(await PlannedSessionsRepo.getAll());
    const plan = await computeHorizonPlan(await strengthInput(false), { prime: primePlanningRegisters });
    expect(plan.notes).toContain(STRENGTH_OFF_WARNING);
    expect(plan.proposal.changes.filter((c) => c.action === 'remove').length).toBeGreaterThanOrEqual(strengthBefore.length);
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(stored);
    expect((await SettingsRepo.get()).strengthTraining).toBeUndefined();

    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    expect((await SettingsRepo.get()).strengthTraining).toBe(false);
    expect(await openStrength()).toEqual([]);
    // A new opening and the weekly prescription do not bring it back.
    await syncProgramHorizon();
    await runWeeklyPrescriptionStep(TODAY);
    await syncProgramHorizon();
    expect(await openStrength()).toEqual([]);
    // The runs of the week stay.
    const templates = await SessionTemplatesRepo.getAll();
    const runs = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= TODAY && s.scheduledDate <= addDays(TODAY, 6) && s.status !== 'skipped' && templates.find((t) => t.id === s.templateId)?.type !== 'strength');
    expect(runs.length).toBeGreaterThan(0);
  });

  it('on again: the strength trainings come back, also only after Akkoord', async () => {
    const strengthBefore = await openStrength();
    await applyHorizonPlanNow(await computeHorizonPlan(await strengthInput(false), { prime: primePlanningRegisters }), { prime: primePlanningRegisters });
    expect(await openStrength()).toEqual([]);
    const plan = await computeHorizonPlan(await strengthInput(true), { prime: primePlanningRegisters });
    expect(await openStrength()).toEqual([]);
    expect(plan.proposal.changes.some((c) => c.action === 'add')).toBe(true);
    await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    expect((await SettingsRepo.get()).strengthTraining).toBeUndefined();
    const back = await openStrength();
    expect(back.length).toBeGreaterThan(0);
    expect(new Set(back.map((x) => x.split(' ')[1]))).toEqual(new Set(strengthBefore.map((x) => x.split(' ')[1])));
  });
});
