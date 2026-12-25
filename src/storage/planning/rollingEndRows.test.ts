import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, SessionTemplatesRepo, syncProgramHorizon, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { snapshotWritten, undoPlanChangeNow } from '../history/undoPlanChange';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import type { PlannedSession } from '../../models/training';

// A plan with only a 10 km rolls: it has no end day and ends on the day after that race. Made-up rows stand past that
// end. A test or race stays there only with a lock of yours or with a race goal that still exists.
const TODAY = '2026-12-14';
const RACE = '2027-04-18';
const LOCK = { by: 'user' as const, at: `${TODAY}T08:00:00.000Z` };

const row = (id: string, templateId: string, scheduledDate: string, weekStartDate: string, extra: Partial<PlannedSession> = {}): PlannedSession =>
  ({ id, templateId, scheduledDate, weekStartDate, status: 'planned', order: 0, ...extra });

const PAST_END: PlannedSession[] = [
  row('test', 'tpl_test_run', '2027-06-16', '2027-06-14'),
  row('test_locked', 'tpl_test_run', '2027-06-23', '2027-06-21', { lock: LOCK }),
  row('race_no_goal', 'tpl_race', '2027-07-03', '2027-06-28'),
  row('race_no_goal_locked', 'tpl_race', '2027-07-10', '2027-07-05', { lock: LOCK }),
  row('easy', 'tpl_easy_run', '2027-07-13', '2027-07-12'),
  row('skipped_system', 'tpl_easy_run', '2027-07-20', '2027-07-19', { status: 'skipped' }),
  row('skipped_yours', 'tpl_easy_run', '2027-07-27', '2027-07-26', { status: 'skipped', lock: LOCK }),
];
const IDS = new Set(PAST_END.map((s) => s.id));

const goalChange: HorizonChangeInput = { title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: [] };

async function racePlan(): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings,
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  });
  expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
  await syncProgramHorizon();
  await syncProgramHorizon();
}

const pastEnd = async () => (await PlannedSessionsRepo.getAll()).filter((s) => IDS.has(s.id)).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
const kinds = async () => Object.fromEntries((await pastEnd()).map((s) => [s.id, s.templateId]));
const raceDay = async () => (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate === RACE).map((s) => s.templateId);

describe('tests and races past the end of a rolling plan', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-rolling-end' });
    await racePlan();
    for (const s of PAST_END) await PlannedSessionsRepo.put(s);
  });
  afterEach(() => vi.useRealTimers());

  it('the proposal takes a loose test, a race without a goal and the rows of the system; what you locked stays, and so does the race of a goal', async () => {
    const plan = await computeHorizonPlan(goalChange);
    expect(plan.proposal.changes.filter((c) => c.action === 'remove').map((c) => c.plannedSessionId).sort()).toEqual(['easy', 'race_no_goal', 'test']);
    expect((await applyHorizonPlanNow(plan)).status).toBe('applied');
    expect(await kinds()).toEqual({ test_locked: 'tpl_test_run', race_no_goal_locked: 'tpl_race', skipped_yours: 'tpl_easy_run' });
    expect(await raceDay()).toEqual(['tpl_race']);
  }, 120_000);

  it('a second proposal and the sync find nothing more', async () => {
    await applyHorizonPlanNow(await computeHorizonPlan(goalChange));
    expect((await computeHorizonPlan(goalChange)).proposal.changes).toEqual([]);
    expect((await syncProgramHorizon()).removed).toBe(0);
  }, 120_000);

  it('undo puts every row back as it was', async () => {
    const plan = await computeHorizonPlan(goalChange);
    const done = await applyHorizonPlanNow(plan);
    if (done.status !== 'applied') throw new Error(done.status);
    await undoPlanChangeNow({
      id: plan.proposal.id, trigger: 'goal_changed', title: 'Test', lines: [], why: 'Test.', before: done.before, addedIds: done.addedIds,
      written: await snapshotWritten(done.before, done.addedIds), createdAt: LOCK.at,
    });
    expect((await pastEnd()).map((s) => s.id)).toEqual(PAST_END.map((s) => s.id));
    expect(await kinds()).toEqual(Object.fromEntries(PAST_END.map((s) => [s.id, s.templateId])));
  }, 120_000);

  it('the sync alone cleans nothing up past the end, but the race block already takes a race without a goal or lock and makes the loose test an easy run', async () => {
    await syncProgramHorizon();
    expect(await kinds()).toEqual({
      test: 'tpl_easy_run', test_locked: 'tpl_test_run', race_no_goal_locked: 'tpl_race', easy: 'tpl_easy_run', skipped_system: 'tpl_easy_run', skipped_yours: 'tpl_easy_run',
    });
  }, 120_000);
});
