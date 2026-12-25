// The accepted preparation of a race on every single day: one opening a day until the week after the race. A test of
// only the day of Akkoord misses what happens once a day of a changed week is past. Made up plans.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { runWeeklyPrescriptionStep } from '../planning/weeklyPrescriptionStep';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { applyRaceBlocks, raceBlocks } from '../../engine/running/raceBlock';
import { raceLeadInAdvice } from '../../engine/running/raceLeadInOffer';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog } from '../../models/training';

const START = '2026-12-16';
const HARD = ['tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent', 'tpl_test_run'];
const race = (over: Partial<StartAnswers> = {}): StartAnswers => ({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 5, beginner: false, ...over });
const label = (s: PlannedSession) => `${s.scheduledDate} ${s.templateId} ${s.plannedMinutes ?? ''}`.trim();
const rows = () => PlannedSessionsRepo.getAll();

async function openOn(day: string): Promise<void> {
  vi.setSystemTime(new Date(`${day}T08:00:00`));
  await runBootMigrations({ build: 'test-daily' });
  for (let i = 0; i < 2; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
    if (i === 0) await runWeeklyPrescriptionStep();
  }
}

const apply = async (input: Partial<HorizonChangeInput>) => {
  const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', ...input } as HorizonChangeInput);
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
};
const withTime = (g: TrainingGoal): TrainingGoal => (g.requirements.some((r) => r.kind === 'targetTime') ? g
  : { ...g, requirements: [...g.requirements, { id: 'tt', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 50, unit: 'min' }, discipline: 'running' } as never] });

async function plan(answers: StartAnswers): Promise<void> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), START, `${START}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  await apply({
    program: setup.program, goals: setup.goals, settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  });
  for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put(withTime(g));
  await openOn(START);
}

async function prepare(): Promise<void> {
  const [offer] = raceLeadInAdvice({
    blocks: raceBlocks(await TrainingGoalsRepo.getAll(), undefined, undefined, START), today: START, mode: 'drempel', register: undefined,
    planned: await rows(), templates: await SessionTemplatesRepo.getAll(),
  });
  await apply({ trigger: 'availability_changed', settings: { raceLeadIn: offer.raceLeadIn }, leadIn: offer.raceLeadIn });
}

const doneOn = async (day: string) => {
  const types = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t.type]));
  for (const s of (await rows()).filter((x) => x.scheduledDate === day && x.status !== 'skipped' && types.get(x.templateId) !== 'recovery')) {
    await SessionLogsRepo.put({ id: `log_${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: types.get(s.templateId), completedDate: day, completedAt: `${day}T18:00:00`, variant: 'full', durationMinutes: 40, rpe: 5, source: 'manual' } as SessionLog);
  }
};

describe('a prepared race, day after day', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${START}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-daily' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  /** Opens every day up to `until`, and gives every change of a row and the tests that stood on their day. */
  async function live(until: string, logged: boolean) {
    const changes: string[] = [];
    let tests = 0;
    let before = new Map((await rows()).map((s) => [s.id, label(s)]));
    for (let day = START; day <= until; day = addDays(day, 1)) {
      await openOn(day);
      const now = await rows();
      for (const s of now) if (s.scheduledDate <= until && before.get(s.id) !== label(s)) changes.push(`${day}: ${before.get(s.id)} -> ${label(s)}`);
      const ids = new Set(now.map((s) => s.id));
      for (const [id, was] of before) if (!ids.has(id) && was.slice(0, 10) <= until) changes.push(`${day}: ${was} gone`);
      before = new Map(now.map((s) => [s.id, label(s)]));
      if (now.some((s) => s.scheduledDate === day && s.status !== 'skipped' && s.templateId === 'tpl_test_run')) tests++;
      if (logged) await doneOn(day);
    }
    return { changes, tests };
  }

  it.each([
    [{}, true], [{ daysPerWeek: 6, race: 'half', goalDate: '2027-03-14' }, false],
  ] as [Partial<StartAnswers>, boolean][])('%o with everything logged %s: nothing moves by itself and both tests come on their day', async (over, logged) => {
    const answers = race(over);
    await plan(answers);
    await prepare();
    expect(await live(addDays(answers.goalDate!, 10), logged)).toEqual({ changes: [], tests: 2 });
  }, 60000);

  it('without the preparation the leg day that made room for a test stays too, once the test is past', async () => {
    await plan(race());
    expect(await live('2027-01-17', true)).toEqual({ changes: [], tests: 1 });
  }, 60000);

  it('without the preparation a test that is skipped, moved or gone never sends the leg day to a day that is over, and no hills follow heavy legs', async () => {
    const lived = async (skipOn: string, change: Partial<PlannedSession> | { race: string | undefined }) => {
      await wipeAllData();
      await openOn(START);
      await plan(race());
      const original = (await rows()).filter((s) => s.scheduledDate >= '2027-01-04' && s.scheduledDate <= '2027-01-10');
      const legs = original.find((s) => s.templateId === 'tpl_lower_a')!;
      const test = original.find((s) => s.templateId === 'tpl_test_run')!;
      await openOn(skipOn);
      if ('race' in change) {
        const [goal] = await TrainingGoalsRepo.getAll();
        if (change.race) await TrainingGoalsRepo.put({ ...goal, targetDate: change.race });
        else await TrainingGoalsRepo.delete(goal.id);
      } else await PlannedSessionsRepo.put({ ...(await rows()).find((s) => s.id === test.id)!, ...change });
      await openOn(skipOn);
      const first = (await rows()).map(label).sort();
      await openOn(skipOn);
      expect((await rows()).map(label).sort()).toEqual(first);
      return { legs: (await rows()).find((s) => s.id === legs.id)!, all: await rows() };
    };
    const skipped = { status: 'skipped' } as const;
    const moved = { status: 'moved', scheduledDate: '2027-01-09' } as const;
    for (const [day, change] of [['2027-01-04', skipped], ['2027-01-07', skipped], ['2027-01-08', skipped], ['2027-01-07', moved], ['2027-01-07', { race: undefined }], ['2027-01-07', { race: '2027-03-27' }]] as const) {
      const { legs, all } = await lived(day, change);
      expect(legs.scheduledDate >= day, `${day}: ${label(legs)}`).toBe(true);
      const next = all.filter((s) => s.scheduledDate === addDays(legs.scheduledDate, 1) && s.status !== 'skipped' && ['tpl_hills_descent', 'tpl_hill_intervals'].includes(s.templateId));
      expect(next.map(label), day).toEqual([]);
    }
  }, 60000);

  it('on the old day of the leg training, with the other training of the swap done, the legs and their quiet Saturday stay', async () => {
    for (const change of ['gone', 'skipped'] as const) {
      await wipeAllData();
      await openOn(START);
      await plan(race({ daysPerWeek: 6 }));
      await openOn('2027-01-06');
      const legs = (await rows()).find((s) => s.templateId === 'tpl_lower_a' && s.weekStartDate === '2027-01-04')!;
      expect(legs.scheduledDate).toBe('2027-01-08');
      await doneOn('2027-01-06');
      if (change === 'gone') await TrainingGoalsRepo.delete((await TrainingGoalsRepo.getAll())[0].id);
      else await PlannedSessionsRepo.put({ ...(await rows()).find((s) => s.templateId === 'tpl_test_run' && s.weekStartDate === '2027-01-04')!, status: 'skipped' });
      for (const day of ['2027-01-06', '2027-01-07', '2027-01-08']) {
        await openOn(day);
        const week = (await rows()).filter((s) => s.weekStartDate === '2027-01-04' && s.status !== 'skipped');
        expect(week.find((s) => s.id === legs.id)?.scheduledDate, `${change} ${day}`).toBe('2027-01-08');
        expect(week.filter((s) => ['tpl_hills_descent', 'tpl_hill_intervals'].includes(s.templateId)).map(label), `${change} ${day}`).toEqual([]);
      }
    }
  }, 60000);

  it('after a holiday the week of a test holds one test, with nothing hard in the days before it or the day after', async () => {
    await plan(race());
    await apply({ settings: { leavePeriods: [{ id: 'h', kind: 'no_training', startDate: '2026-12-24', endDate: '2027-01-03' }] } });
    await openOn(START);
    const week = (await rows()).filter((s) => s.weekStartDate === '2027-01-04' && s.status !== 'skipped');
    expect(week.filter((s) => s.templateId === 'tpl_test_run').map((s) => s.scheduledDate)).toEqual(['2027-01-07']);
    expect(week.filter((s) => HARD.includes(s.templateId) && s.templateId !== 'tpl_test_run').map(label)).toEqual([]);
    expect(week.filter((s) => s.templateId === 'tpl_easy_run')).toHaveLength(1);
    // The test you move to the next week stays the test of this one: the easy run does not become a second.
    const [test] = week.filter((s) => s.templateId === 'tpl_test_run');
    await PlannedSessionsRepo.put({ ...test, scheduledDate: '2027-01-11', weekStartDate: '2027-01-11', movedFromDate: test.scheduledDate, status: 'moved', lock: { by: 'user', at: `${START}T09:00:00` } } as PlannedSession);
    await openOn('2027-01-05');
    const tests = (await rows()).filter((s) => s.templateId === 'tpl_test_run' && s.status !== 'skipped' && s.scheduledDate < '2027-01-18');
    expect(tests.map((s) => s.scheduledDate)).toEqual(['2027-01-11']);
  }, 60000);

  it('a run that a holiday dropped does not count as one you skipped', async () => {
    await plan(race());
    await prepare();
    const hard = (await rows()).find((s) => s.templateId === 'tpl_intervals' && s.scheduledDate < '2027-03-07')!;
    const hardLeft = async (leave?: PlannedSession['leave']) => {
      await PlannedSessionsRepo.put({ ...hard, status: 'skipped', ...(leave ? { leave } : {}) });
      const templates = await SessionTemplatesRepo.getAll();
      const all = await rows();
      const changes = applyRaceBlocks(all.filter((s) => s.status !== 'skipped' && s.scheduledDate >= START), raceBlocks(await TrainingGoalsRepo.getAll(), undefined, undefined, START), templates, () => 'new', null, all, undefined, START);
      const after = new Map(changes.update.map((s) => [s.id, s]));
      return all.map((s) => after.get(s.id) ?? s).filter((s) => s.status !== 'skipped' && mondayOfWeek(s.scheduledDate) === mondayOfWeek(hard.scheduledDate) && HARD.includes(s.templateId)).length;
    };
    expect(await hardLeft()).toBe(0);
    expect(await hardLeft({ role: 'moved' } as PlannedSession['leave'])).toBe(0);
    expect(await hardLeft({ role: 'dropped' } as PlannedSession['leave'])).toBe(1);
  }, 60000);

  it('a hard run you skip does not make another run hard, and a skipped test does not come back', async () => {
    await plan(race());
    await prepare();
    for (const hard of (await rows()).filter((s) => HARD.includes(s.templateId) && s.scheduledDate < '2027-03-07')) {
      const all = await rows();
      const row = all.find((s) => s.id === hard.id)!;
      await PlannedSessionsRepo.put({ ...row, status: 'skipped' });
      await openOn(START);
      const week = (await rows()).filter((s) => mondayOfWeek(s.scheduledDate) === mondayOfWeek(hard.scheduledDate) && s.status !== 'skipped');
      expect(week.filter((s) => HARD.includes(s.templateId)), label(hard)).toEqual([]);
      await PlannedSessionsRepo.put(row);
    }
  }, 60000);

  it('another race gets no hard run in the days around it', async () => {
    await plan(race());
    await prepare();
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.targetDate === '2027-03-13')!;
    for (const date of ['2027-03-06', '2027-02-14']) {
      await TrainingGoalsRepo.put({ ...goal, id: 'second', targetDate: date });
      await openOn(START);
      const near = (await rows()).filter((s) => HARD.includes(s.templateId) && s.scheduledDate >= addDays(date, -6) && s.scheduledDate <= addDays(date, 2));
      expect(near.map(label), date).toEqual([]);
    }
  }, 60000);
});
