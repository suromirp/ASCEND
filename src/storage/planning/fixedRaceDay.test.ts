import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, TrainingGoalsRepo, syncProgramHorizon, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { inputAgain } from './weekendConsent';
import { snapshotWritten, undoPlanChangeNow } from '../history/undoPlanChange';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { primePlanningRegisters } from '../../state/planningSync';
import { WHAT_STAYS } from '../../engine/goals/horizonChange';
import { movedRow } from '../../engine/running/testMoveRestore';
import type { PlannedSession } from '../../models/training';
import { idHasRole } from '../../engine/planning/templateRoles';
import { addDays } from '../../utils/dates';
import type { TrainingGoal } from '../../models/goals';

// A race day you fixed yourself never leaves the plan without your answer. Made-up profile: a trek with a 10 km on the
// way, whose race day has your lock.

const TODAY = '2026-12-22';
const TREK = '2027-07-24';
const RACE = '2027-04-18';
const LATER = '2027-05-09';
const LOCK = { by: 'user' as const, at: `${TODAY}T08:00:00.000Z` };

const raceDays = async () => (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === 'tpl_race').map((s) => s.scheduledDate).sort();
const raceRow = async () => (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_race')!;
const raceGoal = async () => (await TrainingGoalsRepo.getAll()).find((g) => g.targetDate === RACE)!;
const weekend = async () => (await PlannedSessionsRepo.getAll())
  .filter((s) => ['2027-04-17', RACE, '2027-04-19'].includes(s.scheduledDate) && s.status !== 'skipped')
  .map((s) => `${s.scheduledDate} ${s.templateId}`).sort();
async function open(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
}
async function change(patch: Partial<TrainingGoal>, more: Partial<HorizonChangeInput> = {}) {
  return computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [{ ...(await raceGoal()), ...patch } as TrainingGoal], ...more });
}
const accept = async (plan: Awaited<ReturnType<typeof change>>) => {
  const done = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  if (done.status !== 'applied') throw new Error(done.status);
  return done;
};
const fix = async (patch: Partial<PlannedSession> = { lock: LOCK }) => PlannedSessionsRepo.put({ ...(await raceRow()), ...patch });
const GONE: Partial<TrainingGoal> = { status: 'archived', targetDate: undefined };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test-i604' });
  await primePlanningRegisters();
  const templates = await SessionTemplatesRepo.getAll();
  const trek = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: TREK, beginner: false }, templates, TODAY, `${TODAY}T08:00:00.000Z`);
  const race = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, beginner: false }, templates, TODAY, `${TODAY}T08:00:00.000Z`);
  await accept(await computeHorizonPlan({
    title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', program: trek.program, settings: trek.settings,
    goals: [...trek.goals, ...race.goals.map((g) => ({ ...g, priority: 'voortop' as const, priorityChosen: true as const, planRole: 'secondary' as const }))],
    firstPlan: { milestones: trek.milestones, strategy: trek.strategy, allowedDays: trek.allowedDays, restDay: trek.settings.restDay },
  }));
  await open(2);
  expect(await raceDays()).toEqual([RACE]);
});
afterEach(() => vi.useRealTimers());

describe('a race day you fixed whose goal becomes a trek', () => {
  it.each(['keep', 'drop'] as const)('asks about the day and names the smaller hiking weekend, and %s keeps what the plan got meanwhile', async (choice) => {
    await fix();
    const { weekendStep: _step, ...older } = (await ProgramsRepo.getAll())[0];
    void _step;
    await ProgramsRepo.put(older);
    const plan = await change({ kind: 'trek_hut', details: { days: 6 }, requirements: [], targetDate: LATER });
    const [asked] = plan.asksRaces!;
    expect(asked.date).toBe(RACE);
    expect(plan.weekendsAdded).toBe(true);
    // While the question is open the program changes.
    const ownRun = { from: '2026-12-21', longest: 90 };
    await ProgramsRepo.put({ ...older, ownRun });
    const again = await computeHorizonPlan({ ...inputAgain(plan), ...(choice === 'drop' ? { dropRaces: [asked.id] } : { dropRaces: [], keepRaces: [asked.id] }) });
    expect(again.asksRaces).toBeUndefined();
    expect(again.alwaysAsk).toBe(true);
    const done = await accept(again);
    const [program] = await ProgramsRepo.getAll();
    expect(program.ownRun).toEqual(ownRun);
    expect(program.weekendStep).toBeDefined();
    expect((await raceDays()).includes(RACE)).toBe(choice === 'keep');
    expect(done.restore.program?.weekendStep).toBeUndefined();
  });
});

describe('a race day you fixed whose goal goes', () => {
  it.each([['is archived', GONE], ['loses its date', { status: 'paused' as const, targetDate: undefined }]])('asks when the goal %s, and stays without an answer', async (_name, patch) => {
    await fix();
    const plan = await change(patch);
    expect(plan.asksRaces?.map((r) => r.date)).toEqual([RACE]);
    expect(plan.proposal.changes.some((c) => c.action === 'remove' && c.fromDate === RACE)).toBe(false);
  });

  it('stays when you say so, also after the next openings, and the proposal names it', async () => {
    await fix();
    const plan = await change(GONE, { dropRaces: [] });
    expect(plan.asksRaces).toBeUndefined();
    expect(plan.notes.filter((n) => n.includes('blijft staan'))).toHaveLength(1);
    await accept(plan);
    const then = await weekend();
    await open(3);
    expect(await raceDays()).toEqual([RACE]);
    expect((await raceRow()).lock).toEqual(LOCK);
    expect(await weekend()).toEqual(then);
    // Nothing comes on the race day beside it, and no hard training right before it.
    expect(then.filter((r) => r.startsWith(RACE))).toEqual([`${RACE} tpl_race`]);
  });

  it('is not asked about again at the next change', async () => {
    await fix();
    await accept(await change(GONE, { dropRaces: [] }));
    const trek = (await TrainingGoalsRepo.getAll()).find((g) => g.targetDate === TREK)!;
    const next = await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [{ ...trek, targetDate: '2027-08-07' }] });
    expect(next.asksRaces).toBeUndefined();
    expect(next.proposal.changes.some((c) => c.fromDate === RACE)).toBe(false);
  });

  it('goes when you say so, its days fill up as for a race you did not fix, and undo brings it back with its lock', async () => {
    const free = await change(GONE);
    expect(free.asksRaces).toBeUndefined();
    await fix();
    const row = await raceRow();
    const plan = await change(GONE, { dropRaces: [row.id] });
    expect(plan.proposal.consequences).toContain('gaat weg, zoals je koos.');
    expect(plan.proposal.consequences).not.toContain(WHAT_STAYS);
    const same = (p: typeof plan) => p.proposal.changes.map((c) => [c.action, c.fromDate, c.toDate, c.templateId, c.newSessionDraft?.templateId]);
    expect(same(plan)).toEqual(same(free));
    const done = await accept(plan);
    expect(await raceDays()).toEqual([]);
    if (done.status !== 'applied') return;
    await undoPlanChangeNow({
      id: plan.proposal.id, trigger: 'goal_changed', title: 'x', lines: [], why: 'x', before: done.before, addedIds: done.addedIds,
      written: await snapshotWritten(done.before, done.addedIds), goalsBefore: done.restore.goals, createdAt: LOCK.at,
    });
    expect(await raceRow()).toEqual(row);
  });

  it('asks when the race gets another day; the old day stays beside the new one until you answer', async () => {
    await fix();
    const plan = await change({ targetDate: LATER });
    expect(plan.asksRaces).toEqual([{ id: (await raceRow()).id, date: RACE, moves: true }]);
    await accept(await change({ targetDate: LATER }, { dropRaces: [(await raceRow()).id] }));
    await open(2);
    expect(await raceDays()).toEqual([LATER]);
  });

  it('one you moved to another day stays the race of its goal: no second one comes, and its goal asks about it', async () => {
    const day = '2027-04-25';
    await PlannedSessionsRepo.put(movedRow(await raceRow(), day, LOCK));
    await open(3);
    expect(await raceDays()).toEqual([day]);
    expect((await change(GONE)).asksRaces?.map((r) => r.date)).toEqual([day]);
    await accept(await change(GONE, { dropRaces: [(await raceRow()).id] }));
    await open(2);
    expect(await raceDays()).toEqual([]);
  });

  it.each([['is archived', GONE], ['goes elsewhere', { targetDate: LATER }], ['goes back', { targetDate: RACE }]])('one whose goal followed to the new day is asked about when that goal %s', async (_name, patch) => {
    const day = '2027-04-25';
    await PlannedSessionsRepo.put(movedRow(await raceRow(), day, LOCK));
    await open(1);
    await applyHorizonPlanNow(await change({ targetDate: day }), { prime: primePlanningRegisters });
    await open(1);
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.targetDate === day)!;
    const plan = await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [{ ...goal, ...patch } as TrainingGoal] });
    expect(plan.asksRaces?.map((r) => r.date)).toEqual([day]);
  });

  it('moving one takes nothing away on or before the new day without a word', async () => {
    const day = '2027-04-22';
    const before = (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId !== 'tpl_race').map((s) => s.id);
    await PlannedSessionsRepo.put(movedRow(await raceRow(), day, LOCK));
    for (let i = 0; i < 3; i++) {
      await primePlanningRegisters();
      const run = await syncProgramHorizon();
      expect(run.removed).toBe(0);
    }
    const after = new Set((await PlannedSessionsRepo.getAll()).map((s) => s.id));
    expect(before.filter((id) => !after.has(id))).toEqual([]);
  });

  it.each(['2027-04-28', '2027-05-01'])('one moved to %s keeps new heavy legs off the day before', async (day) => {
    const heavy = (rows: PlannedSession[]) => rows.filter((s) => s.scheduledDate === addDays(day, -1) && s.status !== 'skipped' && idHasRole(s.templateId, 'before_race_out')).map((s) => s.id);
    const was = heavy(await PlannedSessionsRepo.getAll());
    await PlannedSessionsRepo.put(movedRow(await raceRow(), day, LOCK));
    await open(2);
    expect(heavy(await PlannedSessionsRepo.getAll()).filter((id) => !was.includes(id))).toEqual([]);
  });

  it('one whose goal followed leaves its old day free for a new goal', async () => {
    const day = '2027-04-25';
    await PlannedSessionsRepo.put(movedRow(await raceRow(), day, LOCK));
    const goal = await raceGoal();
    await applyHorizonPlanNow(await change({ targetDate: day }), { prime: primePlanningRegisters });
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', goals: [{ ...goal, id: 'goal_new' }] }), { prime: primePlanningRegisters });
    await open(2);
    expect(await raceDays()).toEqual([RACE, day]);
  });

  it('one moved onto the day of another race does not come back on its old day', async () => {
    const goal = await raceGoal();
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', goals: [{ ...goal, id: 'goal_two', targetDate: LATER }] }), { prime: primePlanningRegisters });
    await open(1);
    expect(await raceDays()).toEqual([RACE, LATER]);
    const first = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_race' && s.scheduledDate === RACE)!;
    await PlannedSessionsRepo.put(movedRow(first, LATER, LOCK));
    await open(2);
    expect(await raceDays()).toEqual([LATER, LATER]);
  });

  it.each(['first', 'second'])('two races that both move give two race days, the %s one moved first', async (order) => {
    const goal = await raceGoal();
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', goals: [{ ...goal, id: 'goal_two', targetDate: LATER }] }), { prime: primePlanningRegisters });
    await open(1);
    const on = async (date: string) => (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_race' && s.scheduledDate === date)!;
    const [first, second] = [await on(RACE), await on(LATER)];
    const further = addDays(LATER, 7);
    const moves: [PlannedSession, string][] = [[first, LATER], [second, further]];
    for (const [row, to] of order === 'first' ? moves : moves.reverse()) {
      await PlannedSessionsRepo.put(movedRow(row, to, LOCK));
      await open(1);
    }
    await open(2);
    expect(await raceDays()).toEqual([LATER, further]);
  });

  it('undo of keeping one you moved gives the day it came from back', async () => {
    await PlannedSessionsRepo.put(movedRow(await raceRow(), '2027-04-25', LOCK));
    const row = await raceRow();
    const plan = await change(GONE, { dropRaces: [], keepRaces: [row.id] });
    const done = await accept(plan);
    expect((await raceRow()).movedFromDate).toBeUndefined();
    await undoPlanChangeNow({
      id: plan.proposal.id, trigger: 'goal_changed', title: 'x', lines: [], why: 'x', before: done.before, addedIds: done.addedIds,
      written: await snapshotWritten(done.before, done.addedIds), goalsBefore: done.restore.goals, createdAt: LOCK.at,
    });
    expect(await raceRow()).toEqual(row);
    await open(2);
    expect(await raceDays()).toEqual(['2027-04-25']);
  });

  it('one you moved and kept leaves its old day free for a new goal', async () => {
    await PlannedSessionsRepo.put(movedRow(await raceRow(), '2027-04-25', LOCK));
    const goal = await raceGoal();
    await accept(await change(GONE, { dropRaces: [], keepRaces: [(await raceRow()).id] }));
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', goals: [{ ...goal, id: 'goal_new' }] }), { prime: primePlanningRegisters });
    await open(2);
    expect(await raceDays()).toEqual([RACE, '2027-04-25']);
  });

  it('a silent opening never takes it, also when the goal went without a proposal', async () => {
    await fix();
    await TrainingGoalsRepo.put({ ...(await raceGoal()), ...GONE } as TrainingGoal);
    await open(3);
    expect(await raceDays()).toEqual([RACE]);
  });

  it('a race you skipped or did not fix is not asked about', async () => {
    expect((await change(GONE)).asksRaces).toBeUndefined();
    await fix({ status: 'skipped', lock: LOCK });
    expect((await change(GONE)).asksRaces).toBeUndefined();
  });

  it('another label for the same day asks nothing', async () => {
    await fix();
    expect((await change({ priority: 'verkenning', priorityChosen: true, planRole: 'track' })).asksRaces).toBeUndefined();
  });
});

// A week the plan reaches later gets the ordinary pattern, and a race without a goal has no block of its own there.
describe('a race day you kept, on a working day', () => {
  it.each([['2027-03-03'], ['2027-06-09'], ['2027-06-17']])('%s: nothing else comes on it and no heavy legs the day before', async (day) => {
    await wipeAllData();
    await runBootMigrations({ build: 'test-i604-week' });
    await primePlanningRegisters();
    const setup = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: day, beginner: false, daysPerWeek: 5 }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
    await accept(await computeHorizonPlan({
      title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', program: setup.program, settings: setup.settings, goals: setup.goals,
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
    }));
    await open(2);
    await fix();
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.targetDate === day)!;
    await accept(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_removed', goals: [{ ...goal, ...GONE } as TrainingGoal], dropRaces: [] }));
    for (const now of [TODAY, '2027-02-01', addDays(day, -14)]) {
      vi.setSystemTime(new Date(`${now}T08:00:00`));
      await open(2);
      const rows = (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped');
      expect(rows.filter((s) => s.scheduledDate === day).map((s) => s.templateId)).toEqual(['tpl_race']);
      expect(rows.filter((s) => s.scheduledDate === addDays(day, -1) && ['tpl_lower_a', 'tpl_lower_b', 'tpl_hill_intervals', 'tpl_hills_descent'].includes(s.templateId))).toEqual([]);
    }
  }, 60_000);
});
