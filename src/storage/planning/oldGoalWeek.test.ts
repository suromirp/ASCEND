import { it, expect, beforeEach, afterEach, describe, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { primePlanningRegisters } from '../../state/planningSync';
import { raceBlocks } from '../../engine/running/raceBlock';
import { raceLeadInAdvice } from '../../engine/running/raceLeadInOffer';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { TrainingGoal } from '../../models/goals';

// The plan ends on the day of the main goal, so nothing stood on the rest of that week. When the goal moves to a later
// day it becomes a week like any other. Made-up profiles.

const TODAY = '2026-12-22';
const START = '2026-12-21';
const saturday = (week: number) => addDays(START, 7 * week + 5);
const OLD = saturday(31);
const OLD_WEEK = mondayOfWeek(OLD);

async function open(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
}
const inWeek = async (week: string) => (await PlannedSessionsRepo.getAll())
  .filter((s) => s.status !== 'skipped' && mondayOfWeek(s.scheduledDate) === week)
  .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
const daysIn = async (week: string) => [...new Set((await inWeek(week)).map((s) => s.scheduledDate))];

async function start(beginner: boolean): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: OLD, beginner }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: setup.settings,
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  await open(2);
}
const moveTo = async (day: string) => {
  const goal = (await TrainingGoalsRepo.getAll())[0];
  return computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [{ ...goal, targetDate: day }] });
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test-i581' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe.each([['a beginner', true], ['somebody who trains', false]])('%s whose trek moves later', (_name, beginner) => {
  it('gets the weekend of the old week back, in the proposal and after Akkoord', async () => {
    await start(beginner);
    expect((await ProgramsRepo.getAll())[0].planEnd).toBe(OLD);
    expect((await daysIn(OLD_WEEK)).some((d) => d >= OLD)).toBe(false);
    const plan = await moveTo(saturday(35));
    // Computing the proposal writes nothing.
    expect((await daysIn(OLD_WEEK)).some((d) => d >= OLD)).toBe(false);
    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    await open(3);
    const next = addDays(OLD_WEEK, 7);
    expect((await daysIn(OLD_WEEK)).map((d) => addDays(d, 7))).toEqual(await daysIn(next));
    expect((await inWeek(OLD_WEEK)).some((s) => s.scheduledDate === addDays(OLD, 1))).toBe(true);
    expect((await ProgramsRepo.getAll())[0].planEnd).toBe(saturday(35));
    // The new week of the goal ends before its day.
    expect((await daysIn(mondayOfWeek(saturday(35)))).some((d) => d >= saturday(35))).toBe(false);
  });

  it('leaves a day that you skipped there empty', async () => {
    await start(beginner);
    const own = { id: 'ps_own', templateId: 'tpl_easy_run', scheduledDate: addDays(OLD, 1), weekStartDate: OLD_WEEK, status: 'skipped' as const, order: 9, lock: { by: 'user' as const, at: `${TODAY}T08:00:00.000Z` } };
    await PlannedSessionsRepo.put(own);
    await applyHorizonPlanNow(await moveTo(saturday(35)), { prime: primePlanningRegisters });
    await open(2);
    expect((await inWeek(OLD_WEEK)).filter((s) => s.scheduledDate === own.scheduledDate)).toEqual([]);
  });
});

it.each([[true, 0], [false, 1]])('own strength trainings in the old week: %s, then the pattern adds %i strength', async (own, expected) => {
  await start(false);
  // The trek leaves on a Thursday, and the week shape has strength on the Friday after it.
  const thursday = addDays(OLD_WEEK, 3);
  await SettingsRepo.set({ weekShape: { days: { tpl_upper_a: 1, tpl_lower_a: 3, tpl_upper_b: 5, tpl_long_run: 7 } } });
  await applyHorizonPlanNow(await moveTo(thursday), { prime: primePlanningRegisters });
  await open(2);
  if (own) {
    const upper = (await SessionTemplatesRepo.getAll()).find((t) => t.id === 'tpl_upper_a')!;
    await SessionTemplatesRepo.put({ ...upper, id: 'tpl_kb_x_1', defaultDayOfWeek: undefined });
    for (const s of (await inWeek(OLD_WEEK)).filter((x) => x.templateId === 'tpl_upper_a')) await PlannedSessionsRepo.put({ ...s, templateId: 'tpl_kb_x_1' });
  }
  await applyHorizonPlanNow(await moveTo(saturday(35)), { prime: primePlanningRegisters });
  await open(2);
  expect((await inWeek(OLD_WEEK)).filter((s) => s.templateId === 'tpl_upper_b')).toHaveLength(expected);
});

it('a trek that has come fills nothing after its day', async () => {
  await start(false);
  vi.setSystemTime(new Date(`${OLD}T08:00:00`));
  await open();
  await applyHorizonPlanNow(await moveTo(saturday(35)), { prime: primePlanningRegisters });
  await open(2);
  expect((await inWeek(OLD_WEEK)).filter((s) => s.scheduledDate >= OLD)).toEqual([]);
});

it('a damaged day of the old goal does not stop the planning', async () => {
  await start(false);
  const program = (await ProgramsRepo.getAll())[0];
  await ProgramsRepo.put({ ...program, planEnd: 'soon' });
  await open(2);
  expect((await ProgramsRepo.getAll())[0].planEnd).toBe(OLD);
});

// A race that is no main goal has a row of its own on its day; long runs and leg days left their place around it.
describe.each([['a beginner', true], ['somebody who trains', false]])('%s with a race whose goal goes', (_name, beginner) => {
  const RACE_WEEK = addDays(START, 42);
  const startRace = async (raceDay: string) => {
    const setup = buildFirstPlan({ ...defaultAnswers('race'), goalDate: raceDay, beginner }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
    const plan = await computeHorizonPlan({
      title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: setup.settings,
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
    });
    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    await open(2);
  };
  const change = {
    later: (day: string) => ({ targetDate: addDays(day, 35) }),
    archived: () => ({ status: 'archived' as const, targetDate: undefined }),
    paused: () => ({ status: 'paused' as const, targetDate: undefined }),
  };

  it.each([['later', 6], ['archived', 6], ['paused', 6], ['later', 2], ['archived', 2], ['paused', 2]] as const)('%s, race on day %i: its week gets every day of the week back', async (how, offset) => {
    const day = addDays(RACE_WEEK, offset);
    await startRace(day);
    expect((await inWeek(RACE_WEEK)).filter((s) => s.scheduledDate === day).map((s) => s.templateId)).toEqual(['tpl_race']);
    const goal = (await TrainingGoalsRepo.getAll())[0];
    const plan = await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [{ ...goal, ...change[how](day) }] });
    expect((await inWeek(RACE_WEEK)).some((s) => s.templateId === 'tpl_race')).toBe(true);
    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    await open(3);
    expect((await inWeek(RACE_WEEK)).some((s) => s.templateId === 'tpl_race')).toBe(false);
    expect((await daysIn(RACE_WEEK)).map((d) => addDays(d, 14))).toEqual(await daysIn(addDays(RACE_WEEK, 14)));
    // Every place of the week is there once.
    const ids = (await inWeek(RACE_WEEK)).map((s) => s.templateId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('a race you skipped yourself frees nothing, also not at later openings', async () => {
    const day = addDays(RACE_WEEK, 6);
    await startRace(day);
    const race = (await inWeek(RACE_WEEK)).find((s) => s.templateId === 'tpl_race')!;
    await PlannedSessionsRepo.put({ ...race, status: 'skipped', lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    const before = await inWeek(RACE_WEEK);
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_removed', goals: [{ ...goal, ...change.archived() }] }), { prime: primePlanningRegisters });
    await open(3);
    expect((await inWeek(RACE_WEEK)).map((s) => s.id).sort()).toEqual(before.map((s) => s.id).sort());
  });

  it('a race whose day has come frees nothing', async () => {
    const day = addDays(RACE_WEEK, 3);
    await startRace(day);
    vi.setSystemTime(new Date(`${day}T08:00:00`));
    await open(2);
    const before = (await inWeek(RACE_WEEK)).filter((s) => s.templateId !== 'tpl_race').map((s) => s.id).sort();
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [{ ...goal, ...change.later(day) }] }), { prime: primePlanningRegisters });
    await open(3);
    expect((await inWeek(RACE_WEEK)).filter((s) => s.templateId !== 'tpl_race').map((s) => s.id).sort()).toEqual(before);
  });

  it('a holiday over the old race week fills nothing, there or in the week after', async () => {
    const day = addDays(RACE_WEEK, 2);
    await startRace(day);
    await SettingsRepo.set({ leavePeriods: [{ id: 'lv_1', kind: 'no_training', startDate: addDays(RACE_WEEK, 1), endDate: addDays(RACE_WEEK, 4) }] });
    await open(2);
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_removed', goals: [{ ...goal, ...change.archived() }] }), { prime: primePlanningRegisters });
    await open(3);
    const after = (await inWeek(addDays(RACE_WEEK, 7))).map((s) => s.templateId);
    expect(new Set(after).size).toBe(after.length);
    expect((await inWeek(RACE_WEEK)).filter((s) => s.scheduledDate >= addDays(RACE_WEEK, 1) && s.scheduledDate <= addDays(RACE_WEEK, 4))).toEqual([]);
  });
});

it('a goal that goes earlier and then later leaves no week with only the training you skipped', async () => {
  await start(false);
  const week = mondayOfWeek(saturday(28));
  const legs = (await inWeek(week)).find((s) => s.templateId === 'tpl_lower_a')!;
  await PlannedSessionsRepo.put({ ...legs, status: 'skipped', lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
  await applyHorizonPlanNow(await moveTo(saturday(26)), { prime: primePlanningRegisters });
  await open(2);
  expect(await inWeek(week)).toEqual([]);
  await applyHorizonPlanNow(await moveTo(saturday(35)), { prime: primePlanningRegisters });
  await open(2);
  expect((await inWeek(week)).length).toBeGreaterThan(2);
  expect((await inWeek(week)).some((s) => s.templateId === 'tpl_lower_a')).toBe(false);
});

it('a goal that changed without a proposal adds nothing by itself; the next proposal names those days', async () => {
  await start(false);
  const before = await daysIn(OLD_WEEK);
  const goal = (await TrainingGoalsRepo.getAll())[0];
  await TrainingGoalsRepo.put({ ...goal, targetDate: saturday(35) });
  await open(2);
  expect(await daysIn(OLD_WEEK)).toEqual(before);
  expect((await ProgramsRepo.getAll())[0].planEnd).toBe(OLD);
  const plan = await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [] });
  expect(plan.proposal.changes.some((c) => c.action === 'add' && c.toDate! >= OLD && c.toDate! <= addDays(OLD_WEEK, 6))).toBe(true);
});

describe('a race of somebody who trains, in week 13', () => {
  const week = addDays(START, 84);
  const HARD = ['tpl_tempo_run', 'tpl_test_run', 'tpl_hill_intervals', 'tpl_intervals'];
  const hardIn = async () => (await inWeek(week)).filter((s) => HARD.includes(s.templateId));

  async function startRace(day: string, daysPerWeek: number, change: (goals: TrainingGoal[]) => TrainingGoal[] = (g) => g): Promise<void> {
    const setup = buildFirstPlan({ ...defaultAnswers('race'), goalDate: day, beginner: false, daysPerWeek }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
    const plan = await computeHorizonPlan({
      title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: change(setup.goals), settings: setup.settings,
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
    });
    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    await open(2);
  }
  async function accept(input: Pick<HorizonChangeInput, 'goals' | 'settings' | 'leadIn'>): Promise<void> {
    const plan = await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', ...input });
    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    await open(3);
  }

  // The Saturday after a race was easy for the recovery. When the race moves it is itself again, so the week does not
  // get two hard runs of one kind.
  it.each([[5, 5], [5, 28], [6, 5], [6, 14], [6, 28]])('%i days a week, a Thursday race that moves %i days: one hard run of a kind', async (daysPerWeek, by) => {
    const day = addDays(week, 3);
    await startRace(day, daysPerWeek);
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await accept({ goals: [{ ...goal, targetDate: addDays(day, by) }] });
    const hard = (await hardIn()).map((s) => s.templateId);
    expect(new Set(hard).size).toBe(hard.length);
  });

  it.each(['archived', 'later'] as const)('the week of another race gets nothing when a race near it is %s', async (how) => {
    const day = week;
    const other = addDays(day, -3);
    await startRace(day, 5, (goals) => [...goals, { ...goals[0], id: 'goal_other', name: 'Other', targetDate: other }]);
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.id !== 'goal_other')!;
    const before = (await inWeek(mondayOfWeek(other))).map((s) => s.id).sort();
    await accept({ goals: [how === 'archived' ? { ...goal, status: 'archived', targetDate: undefined } : { ...goal, targetDate: addDays(day, 14) }] });
    expect((await inWeek(mondayOfWeek(other))).map((s) => s.id).sort()).toEqual(before);
  });

  it('a hard run under an accepted preparation comes back when the race is archived', async () => {
    await startRace(addDays(week, 1), 5, (goals) => goals.map((g) => (g.requirements.some((r) => r.kind === 'targetTime') ? g
      : { ...g, requirements: [...g.requirements, { id: 'tt', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 115, unit: 'min' }, discipline: 'running' }] } as TrainingGoal)));
    const [offer] = raceLeadInAdvice({
      blocks: raceBlocks(await TrainingGoalsRepo.getAll(), undefined, undefined, TODAY), today: TODAY, mode: 'drempel', register: undefined,
      planned: await PlannedSessionsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(),
    });
    await accept({ settings: { raceLeadIn: offer.raceLeadIn }, leadIn: offer.raceLeadIn });
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await accept({ goals: [{ ...goal, status: 'archived', targetDate: undefined }] });
    expect((await inWeek(week)).find((s) => s.scheduledDate === addDays(week, 5))?.templateId).toBe('tpl_hill_intervals');
  });
});

// A trek as main goal and a race a few days after it.
async function startTrekAndRace(trek: string, race: string): Promise<TrainingGoal> {
  const setup = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: trek, beginner: false, daysPerWeek: 5 }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const other = buildFirstPlan({ ...defaultAnswers('race'), goalDate: race, beginner: false, daysPerWeek: 5 }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  await applyHorizonPlanNow(await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: [...setup.goals, ...other.goals], settings: setup.settings,
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  }), { prime: primePlanningRegisters });
  await open(2);
  return (await TrainingGoalsRepo.getAll()).find((g) => g.targetDate === trek)!;
}

it.each([14, 21, 28])('a trek that moves %i days, with a race just after its old day: no leg day right after the race at the next opening', async (by) => {
  const old = '2027-04-13';
  const race = '2027-04-17';
  const goal = await startTrekAndRace(old, race);
  await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [{ ...goal, targetDate: addDays(old, by) }] }), { prime: primePlanningRegisters });
  const legs = async () => (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === 'tpl_lower_a' && s.status !== 'skipped' && [addDays(race, 1), addDays(race, 2)].includes(s.scheduledDate));
  expect(await legs()).toEqual([]);
  await open(2);
  expect(await legs()).toEqual([]);
});
it.each([['2027-04-15', 7], ['2027-04-17', 5], ['2027-04-18', 4]])('what you accept is what you get: a trek of %s with a race %i days later, moved four weeks', async (old, gap) => {
  const goal = await startTrekAndRace(old, addDays(old, gap));
  const plan = await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [{ ...goal, targetDate: addDays(old, 28) }] });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  const accepted = await PlannedSessionsRepo.getAll();
  await open(2);
  expect(await PlannedSessionsRepo.getAll()).toEqual(accepted);
});
