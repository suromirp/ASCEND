// Doel afsluiten: Akkoord met Daarna Niet nu (fase 1, een opgeslagen 'later') verandert de kop en de instellingen niet,
// Niets plannen (fase 2) maakt het herstel kort en laat daarna niets staan, en Ongedaan maken zet de stand van ervoor
// exact terug (Lookout-nacheck ronde 10). Testdata is nagemaakt.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SettingsRepo, SessionTemplatesRepo, TrainingGoalsRepo } from './database';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';
import { PLAN_UNDO_STALE, snapshotWritten, undoPlanChangeNow } from './undoPlanChange';
import { buildClosing, closingName, GOAL_CLOSING_TEXT } from '../engine/goalClosing';
import { mainGoal } from '../engine/mainGoal';
import type { TrainingGoal } from '../models/goals';

const TODAY = '2026-11-02';
const RACE = '2026-10-30';

async function stand() {
  const sessions = (await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id));
  const program = (await ProgramsRepo.getAll())[0];
  const settings = await SettingsRepo.get();
  return JSON.stringify({ sessions, phases: program?.phases, direction: program?.direction ?? null, noGoalWaves: settings.noGoalWaves ?? null });
}

describe('afsluiten met Niet nu', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-goal-closing-plan', seedProgram: true });
    const goals = await TrainingGoalsRepo.getAll();
    const main = mainGoal(goals, new Set()) ?? goals[0];
    for (const g of goals) await TrainingGoalsRepo.put({ ...g, status: g.id === main.id ? 'active' : 'archived', ...(g.id === main.id ? { targetDate: RACE } : {}) } as TrainingGoal);
    await syncProgramHorizon();
    await syncProgramHorizon();
  }, 120_000);
  afterEach(() => vi.useRealTimers());

  it('Akkoord laat plan, kop en instellingen gelijk; Ongedaan maken geeft de stand van ervoor', async () => {
    const before = await stand();
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active')!;
    const closing = buildClosing({ goal, outcome: 'done', next: 'later', today: TODAY, now: `${TODAY}T08:00:00.000Z` });
    const plan = await computeHorizonPlan({
      title: `${closingName(goal)} afsluiten`, why: GOAL_CLOSING_TEXT.proposalWhy, explanation: GOAL_CLOSING_TEXT.proposalExplanation,
      trigger: 'goal_closed', goals: [{ ...goal, status: 'completed', closing, updatedAt: `${TODAY}T08:00:00.000Z` }],
      notes: [GOAL_CLOSING_TEXT.proposalResult, GOAL_CLOSING_TEXT.proposalKept],
    });
    expect(plan.input.settings).toBeUndefined();
    const result = await applyHorizonPlanNow(plan);
    if (result.status !== 'applied' && result.status !== 'unchanged') throw new Error(result.status);
    await syncProgramHorizon();
    expect(await stand()).toBe(before);

    await undoPlanChangeNow({
      id: plan.proposal.id, trigger: plan.proposal.trigger, title: plan.proposal.issue, lines: [], why: '', createdAt: TODAY,
      before: result.before, addedIds: result.addedIds, written: await snapshotWritten(result.before, result.addedIds),
      settingsBefore: result.restore.settings, goalsBefore: result.restore.goals, goalsAdded: result.restore.newGoalIds,
      ...(result.restore.program ? { programBefore: result.restore.program } : {}),
    });
    await syncProgramHorizon();
    expect(await stand()).toBe(before);
    expect((await TrainingGoalsRepo.getAll()).find((g) => g.id === goal.id)?.closing).toBeUndefined();
  }, 120_000);
});

describe('afsluiten zonder ladder (zoals de stand van Lookout)', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-goal-closing-plan-free', seedProgram: true });
    for (const m of await GoalMilestonesRepo.getAll()) await GoalMilestonesRepo.delete(m.id);
    const goals = await TrainingGoalsRepo.getAll();
    for (const [i, g] of goals.entries()) await TrainingGoalsRepo.put({ ...g, status: i === 0 ? 'active' : 'archived', ...(i === 0 ? { targetDate: RACE } : {}) } as TrainingGoal);
    await syncProgramHorizon();
    await syncProgramHorizon();
  }, 120_000);
  afterEach(() => vi.useRealTimers());

  it('Niets plannen: geen golven, in het herstel de korte versies, na het herstel niets; Ongedaan maken geeft de stand van ervoor', async () => {
    const before = await stand();
    expect(JSON.parse(before).sessions.length).toBeGreaterThan(0);
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active')!;
    const closing = buildClosing({ goal, outcome: 'done', next: 'stop', today: TODAY, now: `${TODAY}T08:00:00.000Z` });
    // 5 km op vrijdag 30 oktober: rust 31 oktober en 1 november, herstel tot en met vrijdag 6 november.
    expect(closing.recovery).toEqual({ from: '2026-10-31', noHardUntil: expect.any(String), until: '2026-11-06' });
    const plan = await computeHorizonPlan({
      title: 'Afsluiten', why: 'Test.', explanation: 'Test.', trigger: 'goal_closed',
      goals: [{ ...goal, status: 'completed', closing, updatedAt: `${TODAY}T08:00:00.000Z` }],
    });
    expect(plan.input.settings).toBeUndefined();
    const result = await applyHorizonPlanNow(plan);
    if (result.status !== 'applied' && result.status !== 'unchanged') throw new Error(result.status);
    await syncProgramHorizon();
    expect((await ProgramsRepo.getAll())[0].phases.some((p) => p.id === 'phase_golf')).toBe(false);
    expect((await SettingsRepo.get()).noGoalWaves).toBeUndefined();
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const open = (await PlannedSessionsRepo.getAll()).filter((s) => s.status === 'planned' && s.scheduledDate >= TODAY);
    expect(open.length).toBeGreaterThan(0);
    // Na het herstel staat er niets tot je kiest.
    expect(open.filter((s) => s.scheduledDate > '2026-11-06')).toEqual([]);
    // In het stuk Terug elke training met een korte versie in die korte versie.
    for (const s of open) {
      const short = templates.get(s.templateId)?.durationVariants.short;
      if (short && templates.get(s.templateId)?.type !== 'recovery') expect(s.plannedMinutes, `${s.templateId} ${s.scheduledDate}`).toBeLessThanOrEqual(short);
    }

    await undoPlanChangeNow({
      id: plan.proposal.id, trigger: plan.proposal.trigger, title: plan.proposal.issue, lines: [], why: '', createdAt: TODAY,
      before: result.before, addedIds: result.addedIds, written: await snapshotWritten(result.before, result.addedIds),
      settingsBefore: result.restore.settings, goalsBefore: result.restore.goals, goalsAdded: result.restore.newGoalIds,
      ...(result.restore.program ? { programBefore: result.restore.program, programAfter: result.restore.programAfter } : {}),
    });
    await syncProgramHorizon();
    expect(await stand()).toBe(before);
  }, 120_000);

  it('Ongedaan maken zet ook het programma terug als Akkoord het veranderde (golven na archiveren)', async () => {
    const before = await stand();
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active')!;
    const plan = await computeHorizonPlan({ title: 'Archiveren', why: 'Test.', explanation: 'Test.', trigger: 'goal_removed', goals: [{ ...goal, status: 'archived', targetDate: undefined } as TrainingGoal] });
    const result = await applyHorizonPlanNow(plan);
    if (result.status !== 'applied' && result.status !== 'unchanged') throw new Error(result.status);
    expect((await ProgramsRepo.getAll())[0].phases.some((p) => p.id === 'phase_golf')).toBe(true);
    expect(result.restore.program).toBeDefined();
    await undoPlanChangeNow({
      id: plan.proposal.id, trigger: plan.proposal.trigger, title: plan.proposal.issue, lines: [], why: '', createdAt: TODAY,
      before: result.before, addedIds: result.addedIds, written: await snapshotWritten(result.before, result.addedIds),
      settingsBefore: result.restore.settings, goalsBefore: result.restore.goals, goalsAdded: result.restore.newGoalIds,
      ...(result.restore.program ? { programBefore: result.restore.program } : {}),
    });
    await syncProgramHorizon();
    expect(await stand()).toBe(before);
  }, 120_000);

  it('I-306b: veranderde het programma na Akkoord, dan zet Ongedaan maken niets terug (PLAN_UNDO_STALE)', async () => {
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active')!;
    const plan = await computeHorizonPlan({ title: 'Archiveren', why: 'Test.', explanation: 'Test.', trigger: 'goal_removed', goals: [{ ...goal, status: 'archived', targetDate: undefined } as TrainingGoal] });
    const result = await applyHorizonPlanNow(plan);
    if (result.status !== 'applied' && result.status !== 'unchanged') throw new Error(result.status);
    expect(result.restore.programAfter).toBeDefined();
    const program = (await ProgramsRepo.getAll())[0];
    await ProgramsRepo.put({ ...program, name: `${program.name} anders` });
    const changed = await stand();
    const goalsNow = JSON.stringify(await TrainingGoalsRepo.getAll());
    await expect(undoPlanChangeNow({
      id: plan.proposal.id, trigger: plan.proposal.trigger, title: plan.proposal.issue, lines: [], why: '', createdAt: TODAY,
      before: result.before, addedIds: result.addedIds, written: await snapshotWritten(result.before, result.addedIds),
      settingsBefore: result.restore.settings, goalsBefore: result.restore.goals, goalsAdded: result.restore.newGoalIds,
      programBefore: result.restore.program, programAfter: result.restore.programAfter,
    })).rejects.toThrow(PLAN_UNDO_STALE);
    expect(await stand()).toBe(changed);
    expect(JSON.stringify(await TrainingGoalsRepo.getAll())).toBe(goalsNow);
    expect((await ProgramsRepo.getAll())[0].name).toBe(`${program.name} anders`);
  }, 120_000);
});
