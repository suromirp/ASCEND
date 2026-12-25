import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, PlannedSessionsRepo, SettingsRepo, ProgramsRepo, SessionTemplatesRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { resetPatch } from '../../engine/settings/settingsDiff';
import { primePlanningRegisters } from '../../state/planningSync';
import { resolveEffectiveFullDuration } from '../../engine/planning/substitutions';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';

// Going back to the advice may shorten the runs, so it comes as a proposal that names the shorter lengths. Nothing
// changes before "Akkoord", and Week is right at once after it. Made-up user.

const TODAY = '2026-11-24';
const WEEK_END = '2026-12-01';

async function weekMinutes(): Promise<Record<string, number>> {
  await primePlanningRegisters();
  const templates = await SessionTemplatesRepo.getAll();
  const program = (await ProgramsRepo.getAll())[0];
  const out: Record<string, number> = {};
  for (const s of await PlannedSessionsRepo.getAll()) {
    if (s.scheduledDate < TODAY || s.scheduledDate >= WEEK_END || s.status === 'skipped') continue;
    out[s.templateId] = s.plannedMinutes ?? resolveEffectiveFullDuration(templates.find((t) => t.id === s.templateId)!, s.scheduledDate, program);
  }
  return out;
}

describe('Alles terug naar het advies touches the planning only with Akkoord', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T07:30:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-advice-reset' });
    const setup = buildFirstPlan(defaultAnswers('fit'), await SessionTemplatesRepo.getAll(), TODAY);
    const { marathonRaceType: _r, marathonTargetDate: _d, ...settings } = setup.settings;
    const first: HorizonChangeInput = {
      title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
      // The ordinary build, because this test is about shorter lengths. The test below has the very light one.
      settings: { ...settings, beginnerStart: 'nee', beginnerBuild: 'gewoon' },
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
    };
    expect((await applyHorizonPlanNow(await computeHorizonPlan(first, { prime: primePlanningRegisters }), { prime: primePlanningRegisters })).status).toBe('applied');
  });
  afterEach(() => vi.useRealTimers());

  it('the proposal names the shorter endurance runs; Akkoord puts them in Week at once', async () => {
    const before = await weekMinutes();
    expect(before).toMatchObject({ tpl_easy_run: 55, tpl_long_run: 95 });
    const settings = await SettingsRepo.get();
    const { now, plan: patch, planTitles } = resetPatch(settings, ['beginnersstart']);
    expect(now).toEqual({});
    expect(planTitles).toEqual(['Beginnersstart']);

    const stored = JSON.stringify(await PlannedSessionsRepo.getAll());
    const plan = await computeHorizonPlan({ title: 'Alle instellingen: terug naar het advies', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: patch }, { prime: primePlanningRegisters });
    // The heading says what changes and not "hoeft niet te veranderen".
    expect(plan.proposal.consequences).not.toContain('hoeft niet');
    expect(plan.lengths).toContain('Rustige duurloop op do 26 november: 55 naar 35 minuten');
    expect(plan.lengths).toContain('Lange duurloop op zo 29 november: 95 naar 60 minuten');
    // Nothing changes before "Akkoord".
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(stored);
    expect((await SettingsRepo.get()).beginnerStart).toBe('nee');
    expect(await weekMinutes()).toEqual(before);

    const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    expect(result.status).toMatch(/applied|unchanged/);
    expect((await SettingsRepo.get()).beginnerStart).toBeUndefined();
    // At once, without a new opening: what the proposal showed.
    expect(await weekMinutes()).toMatchObject({ tpl_easy_run: 35, tpl_long_run: 60 });
  });

  it('with Heel licht the proposal names walking and jogging, and Akkoord puts it in Week at once', async () => {
    await SettingsRepo.set({ beginnerBuild: 'licht' });
    const before = await weekMinutes();
    const { plan: patch } = resetPatch(await SettingsRepo.get(), ['beginnersstart']);
    const plan = await computeHorizonPlan({ title: 'Terug', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: patch }, { prime: primePlanningRegisters });
    expect(plan.proposal.changes.map((c) => c.templateId).filter(Boolean).sort()).toEqual(expect.arrayContaining(['tpl_walk_jog', 'tpl_walk_jog_long']));
    expect(await weekMinutes()).toEqual(before);
    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toMatch(/applied|unchanged/);
    expect(await weekMinutes()).toMatchObject({ tpl_walk_jog: 20, tpl_walk_jog_long: 30 });
  });

  it('Liever niet: no Akkoord, then the setting and the week stay as they were', async () => {
    const before = await weekMinutes();
    const { plan: patch } = resetPatch(await SettingsRepo.get(), ['beginnersstart']);
    await computeHorizonPlan({ title: 'Terug', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: patch }, { prime: primePlanningRegisters });
    expect((await SettingsRepo.get()).beginnerStart).toBe('nee');
    expect(await weekMinutes()).toEqual(before);
  });
});
