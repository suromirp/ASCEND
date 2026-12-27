import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { NO_GOAL_WAVES_TITLE, mountainStillPlanned, noGoalWavesAdvice, noGoalWavesLines, wavesConsentPatch } from '../../engine/goals/noGoalWaves';
import { planDirection } from '../../engine/goals/direction';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { snapshotWritten, undoPlanChangeNow } from '../history/undoPlanChange';
import type { TrainingGoal } from '../../models/goals';
import type { RecentPlanChange } from '../../models/planChange';

// A user without a goal keeps the existing plan until Akkoord on neutral waves. Made up: the full program, with all
// goals archived outside the app.

const TODAY = '2026-10-26';
const HIKES = /tpl_mountain_hike|tpl_hike_day_one|tpl_ruck_walk/;

const proposal: HorizonChangeInput = {
  title: NO_GOAL_WAVES_TITLE, why: 'Test.', explanation: 'Test.', trigger: 'direction_changed',
  settings: wavesConsentPatch, notes: noGoalWavesLines({ mountain: true }),
};

async function open() {
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= TODAY && s.status !== 'skipped');
}

async function snapshot() {
  const sessions = (await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id));
  return JSON.stringify([sessions, (await ProgramsRepo.getAll())[0].phases]);
}

async function offered() {
  const [settings, goals, program, planned, templates] = await Promise.all([SettingsRepo.get(), TrainingGoalsRepo.getAll(), ProgramsRepo.getAll(), PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll()]);
  return noGoalWavesAdvice(planDirection(settings, goals, new Set(), TODAY, undefined, program[0]), { mountain: mountainStillPlanned(planned, templates, TODAY) });
}

describe('existing user without a goal: waves only after Akkoord', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-nogoal-waves', seedProgram: true });
    await SettingsRepo.set({ restDay: 1 });
    await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  async function archiveAllQuietly() {
    for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'archived' } as TrainingGoal);
  }

  it('without Akkoord: the planning round leaves the plan unchanged', async () => {
    const before = await snapshot();
    await archiveAllQuietly();
    await syncProgramHorizon();
    await syncProgramHorizon();
    expect(await snapshot()).toBe(before);
    expect((await open()).some((s) => HIKES.test(s.templateId))).toBe(true);
    expect((await offered()).map((a) => a.title)).toEqual([NO_GOAL_WAVES_TITLE]);
    // A plan with mountain hikes says that it still builds up to a trek.
    expect((await offered())[0].effect).toBe('Je plan bouwt nog op naar een tocht. Voorstel: weken in golven, zonder bergtocht en rugzak.');
  });

  it('the proposal changes nothing until Akkoord, and says what changes', async () => {
    await archiveAllQuietly();
    await syncProgramHorizon();
    const before = await snapshot();
    const plan = await computeHorizonPlan(proposal);
    expect(plan.notes.join(' ')).toMatch(/bergtochten worden weer de lange loop/);
    expect(plan.counts.changed).toBeGreaterThan(0);
    expect(plan.proposal.changes.some((c) => /bergtocht.* wordt /i.test(c.reason ?? ''))).toBe(true);
    expect(await snapshot()).toBe(before);
    expect((await SettingsRepo.get()).noGoalWaves).toBeUndefined();
  });

  it('after Akkoord: neutral waves, no mountain trek and no backpack, and the proposal is gone', async () => {
    await archiveAllQuietly();
    await syncProgramHorizon();
    expect((await applyHorizonPlanNow(await computeHorizonPlan(proposal))).status).toBe('applied');
    expect((await SettingsRepo.get()).noGoalWaves).toBe('agreed');
    expect((await ProgramsRepo.getAll())[0].phases.every((p) => p.id === 'phase_golf' || p.id === 'phase_golf_start')).toBe(true);
    expect((await open()).filter((s) => HIKES.test(s.templateId) && !s.lock)).toEqual([]);
    expect(await offered()).toEqual([]);
    await syncProgramHorizon();
    expect((await open()).filter((s) => HIKES.test(s.templateId) && !s.lock)).toEqual([]);
  });

  it('a goal uses the Akkoord up, and undoing that goal gives it back', async () => {
    await archiveAllQuietly();
    await syncProgramHorizon();
    await applyHorizonPlanNow(await computeHorizonPlan(proposal));
    const waves = await snapshot();
    const goal = buildGoalDraft({ id: 'race', now: `${TODAY}T08:00:00.000Z`, tile: 'run_race', details: { variant: '10k' }, date: '2027-02-07', name: 'Winterloop', priority: 'top', order: 1 });
    const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [goal] });
    const done = await applyHorizonPlanNow(plan);
    if (!('before' in done)) throw new Error(done.status);
    expect((await SettingsRepo.get()).noGoalWaves).toBeUndefined();
    const { before, addedIds, restore } = done;
    await undoPlanChangeNow({
      id: 'goal', trigger: 'goal_created', title: '', lines: [], why: '', before, addedIds, written: await snapshotWritten(before, addedIds), settingsBefore: restore.settings,
      goalsBefore: restore.goals, goalsAdded: restore.newGoalIds, programBefore: restore.program, programAfter: restore.programAfter, createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    await syncProgramHorizon();
    expect((await SettingsRepo.get()).noGoalWaves).toBe('agreed');
    expect(await snapshot()).toBe(waves);
    expect(await offered()).toEqual([]);
  });

  it('Liever niet: everything stays, also after new planning rounds', async () => {
    await archiveAllQuietly();
    await syncProgramHorizon();
    const before = await snapshot();
    await computeHorizonPlan(proposal);
    // "Liever niet" stores nothing but the answer to the advice.
    await syncProgramHorizon();
    vi.setSystemTime(new Date(`2026-10-27T08:00:00`));
    await syncProgramHorizon();
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    expect(await snapshot()).toBe(before);
    expect((await SettingsRepo.get()).noGoalWaves).toBeUndefined();
  });

  it('fixed stays, also after Akkoord', async () => {
    await archiveAllQuietly();
    await syncProgramHorizon();
    const hike = (await open()).find((s) => s.templateId === 'tpl_mountain_hike')!;
    expect(hike).toBeDefined();
    await PlannedSessionsRepo.put({ ...hike, lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    expect((await applyHorizonPlanNow(await computeHorizonPlan(proposal))).status).toBe('applied');
    const after = (await PlannedSessionsRepo.getAll()).find((s) => s.id === hike.id)!;
    expect(after.templateId).toBe('tpl_mountain_hike');
    expect(after.scheduledDate).toBe(hike.scheduledDate);
  });

  it('archiving a goal via the proposal shows the waves in advance and takes the Akkoord along', async () => {
    const goals = (await TrainingGoalsRepo.getAll()).map((g) => ({ ...g, status: 'archived', targetDate: undefined }) as TrainingGoal);
    const plan = await computeHorizonPlan({ title: 'Archiveren', why: 'Test.', explanation: 'Test.', trigger: 'goal_removed', goals });
    expect(plan.input.settings).toEqual(wavesConsentPatch);
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    expect((await ProgramsRepo.getAll())[0].phases.every((p) => p.id === 'phase_golf' || p.id === 'phase_golf_start')).toBe(true);
    expect((await open()).filter((s) => HIKES.test(s.templateId) && !s.lock)).toEqual([]);
  });

  it('a proposal that stays with a goal takes no Akkoord on waves along', async () => {
    const [goal] = await TrainingGoalsRepo.getAll();
    const plan = await computeHorizonPlan({ title: 'Datum', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: [{ ...goal, status: 'active', targetDate: '2027-07-25' } as TrainingGoal] });
    // The goal is a main trek with a new day, so only the walk on the day before it and the calm days come along.
    expect(plan.input.settings).toEqual({ walkBeforeMain: 'agreed', calmGoalDays: 'agreed' });
  });
});
