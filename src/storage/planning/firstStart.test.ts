import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import {
  wipeAllData, seedIfEmpty, syncProgramHorizon, resetScheduleToDefault, syncTemplateAndScheduleDefinitions, MetaRepo, ProgramsRepo, PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo, TrainingGoalsRepo,
  GoalMilestonesRepo, StrengthProgramStrategiesRepo, GoalEngineConfigRepo, SettingsRepo,
} from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, kindOfExistingGoals, type StartAnswers } from '../../engine/planning/firstPlan';
import { isEmptyStart, needsFirstPlan } from '../../engine/planning/freshStart';
import { isoWeekday, mondayOfWeek, addDays } from '../../utils/dates';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';
import { computeForecastReplan } from '../../engine/planning/adaptiveReplanner';
import { reshapeStrength, strengthPlanItems } from '../../engine/goals/directionStrength';
import { isGymStrengthTemplate } from '../../engine/planning/templateRoles';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';

// An empty app plans nothing until you said what you want, and then the plan comes as a proposal with "Akkoord".
// Made-up data with a fixed date.

const TODAY = '2026-11-02';

async function facts() {
  const [programs, planned, logs, goals] = await Promise.all([ProgramsRepo.getAll(), PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), TrainingGoalsRepo.getAll()]);
  return { programs: programs.length, plannedSessions: planned.length, sessionLogs: logs.length, trainingGoals: goals.length };
}

async function inputFor(answers: StartAnswers, withExisting = false): Promise<{ input: HorizonChangeInput; setup: ReturnType<typeof buildFirstPlan> }> {
  const templates = await SessionTemplatesRepo.getAll();
  const existing = withExisting ? { kind: kindOfExistingGoals(await TrainingGoalsRepo.getAll(), await GoalMilestonesRepo.getAll()) } : undefined;
  const setup = buildFirstPlan(answers, templates, TODAY, undefined, existing);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  return {
    setup,
    input: {
      title: setup.title,
      why: 'Volgt je antwoorden.',
      explanation: 'Test.',
      trigger: 'goal_created',
      program: setup.program,
      goals: setup.goals,
      settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
    },
  };
}

describe('a new app', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts empty: the templates are there, a programme, goal and planning are not', async () => {
    await runBootMigrations({ build: 'test-first-start' });
    expect((await SessionTemplatesRepo.getAll()).length).toBeGreaterThan(5);
    expect(await facts()).toEqual({ programs: 0, plannedSessions: 0, sessionLogs: 0, trainingGoals: 0 });
    expect(isEmptyStart(await facts())).toBe(true);
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([]);
    expect(await MetaRepo.get('seeded')).toBe(true);
    expect(await MetaRepo.get('seededAt')).toBeUndefined();
  });

  it('the planning round plans nothing without a programme, not after a second opening either', async () => {
    await runBootMigrations({ build: 'test-first-start' });
    const result = await syncProgramHorizon();
    expect(result).toMatchObject({ added: 0, swapped: 0, removed: 0 });
    await runBootMigrations({ build: 'test-first-start-2' });
    await syncProgramHorizon();
    expect((await PlannedSessionsRepo.getAll()).length).toBe(0);
  });

  it('the standard programme with planning stays available with the ordinary call (for the tests and the demo)', async () => {
    await seedIfEmpty();
    expect((await ProgramsRepo.getAll()).length).toBe(1);
    expect((await PlannedSessionsRepo.getAll()).length).toBeGreaterThan(50);
    expect(await MetaRepo.get('seededAt')).toBeTruthy();
  });

  it('an existing installation does not change on opening', async () => {
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-existing-1' });
    await syncProgramHorizon();
    const key = async () => JSON.stringify({
      planned: [...(await PlannedSessionsRepo.getAll())].sort((a, b) => a.id.localeCompare(b.id)),
      programs: await ProgramsRepo.getAll(),
      goals: await TrainingGoalsRepo.getAll(),
    });
    const before = await key();
    await seedIfEmpty({ withProgram: false });
    await runBootMigrations({ build: 'test-existing-2' });
    await syncProgramHorizon();
    expect(await key()).toBe(before);
  });

  it('data without a mark is not overwritten and does not count as an empty start', async () => {
    await seedIfEmpty();
    const program = (await ProgramsRepo.getAll())[0];
    await ProgramsRepo.put({ ...program, name: 'Mijn eigen programma' });
    await MetaRepo.set('seeded', false);
    await seedIfEmpty({ withProgram: false });
    expect((await ProgramsRepo.getAll())[0].name).toBe('Mijn eigen programma');
    expect(isEmptyStart(await facts())).toBe(false);
  });
});

describe('the first plan as a proposal with Akkoord', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-first-plan' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([['trek', 4, 2], ['trek', 3, 1], ['race', 3, 1], ['easy', 3, 1], ['fit', 4, 2], ['stronger', 4, 3]] as const)('a new content version keeps the accepted strength: %s with %i days, also after another number and in a block with a length', async (goal, daysPerWeek, count) => {
    const { input } = await inputFor({ ...defaultAnswers(goal), daysPerWeek, ...(goal === 'trek' ? { goalDate: '2027-07-10' } : goal === 'race' ? { goalDate: '2027-04-04' } : {}) });
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
    const templates = await SessionTemplatesRepo.getAll();
    const strength = new Set(templates.filter(isGymStrengthTemplate).map((t) => t.id));
    const perWeek = async () => {
      const weeks = new Map<string, number>();
      for (const s of await PlannedSessionsRepo.getAll()) {
        // A leg day that is a walk so close to the trek still has its place in the plan.
        if (strength.has(s.raceEase?.templateId ?? s.templateId) && s.status !== 'skipped' && s.weekStartDate > TODAY) weeks.set(s.weekStartDate, (weeks.get(s.weekStartDate) ?? 0) + 1);
      }
      return [...weeks].sort().map(([, n]) => n);
    };
    const newVersion = async () => {
      await MetaRepo.set('scheduleVersion', 2);
      await syncTemplateAndScheduleDefinitions();
    };
    const first = await perWeek();
    expect(new Set(first)).toEqual(new Set([count]));
    await newVersion();
    expect(await perWeek()).toEqual(first);

    // Another direction or week budget: the number, the week shape and the rows are accepted together.
    const target = count === 1 ? 2 : count - 1;
    const { weekShape, restDay } = await SettingsRepo.get();
    const reshape = reshapeStrength({ templates, weekShape, restDay, target })!;
    const { items } = strengthPlanItems(reshape, {
      templates, plannedSessions: await PlannedSessionsRepo.getAll(), logs: [], program: (await ProgramsRepo.getAll())[0], today: TODAY, restDay, dailyTimeBudget: undefined, pairing: 'automatic',
    });
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'direction_changed', settings: { weekShape: reshape.shape }, strengthBlock: reshape.strategy, startItems: items }));
    const [block] = await StrengthProgramStrategiesRepo.getAll();
    expect(block.sessionsPerWeek).toBe(target);
    const accepted = await perWeek();
    expect(accepted).toContain(target);
    expect(accepted).not.toEqual(first);
    await newVersion();
    expect(await perWeek()).toEqual(accepted);

    // The same block kept with a length, and rows that the plan laid out itself in a later week.
    await StrengthProgramStrategiesRepo.put({ ...block, plannedBlockWeeks: 8 });
    for (const { lock: _lock, ...row } of await PlannedSessionsRepo.getAll()) if (row.scheduledDate < addDays(TODAY, 84)) await PlannedSessionsRepo.put(row);
    await newVersion();
    expect(await perWeek()).toEqual(accepted);
  });

  it('the proposal writes nothing; Akkoord puts the plan down on the chosen days', async () => {
    const { input, setup } = await inputFor({ ...defaultAnswers('trek'), goalDate: '2027-07-10', daysPerWeek: 4, allowedDays: [2, 4, 6, 7] });
    const plan = await computeHorizonPlan(input);
    expect(plan.proposal.changes.length).toBeGreaterThan(0);
    expect(plan.proposal.changes.every((c) => c.action === 'add')).toBe(true);
    // Only looking: nothing is stored yet.
    expect(await facts()).toEqual({ programs: 0, plannedSessions: 0, sessionLogs: 0, trainingGoals: 0 });
    expect(await GoalMilestonesRepo.getAll()).toEqual([]);

    const result = await applyHorizonPlanNow(plan);
    expect(result.status).toBe('applied');
    expect((await ProgramsRepo.getAll()).length).toBe(1);
    expect((await TrainingGoalsRepo.getAll()).map((g) => g.targetDate)).toEqual(['2027-07-10']);
    expect((await GoalMilestonesRepo.getAll()).length).toBe(setup.milestones.length);
    expect((await StrengthProgramStrategiesRepo.getAll())).toHaveLength(1);
    expect((await GoalEngineConfigRepo.get()).availability.allowedDays).toEqual(['tue', 'thu', 'sat', 'sun']);
    expect(await MetaRepo.get('strengthProgramDefaultSeeded')).toBe(true);
    expect((await SettingsRepo.get()).restDay).toBe(setup.settings.restDay);

    // Four trainings on the days that are possible, and rest on the rest day.
    const planned = await PlannedSessionsRepo.getAll();
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const training = planned.filter((s) => templates.get(s.templateId)?.type !== 'recovery' && s.status !== 'skipped');
    expect(training.length).toBeGreaterThan(40);
    for (const s of training) expect([2, 4, 6, 7]).toContain(isoWeekday(s.scheduledDate));
    const firstFullWeek = training.filter((s) => s.weekStartDate === '2026-11-09');
    expect(firstFullWeek).toHaveLength(4);
    expect(training.some((s) => isoWeekday(s.scheduledDate) === setup.settings.restDay)).toBe(false);
    // Nothing before today.
    expect(planned.every((s) => s.scheduledDate >= TODAY)).toBe(true);
  });

  it('a second planning round after Akkoord changes nothing more', async () => {
    const { input } = await inputFor({ ...defaultAnswers('fit'), daysPerWeek: 3 });
    const plan = await computeHorizonPlan(input);
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    const rows = async () => JSON.stringify([...(await PlannedSessionsRepo.getAll())].sort((a, b) => a.id.localeCompare(b.id)));
    const before = await rows();
    const again = await syncProgramHorizon();
    expect(again).toMatchObject({ added: 0, swapped: 0, removed: 0 });
    expect(await rows()).toBe(before);
  });

  it('right after the first plan there is no reason to revise the strength block', async () => {
    const { input } = await inputFor({ ...defaultAnswers('trek'), goalDate: '2027-07-10' });
    const plan = await computeHorizonPlan(input);
    // "Akkoord" comes later than the questions.
    vi.setSystemTime(new Date(`${TODAY}T08:05:00`));
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    const [strategy] = await StrengthProgramStrategiesRepo.getAll();
    const config = await GoalEngineConfigRepo.get();
    const goals = await TrainingGoalsRepo.getAll();
    // The same comparisons as `runStrengthReviewCheck` in `state/AppDataContext.tsx`.
    expect(goals.some((g) => g.status === 'active' && g.updatedAt > strategy.updatedAt)).toBe(false);
    expect(Boolean(config.updatedAt && config.updatedAt > strategy.updatedAt)).toBe(false);
    expect(strategy.createdAt).toBe(strategy.updatedAt);
  });

  it('the rest of the planning (forecast, week prescription) keeps to the chosen week, also far ahead', async () => {
    const { input } = await inputFor({ ...defaultAnswers('trek'), goalDate: '2027-07-10', daysPerWeek: 4, allowedDays: [2, 4, 6, 7] });
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    // What the app does after that at a cold start: sync, forecast and weekly prescription, twice.
    for (let round = 0; round < 2; round++) {
      await runBootMigrations({ build: `test-m5-${round}` });
      await syncProgramHorizon();
      const planned = await PlannedSessionsRepo.getAll();
      const forecast = computeForecastReplan({ plannedSessions: planned, templates: [...templates.values()], availability: (await GoalEngineConfigRepo.get()).availability, asOf: TODAY });
      const { sessions, unsupported } = applyPlanChangeItems(forecast.proposal.changes, planned);
      expect(unsupported).toEqual([]);
      for (const s of sessions) await PlannedSessionsRepo.put(s);
      // The forecast finds nothing on a day that is not possible.
      expect(forecast.proposal.changes, `ronde ${round}`).toEqual([]);
      await runWeeklyPrescriptionStep(TODAY);
    }
    const open = (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped');
    // Everything, also a rest walk, stands on a day that is possible.
    for (const s of open) expect([2, 4, 6, 7], `${s.templateId} op ${s.scheduledDate}`).toContain(isoWeekday(s.scheduledDate));
    const all = open.filter((s) => templates.get(s.templateId)?.type !== 'recovery');
    const weeks = new Map<string, number>();
    for (const s of all) {
      weeks.set(s.weekStartDate, (weeks.get(s.weekStartDate) ?? 0) + 1);
    }
    // Every full week has four, also in the forecast.
    const fullWeeks = [...weeks.entries()].filter(([w]) => w >= '2026-11-09' && w < addDays(mondayOfWeek('2027-07-10'), -7));
    expect(fullWeeks.length).toBeGreaterThan(30);
    for (const [w, n] of fullWeeks) expect(n, `week ${w}`).toBe(4);
  });

  it('without strength no strength block comes, and the flag keeps the old block away', async () => {
    const { input } = await inputFor({ ...defaultAnswers('fit'), strength: false, daysPerWeek: 3 });
    const plan = await computeHorizonPlan(input);
    await applyHorizonPlanNow(plan);
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([]);
    await runBootMigrations({ build: 'test-first-plan-2' });
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([]);
  });

  it('if something goes wrong on the way, the app is completely empty again', async () => {
    const { input } = await inputFor({ ...defaultAnswers('trek'), goalDate: '2027-07-10' });
    const plan = await computeHorizonPlan(input);
    const sync: typeof syncProgramHorizon = async () => { throw new Error('de ronde faalt'); };
    const result = await applyHorizonPlanNow(plan, { sync });
    expect(result.status).toBe('failed');
    expect(await facts()).toEqual({ programs: 0, plannedSessions: 0, sessionLogs: 0, trainingGoals: 0 });
    expect(await GoalMilestonesRepo.getAll()).toEqual([]);
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([]);
    expect((await GoalEngineConfigRepo.get()).availability.allowedDays).toHaveLength(7);
    expect(isEmptyStart(await facts())).toBe(true);
  });

  it('if a programme exists in the meantime, the proposal has expired and nothing happens', async () => {
    const { input } = await inputFor(defaultAnswers('fit'));
    const plan = await computeHorizonPlan(input);
    await ProgramsRepo.put({ id: 'prog_ander', name: 'Ander', startDate: '2026-11-02', phases: [] });
    const result = await applyHorizonPlanNow(plan);
    expect(result.status).toBe('stale');
    expect(await PlannedSessionsRepo.getAll()).toEqual([]);
  });

  it('"Schema opnieuw laden" and a new content version keep the week you chose', async () => {
    const { input } = await inputFor({ ...defaultAnswers('fit'), daysPerWeek: 3, allowedDays: [2, 4, 6] });
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const days = async () => (await PlannedSessionsRepo.getAll())
      .filter((s) => s.scheduledDate >= '2026-11-09' && templates.get(s.templateId)?.type !== 'recovery')
      .map((s) => isoWeekday(s.scheduledDate));
    await resetScheduleToDefault('next_week');
    expect(new Set(await days())).toEqual(new Set([2, 4, 6]));
    await MetaRepo.set('scheduleVersion', 1);
    await syncTemplateAndScheduleDefinitions();
    expect(new Set(await days())).toEqual(new Set([2, 4, 6]));
  });

  it('a new content version keeps a coming session that already has a log, once and with its log', async () => {
    const { input } = await inputFor({ ...defaultAnswers('fit'), daysPerWeek: 3, allowedDays: [2, 4, 6] });
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
    const coming = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= '2026-11-09').sort((a, b) => (a.scheduledDate < b.scheduledDate ? -1 : 1));
    const done = { ...coming[0], id: 'ps_done_early' };
    const open = { ...coming[1], id: 'ps_still_open' };
    await PlannedSessionsRepo.delete(coming[0].id);
    await PlannedSessionsRepo.delete(coming[1].id);
    await PlannedSessionsRepo.put(done);
    await PlannedSessionsRepo.put(open);
    await SessionLogsRepo.put({ id: 'log_done_early', plannedSessionId: done.id, templateId: done.templateId, completedAt: '2026-11-02T18:00:00.000Z', source: 'manual' } as never);
    await MetaRepo.set('scheduleVersion', 2);
    await syncTemplateAndScheduleDefinitions();
    const after = await PlannedSessionsRepo.getAll();
    expect(after.filter((s) => s.id === done.id)).toHaveLength(1);
    // The pattern does not ask for the same training on that day again, and an open session is still replaced.
    expect(after.filter((s) => s.templateId === done.templateId && s.scheduledDate === done.scheduledDate)).toHaveLength(1);
    expect(after.some((s) => s.id === open.id)).toBe(false);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('a goal already set by hand stays and the plan is laid on it', async () => {
    const handmade = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-14' }, await SessionTemplatesRepo.getAll(), TODAY).goals[0];
    await TrainingGoalsRepo.put(handmade);
    // Without a program nothing happens with that goal: the app must still ask for the first plan.
    expect(await syncProgramHorizon()).toMatchObject({ added: 0 });
    expect(needsFirstPlan({ programs: 0, plannedSessions: 0 })).toBe(true);
    expect(isEmptyStart(await facts())).toBe(false);
    const { input } = await inputFor(defaultAnswers('race'), true);
    const plan = await computeHorizonPlan(input);
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    const goals = await TrainingGoalsRepo.getAll();
    expect(goals).toHaveLength(1);
    expect(goals[0].id).toBe(handmade.id);
    expect((await PlannedSessionsRepo.getAll()).length).toBeGreaterThan(20);
  });

  it('a running race without a trek also plans (the race block), on the chosen days', async () => {
    const { input } = await inputFor({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-14', daysPerWeek: 4 });
    const plan = await computeHorizonPlan(input);
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    expect((await PlannedSessionsRepo.getAll()).length).toBeGreaterThan(20);
    expect((await TrainingGoalsRepo.getAll())[0].name).toBe('10 kilometer');
  });
});
