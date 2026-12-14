import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, TrainingGoalsRepo, SettingsRepo } from './database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../engine/firstPlan';
import type { TrainingGoal } from '../models/goals';

// I-449 (14 december, nagespeeld met een nagemaakte stand): een tocht eind juli en een 10 km in april, Na je
// hoofddoel op onderhoud. Na Akkoord op het archiveren van de tocht bleven alle geplande rijen na de race staan tot de
// oude tochtdag (Bergtochten, Heuvelintervallen, Wandeldag 1 van 2). Invariant: zonder einddag rolt het plan en staat
// er voorbij het einde niets van het systeem; het opruimen staat in het voorstel zelf, nooit stil. De weken voor de
// race en de race zelf blijven. Nagemaakte profielen.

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

describe('I-449: na het archiveren van de tocht staat er na de race niets van de tocht', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i449' });
  });
  afterEach(() => vi.useRealTimers());

  it('het voorstel haalt de rijen na de race weg; na Akkoord blijven de weken ervoor en de race', async () => {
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
    // De weken voor de race zijn er nog, elke week iets.
    expect(after.filter((s) => s.scheduledDate >= '2027-04-05' && s.scheduledDate < RACE).length).toBeGreaterThan(6);
    // Het voorstel is af: een volgend voorstel en de sync vinden niets meer.
    const again = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: [] });
    expect(again.proposal.changes).toEqual([]);
    expect((await syncProgramHorizon()).removed).toBe(0);
  }, 240_000);

  it('de sync op zich ruimt niets stil op; het eerstvolgende voorstel noemt het', async () => {
    const trek = await trekAndRace();
    // De stand van de eigenaar: het archiveren is al gebeurd, de oude rijen staan er nog.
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
