import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, ProgramsRepo, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { runWeeklyPrescriptionStep } from '../planning/weeklyPrescriptionStep';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { raceBlocks } from '../../engine/running/raceBlock';
import { raceLeadInAdvice } from '../../engine/running/raceLeadInOffer';
import { acceptedLeadIn, isRunTemplate, type RaceLeadIn } from '../../engine/running/raceLeadIn';
import { migrateRaceLeadIn } from '../core/migrations';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import type { PlannedSession } from '../../models/training';
import type { TrainingGoal } from '../../models/goals';
import type { RecentPlanChange } from '../../models/planChange';

// Made up races with a goal time, no main goal and no ladder. Four days a week give two runs, five give three.
const TODAY = '2026-12-16';

async function firstPlan(answers: StartAnswers): Promise<void> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const input: HorizonChangeInput = {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  };
  expect((await applyHorizonPlanNow(await computeHorizonPlan(input), { prime: primePlanningRegisters })).status).toBe('applied');
  // A goal time as you set it in the goal.
  for (const g of await TrainingGoalsRepo.getAll()) {
    if (!g.requirements.some((r) => r.kind === 'targetTime')) await TrainingGoalsRepo.put({ ...g, requirements: [...g.requirements, { id: 'tt', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 50, unit: 'min' }, discipline: 'running' } as never] });
  }
  for (let i = 0; i < 2; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
}

const rows = async () => (await PlannedSessionsRepo.getAll()).map((s) => JSON.stringify(s)).sort();

async function offerNow(today = TODAY) {
  const goals = await TrainingGoalsRepo.getAll();
  const settings = await SettingsRepo.get();
  return raceLeadInAdvice({
    blocks: raceBlocks(goals, undefined, undefined, today), anchor: undefined, today, mode: 'drempel', register: acceptedLeadIn(settings.raceLeadIn, goals, today),
    planned: await PlannedSessionsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(),
  });
}

const input = (entry: RaceLeadIn): HorizonChangeInput => ({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: { raceLeadIn: entry }, leadIn: entry });
const sync = async (times = 2) => { for (let i = 0; i < times; i++) { await primePlanningRegisters(); await syncProgramHorizon(); } };
async function agree(entry: RaceLeadIn) {
  const plan = await computeHorizonPlan(input(entry));
  const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  if (result.status !== 'applied') throw new Error(result.status);
  // What Akkoord wrote is what stays: the next opening adds and changes nothing.
  const written = await rows();
  await sync();
  await runWeeklyPrescriptionStep();
  await sync();
  expect(await rows()).toEqual(written);
  return { plan, result };
}
const race = (over: Partial<StartAnswers> = {}): StartAnswers => ({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 5, beginner: false, ...over });

const HARD = ['tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent', 'tpl_test_run'];
const planned = async () => (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped').sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
const legIds = async () => new Set((await SessionTemplatesRepo.getAll()).filter((t) => t.type === 'strength' && isLegHeavyTemplate(t)).map((t) => t.id));

// What the lapsed preparation left. The days close to the race are calm by a rule of their own (easeGoalDays.ts).
const easedFarFrom = (rows: PlannedSession[], raceDate: string) => rows.filter((s) => s.raceEase && (s.scheduledDate < addDays(raceDate, -7) || s.scheduledDate > addDays(raceDate, 7)));

describe('the preparation of a race, with Akkoord', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i457' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  it('changes nothing before Akkoord, keeps the goal, stays the same on every opening, and goes back whole', async () => {
    await firstPlan(race());
    const before = await rows();
    const [offer] = await offerNow();
    await sync();
    expect(await rows()).toEqual(before);

    const goals = JSON.stringify(await TrainingGoalsRepo.getAll());
    const { plan, result } = await agree(offer.raceLeadIn!);
    expect(await rows()).not.toEqual(before);
    expect(result.addedIds.length).toBe(plan.proposal.changes.filter((c) => c.action === 'add').length);
    expect(JSON.stringify(await TrainingGoalsRepo.getAll())).toBe(goals);
    expect(await offerNow()).toEqual([]);

    const settled = await rows();
    for (let i = 0; i < 3; i++) { await runBootMigrations({ build: 'test-i457' }); await sync(1); }
    expect(await rows()).toEqual(settled);

    await undoPlanChangeNow({
      id: 'u', trigger: 'availability_changed', title: 'Test', lines: [], why: '', before: result.before, addedIds: result.addedIds,
      settingsBefore: result.restore.settings, createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    expect((await SettingsRepo.get()).raceLeadIn).toBeUndefined();
    await sync();
    expect(await rows()).toEqual(before);
  });

  // The rules of the preparation over many plans: other days a week, distances and days of the race.
  const plans = [
    { daysPerWeek: 4 }, { daysPerWeek: 5 }, { daysPerWeek: 6 }, { daysPerWeek: 5, strength: false },
    { daysPerWeek: 5, goalDate: '2027-03-15' }, { daysPerWeek: 6, goalDate: '2027-02-28' }, { daysPerWeek: 5, race: 'half', goalDate: '2027-04-11' },
    { daysPerWeek: 6, race: 'full', goalDate: '2027-05-23' }, { daysPerWeek: 7 }, { daysPerWeek: 5, goalDate: '2027-03-16' }, { daysPerWeek: 5, goalDate: '2027-02-27' },
  ] as Partial<StartAnswers>[];
  it.each(plans)('holds its rules in the plan of %o', async (over) => {
    const answers = race(over);
    await firstPlan(answers);
    const [offer] = await offerNow();
    expect(offer).toBeDefined();
    const { from, raceDate } = offer.raceLeadIn!;
    await agree(offer.raceLeadIn!);
    const all = await planned();
    const legs = await legIds();
    const runIds = new Set((await SessionTemplatesRepo.getAll()).filter(isRunTemplate).map((t) => t.id));
    const byDate = (date: string) => all.filter((s) => s.scheduledDate === date);
    const hard = all.filter((s) => HARD.includes(s.templateId) && s.scheduledDate >= from);
    const before = hard.filter((s) => s.scheduledDate < raceDate);
    expect(before.length).toBeGreaterThan(3);
    for (const [i, s] of before.entries()) if (i > 0) expect(daysBetween(before[i - 1].scheduledDate, s.scheduledDate), s.scheduledDate).toBeGreaterThanOrEqual(2);
    // Descending belongs to a trek, not to a race.
    expect(before.filter((s) => s.templateId === 'tpl_hills_descent')).toEqual([]);
    // Race week and the days before it: no hard run and no heavy legs. The week after: nothing hard.
    expect(before.filter((s) => s.scheduledDate >= mondayOfWeek(raceDate))).toEqual([]);
    expect(all.filter((s) => legs.has(s.templateId) && s.scheduledDate >= addDays(raceDate, -7) && s.scheduledDate <= addDays(raceDate, 6) && s.scheduledDate !== raceDate)).toEqual([]);
    expect(hard.filter((s) => s.scheduledDate > raceDate && s.scheduledDate <= addDays(raceDate, 8))).toEqual([]);
    // One run a day.
    const runs = all.filter((s) => runIds.has(s.templateId) && s.scheduledDate >= from && s.scheduledDate <= addDays(raceDate, 8)).map((s) => s.scheduledDate);
    expect(runs.filter((d, i) => runs.indexOf(d) !== i)).toEqual([]);
    expect(byDate(raceDate).map((s) => s.templateId).filter((id) => id !== 'tpl_herstel')).toEqual(['tpl_race']);
    // Stable on the next openings.
    const settled = await rows();
    await sync();
    expect(await rows()).toEqual(settled);
  });

  it('never puts a hard run on the day after the long run when the week has another day for it', async () => {
    await firstPlan(race());
    const tired = async () => {
      const all = await planned();
      return all.filter((s) => HARD.includes(s.templateId) && s.scheduledDate < '2027-03-13' && all.some((l) => l.templateId === 'tpl_long_run' && addDays(l.scheduledDate, 1) === s.scheduledDate)).length;
    };
    const [offer] = await offerNow();
    await agree(offer.raceLeadIn!);
    expect(await tired()).toBe(0);
  });

  it('a race far away gets its week, and the week after, when the plan arrives there', async () => {
    const raceDate = '2027-06-20';
    await firstPlan(race({ goalDate: raceDate }));
    const [offer] = await offerNow();
    await agree(offer.raceLeadIn!);
    vi.setSystemTime(new Date('2027-05-03T08:00:00'));
    await sync(3);
    const all = await planned();
    const week = (monday: string) => all.filter((s) => mondayOfWeek(s.scheduledDate) === monday && s.templateId !== 'tpl_race').map((s) => s.templateId);
    expect(week('2027-06-14')).toContain('tpl_strides_run');
    expect(week('2027-06-21').length).toBeGreaterThan(2);
    expect([...week('2027-06-14'), ...week('2027-06-21')].filter((id) => HARD.includes(id))).toEqual([]);
  });

  it('a goal proposal names every row that the lapsed preparation changes', async () => {
    await firstPlan(race());
    await agree((await offerNow())[0].raceLeadIn!);
    const [goal] = await TrainingGoalsRepo.getAll();
    const changes = {
      moved: { ...goal, targetDate: '2027-03-27' },
      longer: { ...goal, requirements: goal.requirements.map((q) => (q.kind === 'distance' ? { ...q, target: { ...q.target, amount: 15 } } : q)) },
      exploring: { ...goal, priority: 'verkenning', priorityChosen: true },
    };
    for (const next of Object.values(changes) as TrainingGoal[]) {
      const stored = await PlannedSessionsRepo.getAll();
      const before = new Map(stored.map((s) => [s.id, s]));
      const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [next] });
      const named = new Set(plan.proposal.changes.map((c) => c.plannedSessionId));
      const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
      if (result.status !== 'applied') throw new Error(result.status);
      await sync();
      const after = await PlannedSessionsRepo.getAll();
      expect(easedFarFrom(after, next.targetDate!)).toEqual([]);
      expect(after.filter((s) => { const b = before.get(s.id); return b && (b.templateId !== s.templateId || b.scheduledDate !== s.scheduledDate) && !named.has(s.id); }).map((s) => `${s.scheduledDate} ${s.templateId}`)).toEqual([]);
      // Back to the accepted plan for the next change.
      await TrainingGoalsRepo.put(goal);
      for (const s of after) if (!before.has(s.id)) await PlannedSessionsRepo.delete(s.id);
      for (const s of stored) await PlannedSessionsRepo.put(s);
      await sync();
    }
  });

  it('a second race waits until the week after the first is over', async () => {
    await firstPlan(race({ goalDate: '2027-02-14' }));
    await agree((await offerNow())[0].raceLeadIn!);
    const [goal] = await TrainingGoalsRepo.getAll();
    await TrainingGoalsRepo.put({ ...goal, id: 'second', targetDate: '2027-04-11' } as TrainingGoal);
    await sync();
    vi.setSystemTime(new Date('2027-01-26T08:00:00'));
    await sync(3);
    expect(await offerNow('2027-01-26')).toEqual([]);
    expect((await offerNow('2027-02-23'))[0]?.raceLeadIn?.goalId).toBe('second');
  });

  it('an earlier race that comes later gets no proposal that takes the preparation off this one', async () => {
    await firstPlan(race());
    await agree((await offerNow())[0].raceLeadIn!);
    const [goal] = await TrainingGoalsRepo.getAll();
    await TrainingGoalsRepo.put({ ...goal, id: 'second', targetDate: '2027-02-14' } as TrainingGoal);
    await sync(3);
    expect(await offerNow()).toEqual([]);
  });

  it('only the long run gets the limit, never a hike', async () => {
    await firstPlan(race());
    await agree((await offerNow())[0].raceLeadIn!);
    const [prog] = await ProgramsRepo.getAll();
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const minutes = (id: string) => plannedMinutesOf({ scheduledDate: '2027-03-07' }, templates.get(id)!, prog);
    expect(minutes('tpl_long_run')).toBeLessThanOrEqual(60);
    expect(minutes('tpl_mountain_hike')).toBeGreaterThan(60);
  });

  // Since 2026-12-24-a-change-by-hand-stays-one-change.md: before that the other hard run became easy without a word.
  it('a kind you chose yourself takes no other run of its week along', async () => {
    await firstPlan(race());
    await agree((await offerNow())[0].raceLeadIn!);
    const week = async () => (await planned()).filter((s) => s.weekStartDate === '2027-02-01');
    const before = await week();
    const easy = before.find((s) => s.templateId === 'tpl_easy_run')!;
    await PlannedSessionsRepo.put({ ...easy, templateId: 'tpl_fartlek', lock: { by: 'user', at: '' }, kindFrom: { templateId: 'tpl_easy_run' } as never });
    await sync();
    expect(before.some((s) => HARD.includes(s.templateId))).toBe(true);
    expect((await week()).filter((s) => s.id !== easy.id)).toEqual(before.filter((s) => s.id !== easy.id));
  });

  it('a race that moves gives the old plan back and a new proposal', async () => {
    await firstPlan(race());
    const [offer] = await offerNow();
    await agree(offer.raceLeadIn!);
    const [goal] = await TrainingGoalsRepo.getAll();
    await TrainingGoalsRepo.put({ ...goal, targetDate: '2027-03-27' } as TrainingGoal);
    await sync(3);
    expect(easedFarFrom(await planned(), '2027-03-27')).toEqual([]);
    expect((await offerNow())[0]?.raceLeadIn?.raceDate).toBe('2027-03-27');
  });

  it('a run you fixed yourself stays, and a holiday gets no hard run', async () => {
    await SettingsRepo.set({ leavePeriods: [{ id: 'v1', kind: 'no_training', startDate: '2026-12-21', endDate: '2026-12-27' }] });
    await firstPlan(race());
    const mine = (await planned()).find((x) => x.templateId === 'tpl_hill_intervals' && x.scheduledDate > '2026-12-28')!;
    await PlannedSessionsRepo.put({ ...mine, lock: { by: 'user', at: '' } });
    const [offer] = await offerNow();
    expect(offer.raceLeadIn!.from).toBe('2026-12-28');
    await agree(offer.raceLeadIn!);
    const all = await planned();
    expect(all.find((x) => x.id === mine.id)?.templateId).toBe('tpl_hill_intervals');
    // It counts as the hard run of its week.
    expect(all.filter((x) => mondayOfWeek(x.scheduledDate) === mondayOfWeek(mine.scheduledDate) && HARD.includes(x.templateId)).map((x) => x.id)).toEqual([mine.id]);
    expect(all.filter((x) => HARD.includes(x.templateId) && x.scheduledDate >= '2026-12-21' && x.scheduledDate <= '2026-12-27')).toEqual([]);
  });

  it('a broken register in a backup drops out, a whole register stays', () => {
    const ok = { goalId: 'g', raceDate: '2027-03-13', from: '2026-12-14', choice: 'drempel' };
    expect(migrateRaceLeadIn(ok)).toEqual({ value: ok, skipped: 0 });
    const whole = { ...ok, choice: 'opbouw', km: 10 };
    expect(migrateRaceLeadIn(whole)).toEqual({ value: whole, skipped: 0 });
    expect(migrateRaceLeadIn({ ...whole, km: 'ver' })).toEqual({ value: { ...ok, choice: 'opbouw' }, skipped: 0 });
    expect(migrateRaceLeadIn({ ...ok, from: 'ma' })).toEqual({ skipped: 1 });
  });
});
