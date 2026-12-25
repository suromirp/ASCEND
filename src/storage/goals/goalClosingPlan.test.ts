// Akkoord with a stored 'later' changes neither the heading nor the settings. "Niets plannen" keeps the recovery
// short and leaves nothing after it. Undo puts back exactly what was there. The data is made up.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SettingsRepo, SessionTemplatesRepo, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';
import { PLAN_UNDO_STALE, snapshotWritten, undoPlanChangeNow } from '../history/undoPlanChange';
import { buildClosing, closingName, GOAL_CLOSING_TEXT } from '../../engine/goals/goalClosing';
import { mainGoal } from '../../engine/goals/mainGoal';
import type { TrainingGoal } from '../../models/goals';

const TODAY = '2026-11-02';
const RACE = '2026-10-30';

async function state() {
  const sessions = (await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id));
  const program = (await ProgramsRepo.getAll())[0];
  const settings = await SettingsRepo.get();
  return JSON.stringify({ sessions, phases: program?.phases, direction: program?.direction ?? null, noGoalWaves: settings.noGoalWaves ?? null });
}

describe('closing with Niet nu', () => {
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

  it('Akkoord leaves plan, heading and settings the same; Ongedaan maken gives the state from before', async () => {
    const before = await state();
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
    expect(await state()).toBe(before);

    await undoPlanChangeNow({
      id: plan.proposal.id, trigger: plan.proposal.trigger, title: plan.proposal.issue, lines: [], why: '', createdAt: TODAY,
      before: result.before, addedIds: result.addedIds, written: await snapshotWritten(result.before, result.addedIds),
      settingsBefore: result.restore.settings, goalsBefore: result.restore.goals, goalsAdded: result.restore.newGoalIds,
      ...(result.restore.program ? { programBefore: result.restore.program } : {}),
    });
    await syncProgramHorizon();
    expect(await state()).toBe(before);
    expect((await TrainingGoalsRepo.getAll()).find((g) => g.id === goal.id)?.closing).toBeUndefined();
  }, 120_000);
});

describe('closing without a ladder (like the state of Lookout)', () => {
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

  it('Niets plannen: no waves, the short versions in recovery, nothing after recovery; Ongedaan maken gives the state from before', async () => {
    const before = await state();
    expect(JSON.parse(before).sessions.length).toBeGreaterThan(0);
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active')!;
    const closing = buildClosing({ goal, outcome: 'done', next: 'stop', today: TODAY, now: `${TODAY}T08:00:00.000Z` });
    // For a 5 km the recovery starts the day after the race and lasts a week.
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
    // Nothing after the recovery until you choose.
    expect(open.filter((s) => s.scheduledDate > '2026-11-06')).toEqual([]);
    // During the recovery every session with a short version is that short version.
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
    expect(await state()).toBe(before);
  }, 120_000);

  it('Ongedaan maken also restores the programme if Akkoord changed it (waves after archiving)', async () => {
    const before = await state();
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
    expect(await state()).toBe(before);
  }, 120_000);

  it('I-306b: if the programme changed after Akkoord, Ongedaan maken restores nothing (PLAN_UNDO_STALE)', async () => {
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active')!;
    const plan = await computeHorizonPlan({ title: 'Archiveren', why: 'Test.', explanation: 'Test.', trigger: 'goal_removed', goals: [{ ...goal, status: 'archived', targetDate: undefined } as TrainingGoal] });
    const result = await applyHorizonPlanNow(plan);
    if (result.status !== 'applied' && result.status !== 'unchanged') throw new Error(result.status);
    expect(result.restore.programAfter).toBeDefined();
    const program = (await ProgramsRepo.getAll())[0];
    await ProgramsRepo.put({ ...program, name: `${program.name} anders` });
    const changed = await state();
    const goalsNow = JSON.stringify(await TrainingGoalsRepo.getAll());
    await expect(undoPlanChangeNow({
      id: plan.proposal.id, trigger: plan.proposal.trigger, title: plan.proposal.issue, lines: [], why: '', createdAt: TODAY,
      before: result.before, addedIds: result.addedIds, written: await snapshotWritten(result.before, result.addedIds),
      settingsBefore: result.restore.settings, goalsBefore: result.restore.goals, goalsAdded: result.restore.newGoalIds,
      programBefore: result.restore.program, programAfter: result.restore.programAfter,
    })).rejects.toThrow(PLAN_UNDO_STALE);
    expect(await state()).toBe(changed);
    expect(JSON.stringify(await TrainingGoalsRepo.getAll())).toBe(goalsNow);
    expect((await ProgramsRepo.getAll())[0].name).toBe(`${program.name} anders`);
  }, 120_000);
});
