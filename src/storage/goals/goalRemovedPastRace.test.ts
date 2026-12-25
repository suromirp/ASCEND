import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, TrainingGoalsRepo, SettingsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import type { TrainingGoal } from '../../models/goals';

// A trek in July and a 10 km in April, with maintenance after the main goal. Invariant: once the trek is archived the
// plan rolls without an end day, and nothing of the system stays beyond that end. The proposal itself shows what
// goes, never silently. The weeks before the race and the race stay. The profiles are made up.

const TODAY = '2026-12-14';
const RACE = '2027-04-18';
const TREK = '2027-07-31';
const HIKES = /tpl_mountain_hike|tpl_hike_day_one|tpl_ruck_walk/;

async function firstPlan(answers: StartAnswers): Promise<void> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const input: HorizonChangeInput = {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created',
    program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  };
  expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
  await syncProgramHorizon();
  await syncProgramHorizon();
}

async function open(from: string) {
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped' && s.scheduledDate >= from);
}

async function trekAndRace(): Promise<TrainingGoal> {
  await firstPlan({ ...defaultAnswers('trek'), goalDate: TREK });
  const race = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  await TrainingGoalsRepo.put({ ...race.goals[0], id: 'goal_race_test', priority: 'voortop', planRole: 'secondary', priorityChosen: true } as TrainingGoal);
  await SettingsRepo.set({ afterMainGoal: 'maintain' });
  await syncProgramHorizon();
  await syncProgramHorizon();
  return (await TrainingGoalsRepo.getAll()).find((g) => g.id !== 'goal_race_test' && g.status === 'active')!;
}

const archive = (trek: TrainingGoal) => computeHorizonPlan({
  title: `${trek.name} archiveren`, why: 'Je doel is gearchiveerd.', explanation: 'Test.', trigger: 'goal_removed',
  goals: [{ ...trek, status: 'archived', targetDate: undefined }],
});

describe('after archiving the trek nothing of the trek is left after the race', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i449' });
  });
  afterEach(() => vi.useRealTimers());

  it('the proposal removes the rows after the race; after Akkoord the weeks before it and the race stay', async () => {
    const trek = await archive(await trekAndRace());
    const removed = trek.proposal.changes.filter((c) => c.action === 'remove' && (c.fromDate ?? '') > RACE);
    expect(removed.length).toBeGreaterThan(40);
    expect(removed.every((c) => c.reason === 'Hoort niet meer bij je plan. Je plan vult zich week voor week aan.')).toBe(true);
    expect((await applyHorizonPlanNow(trek)).status).toBe('applied');
    await syncProgramHorizon();
    const after = await open(TODAY);
    expect(after.filter((s) => s.scheduledDate > RACE)).toEqual([]);
    expect(after.filter((s) => s.scheduledDate === RACE).map((s) => s.templateId)).toEqual(['tpl_race']);
    expect(after.filter((s) => HIKES.test(s.templateId))).toEqual([]);
    // The weeks before the race are still there, with something every week.
    expect(after.filter((s) => s.scheduledDate >= '2027-04-05' && s.scheduledDate < RACE).length).toBeGreaterThan(6);
    // The proposal is complete: a next proposal and the sync find nothing more.
    const again = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: [] });
    expect(again.proposal.changes).toEqual([]);
    expect((await syncProgramHorizon()).removed).toBe(0);
  }, 240_000);

  it('the sync by itself cleans nothing up silently; the next proposal names it', async () => {
    const trek = await trekAndRace();
    // The goal is already archived, but the old rows are still there.
    await TrainingGoalsRepo.put({ ...trek, status: 'archived', targetDate: undefined });
    const before = (await open(RACE)).length;
    expect(before).toBeGreaterThan(40);
    const r = await syncProgramHorizon();
    expect(r.removed).toBe(0);
    expect((await open(RACE)).length).toBe(before);
    const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: [] });
    expect(plan.proposal.changes.filter((c) => c.action === 'remove').length).toBe(before - 1);
  }, 240_000);
});
