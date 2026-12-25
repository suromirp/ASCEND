import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo, type AppSettings } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';
import { progressionTarget } from '../../engine/planning/programProgression';
import { directionChangeLines } from '../../engine/goals/directionChange';
import { backAnchor, typeAnchor } from '../../engine/body/heartAnchors';
import type { SessionLog } from '../../models/training';
import type { DirectionId } from '../../data/directions';
import type { TrainingGoal } from '../../models/goals';
import { addDays } from '../../utils/dates';

// Choosing a direction without a goal is a proposal, and the planning only follows after Akkoord. Made up: the full
// program, with all goals archived.

const TODAY = '2026-10-26';

async function setUp() {
  await seedIfEmpty();
  await runBootMigrations({ build: 'test-direction', seedProgram: true });
  for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'archived' } as TrainingGoal);
  await SettingsRepo.set({ restDay: 1 });
  await syncProgramHorizon();
}

const input = (id: DirectionId, extra: Partial<AppSettings> = {}) => ({
  title: 'Richting', why: 'Test.', explanation: 'Test.', trigger: 'direction_changed' as const,
  settings: { direction: id, directionStart: TODAY, ...extra }, notes: directionChangeLines(id, {}),
});

async function open() {
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= TODAY && s.status !== 'skipped');
}

describe('choosing a direction without a goal', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await setUp();
  });
  afterEach(() => vi.useRealTimers());

  it('without a choice the existing plan stays, with its mountain treks (engine/goals/noGoalWaves.ts)', async () => {
    const ids = (await open()).map((s) => s.templateId);
    expect(ids).toContain('tpl_mountain_hike');
    expect((await ProgramsRepo.getAll())[0].phases.some((p) => p.id === 'phase_golf')).toBe(false);
  });

  it('choosing a direction is also the Akkoord on waves: no mountain trek and no backpack anymore', async () => {
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain')))).status).toBe('applied');
    expect((await SettingsRepo.get()).noGoalWaves).toBe('agreed');
    const ids = (await open()).map((s) => s.templateId);
    expect(ids).not.toContain('tpl_mountain_hike');
    expect(ids).not.toContain('tpl_hike_day_one');
    expect((await ProgramsRepo.getAll())[0].phases.every((p) => p.id === 'phase_golf' || p.id === 'phase_golf_start')).toBe(true);
  });

  it('the proposal changes nothing until Akkoord', async () => {
    const before = JSON.stringify(await PlannedSessionsRepo.getAll());
    const plan = await computeHorizonPlan(input('easy'));
    expect(plan.notes).toContain('Richting: Rustig aan.');
    expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(before);
    expect((await SettingsRepo.get()).direction).toBeUndefined();
  });

  it('Rustig aan on Akkoord: no more hill run, but a recovery run, and flat weeks', async () => {
    const plan = await computeHorizonPlan(input('easy'));
    expect(plan.proposal.changes.length).toBeGreaterThan(0);
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    expect((await SettingsRepo.get()).direction).toBe('easy');
    const ids = (await open()).map((s) => s.templateId);
    expect(ids).not.toContain('tpl_hill_intervals');
    expect(ids).toContain('tpl_recovery_run');
    const program = (await ProgramsRepo.getAll())[0];
    expect(program.direction).toMatchObject({ id: 'easy' });
    const easy = (await SessionTemplatesRepo.getAll()).find((t) => t.id === 'tpl_easy_run')!;
    const weeks = [0, 1, 2, 3, 4, 5].map((w) => progressionTarget(easy, program, addDays(TODAY, 7 * w + 3))!.minutes);
    expect(new Set(weeks).size).toBe(1);
  });

  it('Fit blijven on Akkoord: three equal weeks and a lighter fourth', async () => {
    // Without the beginner start, which swaps the easy and the long run and so would change a row.
    const plan = await computeHorizonPlan(input('maintain', { beginnerStart: 'nee' }));
    // Only other lengths: no row changes, and the proposal lists the lengths.
    expect(plan.lengths.length).toBeGreaterThan(0);
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(plan)).status);
    const program = (await ProgramsRepo.getAll())[0];
    const long = (await SessionTemplatesRepo.getAll()).find((t) => t.id === 'tpl_long_run')!;
    const m = [0, 1, 2, 3].map((w) => progressionTarget(long, program, addDays(TODAY, 7 * w + 6))!.minutes);
    expect(m[0]).toBe(m[1]);
    expect(m[1]).toBe(m[2]);
    expect(m[3]).toBeLessThan(m[2]);
  });

  it('Fitter worden on Akkoord: three weeks with more minutes, then a lighter week', async () => {
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input('improve')))).status);
    const program = (await ProgramsRepo.getAll())[0];
    expect(program.direction?.factors).toHaveLength(4);
    const long = (await SessionTemplatesRepo.getAll()).find((t) => t.id === 'tpl_long_run')!;
    const m = [0, 1, 2, 3].map((w) => progressionTarget(long, program, addDays(TODAY, 7 * w + 6))!.minutes);
    expect(m[1]).toBeGreaterThan(m[0]);
    expect(m[2]).toBeGreaterThan(m[1]);
    expect(m[3]).toBeLessThan(m[2]);
  });

  // A run of 50 minutes at 168: under a threshold of 176 it is zone 3, under 165 it is zone 4 and counts double.
  const hardish = (i: number): SessionLog => ({
    id: `hr_${i}`, templateId: 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate: addDays(TODAY, -3 * i - 2), completedAt: `${addDays(TODAY, -3 * i - 2)}T10:00:00.000Z`,
    variant: 'full', durationMinutes: 50, source: 'manual',
    detail: { version: 1, quality: { heartRateCoveragePct: 100 }, slices: [{ sec: 3000, heartRate: 168 }] },
  } as unknown as SessionLog);
  const minutes = async () => {
    const program = (await ProgramsRepo.getAll())[0];
    const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    return { factors: program.direction?.factors, rows: (await open()).map((s) => [s.scheduledDate, s.templateId, progressionTarget(byId.get(s.templateId)!, program, s.scheduledDate)?.minutes]) };
  };

  it.each([
    ['threshold', 'lthr' as const, { lthr: 176, maxHr: 195 }, 165],
    ['maximum without a threshold', 'maxHr' as const, { maxHr: 215 }, 200],
  ])('Fitter worden: a %s the app adjusts in a running wave moves no planned minute, and going back neither', async (_name, field, heartRate, lower) => {
    for (let i = 0; i < 9; i++) await SessionLogsRepo.put(hardish(i));
    await SettingsRepo.set({ heartRate, heartRateHistory: [] });
    await applyHorizonPlanNow(await computeHorizonPlan(input('improve', { beginnerStart: 'nee' })));
    const before = await minutes();
    vi.setSystemTime(new Date(`${addDays(TODAY, 2)}T08:00:00`));
    await syncProgramHorizon();
    const kept = { ...before, rows: (await minutes()).rows };
    const down = typeAnchor(await SettingsRepo.get(), field, lower, addDays(TODAY, 2), 'eigen logs')!;
    await SettingsRepo.set({ ...down, heartRateHistory: down.heartRateHistory.map((e, i, all) => (i === all.length - 1 ? { ...e, auto: true as const } : e)) });
    await syncProgramHorizon();
    expect(await minutes()).toEqual(kept);
    await SettingsRepo.set(backAnchor(await SettingsRepo.get(), field, addDays(TODAY, 2))!);
    await syncProgramHorizon();
    expect(await minutes()).toEqual(kept);
    // The runs do matter: the same number typed by you counts for those weeks too.
    await SettingsRepo.set(typeAnchor(await SettingsRepo.get(), field, lower, addDays(TODAY, 2))!);
    await syncProgramHorizon();
    expect((await minutes()).factors).not.toEqual(before.factors);
  });

  it('the minutes of a week follow the week budget, strength keeps its length', async () => {
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain', { beginnerStart: 'nee' })))).status);
    const program = (await ProgramsRepo.getAll())[0];
    const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const week = (await open()).filter((s) => s.scheduledDate >= '2026-11-02' && s.scheduledDate <= '2026-11-08');
    let counted = 0;
    for (const s of week) {
      const t = byId.get(s.templateId)!;
      if (t.type === 'strength' || t.type === 'recovery') continue;
      counted += progressionTarget(t, program, s.scheduledDate)!.minutes * (s.templateId === 'tpl_hill_intervals' ? 2 : 1);
    }
    expect(Math.abs(counted - 150)).toBeLessThanOrEqual(5);
  });

  it('beginner start: little exercise, then four weeks no hill run, after that there is', async () => {
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain')))).status).toBe('applied');
    const program = (await ProgramsRepo.getAll())[0];
    expect(program.phases.map((p) => p.id)).toEqual(['phase_golf_start', 'phase_golf']);
    const sessions = await open();
    const first = sessions.filter((s) => s.scheduledDate < addDays(TODAY, 28)).map((s) => s.templateId);
    const later = sessions.filter((s) => s.scheduledDate >= addDays(TODAY, 28)).map((s) => s.templateId);
    expect(first).not.toContain('tpl_hill_intervals');
    expect(first).toContain('tpl_recovery_run');
    expect(later).toContain('tpl_hill_intervals');
  });

  it('beginner start: walking and jogging in place of the easy and the long endurance run, at every direction', async () => {
    for (const id of ['maintain', 'improve', 'stronger', 'easy'] as const) {
      // As the choice of a direction sends it: very light belongs to this Akkoord
      // (beginnerStart.ts#buildConsentPatch).
      const plan = await computeHorizonPlan(input(id, { beginnerBuild: 'licht' }));
      // The proposal shows the swap, so nothing changes silently.
      if (id === 'maintain') expect(plan.proposal.changes.some((c) => c.templateId?.startsWith('tpl_walk_jog') || c.newSessionDraft?.templateId.startsWith('tpl_walk_jog'))).toBe(true);
      expect(['applied', 'unchanged'], id).toContain((await applyHorizonPlanNow(plan)).status);
      const sessions = await open();
      const first = sessions.filter((s) => s.scheduledDate < addDays(TODAY, 28)).map((s) => s.templateId);
      const later = sessions.filter((s) => s.scheduledDate >= addDays(TODAY, 28)).map((s) => s.templateId);
      expect(first, id).not.toContain('tpl_easy_run');
      expect(first, id).not.toContain('tpl_long_run');
      expect(first, id).toContain('tpl_walk_jog_long');
      expect(later.filter((x) => x.startsWith('tpl_walk_jog')), id).toEqual([]);
      expect(later, id).toContain('tpl_long_run');
    }
  });

  it('beginner start with waves of three weeks: six weeks walking and jogging, then the normal runs', async () => {
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input('improve', { waves: { length: 3 }, beginnerBuild: 'licht' })))).status);
    const sessions = await open();
    const first = sessions.filter((s) => s.scheduledDate < addDays(TODAY, 42)).map((s) => s.templateId);
    expect(first).not.toContain('tpl_easy_run');
    expect(first).not.toContain('tpl_long_run');
    expect(sessions.filter((s) => s.scheduledDate >= addDays(TODAY, 42) && s.templateId.startsWith('tpl_walk_jog'))).toEqual([]);
  });

  it('a start that already ran without a choice for the build: no walking and jogging, also not after a few openings', async () => {
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain')))).status).toBe('applied');
    expect((await SettingsRepo.get()).beginnerBuild).toBeUndefined();
    await syncProgramHorizon();
    await syncProgramHorizon();
    const first = (await open()).filter((s) => s.scheduledDate < addDays(TODAY, 28)).map((s) => s.templateId);
    expect(first.filter((x) => x.startsWith('tpl_walk_jog'))).toEqual([]);
    expect(first).toContain('tpl_long_run');
  });

  it('Opbouw van de start: without an answer and with Liever niet nothing changes, with Akkoord it does', async () => {
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain')))).status).toBe('applied');
    const before = JSON.stringify((await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)));
    const change = { title: 'Opbouw van de start: Heel licht', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed' as const, settings: { beginnerBuild: 'licht' as const } };
    // The proposal shows the swap.
    const plan = await computeHorizonPlan(change);
    expect(plan.proposal.changes.some((c) => c.templateId?.startsWith('tpl_walk_jog'))).toBe(true);
    // No answer, or "Liever niet": nothing is stored, also not after opening the app again.
    for (let i = 0; i < 2; i++) await syncProgramHorizon();
    expect((await SettingsRepo.get()).beginnerBuild).toBeUndefined();
    expect(JSON.stringify((await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)))).toBe(before);
    // After Akkoord: walk and jog at the start, and the ordinary runs after it.
    expect((await applyHorizonPlanNow(await computeHorizonPlan(change))).status).toBe('applied');
    expect((await SettingsRepo.get()).beginnerBuild).toBe('licht');
    let first = (await open()).filter((s) => s.scheduledDate < addDays(TODAY, 28)).map((s) => s.templateId);
    expect(first).toContain('tpl_walk_jog_long');
    expect(first).not.toContain('tpl_long_run');
    // Going back to Gewoon also needs Akkoord, and puts the runs back.
    expect((await applyHorizonPlanNow(await computeHorizonPlan({ ...change, settings: { beginnerBuild: 'gewoon' as const } }))).status).toBe('applied');
    first = (await open()).filter((s) => s.scheduledDate < addDays(TODAY, 28)).map((s) => s.templateId);
    expect(first.filter((x) => x.startsWith('tpl_walk_jog'))).toEqual([]);
    expect(first).toContain('tpl_long_run');
  });

  it('beginner start on Nee: no walking and jogging', async () => {
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain', { beginnerStart: 'nee' })))).status);
    expect((await open()).filter((s) => s.templateId.startsWith('tpl_walk_jog'))).toEqual([]);
  });

  it('Sterker worden on Akkoord: no hill run, easy endurance', async () => {
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input('stronger', { beginnerStart: 'nee' })))).status).toBe('applied');
    expect((await open()).map((s) => s.templateId)).not.toContain('tpl_hill_intervals');
  });

  it('waves of three weeks: a factor per week of the wave and whole waves in the plan', async () => {
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input('improve', { beginnerStart: 'nee', waves: { length: 3 } })))).status);
    const program = (await ProgramsRepo.getAll())[0];
    expect(program.direction?.factors).toHaveLength(3);
    expect(program.phases.at(-1)?.wave).toEqual({ length: 3, light: true });
    expect(program.phases.at(-1)!.weekCount % 3).toBe(0);
  });

  it('after a wave: a step higher is a proposal that on Akkoord raises the budget and the lengths', async () => {
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain', { beginnerStart: 'nee' })))).status);
    const before = (await ProgramsRepo.getAll())[0].direction!.factors![0];
    const plan = await computeHorizonPlan({ ...input('maintain'), trigger: 'wave_review', settings: { weekBudget: { minutes: 165 }, waveReviewDone: '2026-09-28' } });
    expect((await SettingsRepo.get()).weekBudget).toBeUndefined();
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(plan)).status);
    expect((await SettingsRepo.get()).waveReviewDone).toBe('2026-09-28');
    expect((await ProgramsRepo.getAll())[0].direction!.factors![0]).toBeGreaterThan(before);
  });

  it('beginner start on Nee: the hill run stays', async () => {
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input('maintain', { beginnerStart: 'nee' })))).status);
    expect((await open()).filter((s) => s.scheduledDate < addDays(TODAY, 28)).map((s) => s.templateId)).toContain('tpl_hill_intervals');
  });
});
