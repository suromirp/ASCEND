// What you do by hand to one training changes that training and no other, and undoing it gives back exactly the plan
// from before. Many moves, skips and other kinds, over made-up plans and what happened to them before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IllnessKind } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlanChangeProposal, RecentPlanChange } from '../../models/planChange';
import type { PlannedSession, SessionLog } from '../../models/training';
import { planIllnessChange } from '../../engine/body/illness';
import { mainGoal } from '../../engine/goals/mainGoal';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { patternDays, type PlanPassContext } from '../../engine/planning/planPass';
import { planEndDay } from '../../engine/planning/programLayout';
import { skipSession } from '../../engine/planning/scheduleProposals';
import { idIsTestOrRace } from '../../engine/planning/templateRoles';
import { afterGoalWindows } from '../../engine/running/afterGoalWindows';
import { raceBlocks } from '../../engine/running/raceBlock';
import { movedRow } from '../../engine/running/testMoveRestore';
import { canChangeKind, kindChoices, kindRow } from '../../engine/week/kindChoice';
import { planLeaveChange } from '../../engine/week/leaveProposal';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';
import type { StartGoalKind } from '../../engine/week/weekShape';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalEngineConfigRepo, GoalMilestonesRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { snapshotWritten, undoPlanChangeNow } from '../history/undoPlanChange';
import { writePlanChange } from '../week/planChangeWrite';
import { writeRows } from '../week/planRows';
import { diffFor } from './horizonDiff';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';

const TODAY = '2026-12-10';
const at = (day: string, time = '08:00:00') => vi.setSystemTime(new Date(`${day}T${time}`));

async function open() {
  await primePlanningRegisters();
  const result = await syncProgramHorizon();
  await primePlanningRegisters();
  return result;
}

async function start(kind: StartGoalKind, answers: Partial<StartAnswers>): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers(kind), beginner: false, daysPerWeek: 5, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  for (let i = 0; i < 3; i++) await open();
}

/** Ill on `TODAY` and better again `days` later. */
async function wasIll(kind: IllnessKind, days: number): Promise<void> {
  const step = async (change: Parameters<typeof planIllnessChange>[0], day: string) => {
    at(day);
    const [settings, stored, templates, logs] = await Promise.all([SettingsRepo.get(), PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SessionLogsRepo.getAll()]);
    const plan = planIllnessChange(change, settings.illnessEpisodes ?? [], stored, templates, logs, day);
    if (!plan) throw new Error('no plan');
    expect(await writePlanChange(plan.proposal, { settings: { illnessEpisodes: plan.episodesAfter } })).not.toBe('stale');
    await open();
  };
  await step({ action: 'report', kind }, TODAY);
  await step({ action: 'recover' }, addDays(TODAY, days));
  await open();
}

async function away(kind: LeavePeriod['kind'], startDate: string, endDate: string): Promise<void> {
  const [stored, settings, goals, milestones, templates, programs, config] = await Promise.all([PlannedSessionsRepo.getAll(), SettingsRepo.get(), TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), GoalEngineConfigRepo.get()]);
  const goalDay = planEndDay(goals, milestones, TODAY, settings.afterMainGoal, settings);
  const id = mainGoal(goals, milestones)?.id;
  const restDay = settings.restDay ?? 1;
  let n = 0;
  const context = (leave: LeavePeriod[]): PlanPassContext => ({
    today: TODAY, placeFrom: TODAY, logs: [], templates, program: programs[0], restDay, goalDay, leave, newId: () => `new-${n++}`,
    blocks: raceBlocks(goals, id, goalDay, TODAY, settings), afterGoals: afterGoalWindows(goals, id, goalDay, TODAY, settings),
    dailyTimeBudget: effectiveTimeBudget(config.availability, settings.restDay), sameDayPairingPreference: config.strategy.sameDayPairingPreference,
    slotDays: patternDays(templates, settings, restDay), hikingEnabled: true, leaveAround: 'wide', fixedSports: null, kindAmounts: null, until: addDays(endDate, 21),
  });
  const period: LeavePeriod = { id: 'away', kind, startDate, endDate };
  const plan = planLeaveChange({ mode: 'add', period, existing: [], sessions: stored, logs: [], templates, today: TODAY, context });
  expect(await writePlanChange(plan.proposal, { settings: { leavePeriods: plan.periodsAfter } })).not.toBe('stale');
  for (let i = 0; i < 2; i++) await open();
}

type Rows = Map<string, PlannedSession>;
const all = async (): Promise<Rows> => new Map((await PlannedSessionsRepo.getAll()).map((s) => [s.id, s]));
const differs = (before: Rows, after: Rows, but?: string) => [...new Set([...before.keys(), ...after.keys()])].filter((id) => id !== but && JSON.stringify(before.get(id)) !== JSON.stringify(after.get(id)))
  .map((id) => [before.get(id), after.get(id)].map((s) => (s ? `${s.scheduledDate} ${s.templateId} ${s.status}` : 'none')).join(' > '));

/** Writes one row as your own change does, with what the notice keeps for undo. */
async function byHand(before: PlannedSession, row: PlannedSession): Promise<RecentPlanChange> {
  await writeRows([row]);
  return { id: 'mine', trigger: 'session_moved', title: '', lines: [], why: '', before: [before], addedIds: [], written: await snapshotWritten([before], []), createdAt: new Date().toISOString() };
}

const openTrainings = async (day: string): Promise<PlannedSession[]> => [...(await all()).values()]
  .filter((s) => s.status !== 'skipped' && s.scheduledDate >= day && s.scheduledDate < addDays(day, 14) && !idIsTestOrRace(s.templateId))
  .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id));

/** Every open training of these weeks in turn: to two other days, skipped, and another kind. Each time only that row
 * may differ, also after the app opened again, and undo minutes later gives back every row as it was. */
async function expectOnlyYours(day: string): Promise<Set<string>> {
  const templates = await SessionTemplatesRepo.getAll();
  const reached = new Set<string>();
  const wrong: string[] = [];
  let turn = 0;
  for (const s of await openTrainings(day)) {
    const lock = { by: 'user' as const, at: new Date().toISOString() };
    const days = Array.from({ length: 14 }, (_, i) => addDays(mondayOfWeek(s.scheduledDate), i)).filter((d) => d >= day && d !== s.scheduledDate && d !== s.movedFromDate);
    const to = [0, 1].map((i) => days[(turn * 3 + i * 5) % days.length]);
    turn++;
    const kind = canChangeKind(s, { id: s.templateId }, { logged: false, today: day }) ? kindChoices(s, templates).flatMap((g) => g.choices).at(turn % 2 ? 0 : -1)?.templateId : undefined;
    const rows = [...to.map((d) => movedRow(s, d, lock)), { ...skipSession(s), lock }, ...(kind ? [kindRow(s, kind, lock)] : [])];
    for (const row of rows) {
      const what = `${s.templateId} ${s.scheduledDate} > ${row.templateId} ${row.scheduledDate} ${row.status}`;
      const before = await all();
      at(day, '09:00:00');
      const change = await byHand(s, row);
      await open();
      await open();
      wrong.push(...differs(before, await all(), s.id).map((x) => `${what}, also: ${x}`));
      at(day, '09:03:00');
      await open();
      await undoPlanChangeNow(change);
      await open();
      wrong.push(...differs(before, await all()).map((x) => `${what}, undone: ${x}`));
      if (row.status !== 'skipped') reached.add(String(new Date(`${row.scheduledDate}T12:00:00`).getDay()));
    }
  }
  expect(wrong).toEqual([]);
  return reached;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('one training you change by hand', () => {
  const RACE = { race: '10k' as const, goalDate: '2027-02-20' };
  const FOUR_DAYS = { daysPerWeek: 4, allowedDays: [2, 4, 6, 7] };
  const cases: [string, StartGoalKind, Partial<StartAnswers>, (() => Promise<void>)?, string?][] = [
    ['toward a race', 'race', RACE],
    ['with only four days open', 'race', { ...RACE, ...FOUR_DAYS }],
    ['toward a race close by', 'race', { ...RACE, goalDate: '2027-01-03' }],
    ['toward a trek', 'trek', { goalDate: '2027-05-01' }],
    ['to get stronger', 'stronger', { daysPerWeek: 4 }],
    ['a beginner', 'race', { ...RACE, beginner: true, daysPerWeek: 3 }],
    ['after a day with a fever', 'race', { ...RACE, ...FOUR_DAYS }, () => wasIll('below_neck', 0)],
    ['after three days with a cold', 'race', RACE, () => wasIll('above_neck', 3), '2026-12-13'],
    ['with a holiday next week', 'race', RACE, () => away('no_training', '2026-12-16', '2026-12-19')],
    ['with a week without a gym', 'trek', { goalDate: '2027-05-01' }, () => away('no_gym', '2026-12-14', '2026-12-20')],
  ];
  it.each(cases)('%s: no other training changes, and undo gives the plan back', async (_name, kind, answers, first, day = TODAY) => {
    await start(kind, answers);
    await first?.();
    at(day);
    expect((await expectOnlyYours(day)).size).toBe(7);
  }, 120000);
});

describe('several in a row, over days', () => {
  it('the others stand where they would have stood without your moves', async () => {
    await start('race', { race: '10k', goalDate: '2027-02-20' });
    const put = async (rows: Rows) => {
      const now = await all();
      await Promise.all([...now.keys()].filter((id) => !rows.has(id)).map((id) => PlannedSessionsRepo.delete(id)));
      await writeRows([...rows.values()]);
    };
    const mine = new Set<string>();
    let [untouched, live] = [await all(), await all()];
    for (let i = 0; i < 6; i++) {
      const day = addDays(TODAY, i);
      at(day);
      await put(untouched); await open(); untouched = await all();
      await put(live);
      const s = (await openTrainings(day)).filter((x) => !mine.has(x.id) && x.scheduledDate > day)[i % 4];
      mine.add(s.id);
      await byHand(s, movedRow(s, addDays(s.scheduledDate, i % 2 ? 3 : 8), { by: 'user', at: new Date().toISOString() }));
      for (let n = 0; n < 2; n++) await open();
      live = await all();
      const others = (rows: Rows) => new Map([...rows].filter(([id]) => !mine.has(id)));
      expect(differs(others(untouched), others(live))).toEqual([]);
    }
  }, 60000);
});

describe('taking back what the week check did', () => {
  it.each(['race', 'trek'] as const)('%s: every row is as it was, also after the next openings, and no row counts as your choice', async (kind) => {
    await start(kind, { race: '10k', goalDate: '2027-05-01' });
    // Weeks with a leg day that stands too close to the long training. Not in the week before the goal: there a leg day
    // gets its short version from the goal and not from the week check.
    const calm = addDays('2027-05-01', -7);
    const days = new Map((await PlannedSessionsRepo.getAll()).filter((s) => /long_run|hike|trek/.test(s.templateId)).map((s) => [mondayOfWeek(s.scheduledDate), s.scheduledDate]));
    const close = (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId.startsWith('tpl_lower') && s.scheduledDate > addDays(TODAY, 7))
      .flatMap((s) => { const long = days.get(mondayOfWeek(s.scheduledDate)); return long && long <= calm ? [{ ...s, scheduledDate: addDays(long, -1) }] : []; });
    await writeRows(close);
    const before = await all();
    const { repairs } = await open();
    if (!repairs) throw new Error('the week check had nothing to do');
    expect(repairs.before.length).toBeGreaterThan(5);
    await undoPlanChangeNow({ id: 'check', trigger: 'plan_check', title: '', lines: [], why: '', before: repairs.before, addedIds: repairs.addedIds ?? [], written: await snapshotWritten(repairs.before, repairs.addedIds ?? []), createdAt: new Date().toISOString() });
    const bare = (rows: Rows): Rows => new Map([...rows].map(([id, s]) => { const { lock, ...rest } = s; return [id, lock?.undone ? rest : s]; }));
    expect(differs(before, bare(await all()))).toEqual([]);
    for (let i = 0; i < 3; i++) {
      at(addDays(TODAY, i));
      await open();
      const now = await all();
      expect(differs(before, bare(now))).toEqual([]);
      expect([...now.values()].filter((s) => s.lock?.by === 'user')).toEqual([]);
    }
  }, 60000);

  it('a training the plan had replaced stays when you took back that it went', async () => {
    await start('race', { race: '10k', goalDate: '2027-02-20' });
    const [s] = (await PlannedSessionsRepo.getAll()).filter((x) => x.templateId === 'tpl_upper_a' && x.scheduledDate > addDays(TODAY, 7));
    const now = `${TODAY}T07:00:00.000Z`;
    await PlanChangeProposalsRepo.put({ id: 'p1', trigger: 'weekly_prescription' as PlanChangeProposal['trigger'], issue: '', changes: [{ plannedSessionId: s.id, action: 'remove', reason: '', generatedBy: [] }], alternatives: [], consequences: '', explanation: '', createdAt: now, resolvedAt: now, resolution: 'accepted' });
    await writeRows([{ ...s, status: 'skipped', lock: { by: 'proposal', at: now, proposalId: 'p1' } }]);
    const { repairs } = await open();
    if (!repairs) throw new Error('nothing was replaced');
    expect((await all()).has(s.id)).toBe(false);
    await undoPlanChangeNow({ id: 'check', trigger: 'plan_check', title: '', lines: [], why: '', before: repairs.before, addedIds: repairs.addedIds ?? [], written: await snapshotWritten(repairs.before, repairs.addedIds ?? []), createdAt: now });
    for (let i = 0; i < 2; i++) await open();
    expect((await all()).get(s.id)?.status).toBe('skipped');
  }, 60000);
});

describe('what has another cause, beside a training you moved', () => {
  const seen = (list: readonly PlannedSession[]) => list.filter((s) => s.status !== 'skipped' && s.scheduledDate >= TODAY).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();
  const did = (row: PlannedSession, type: SessionLog['type'], minutes: number) => SessionLogsRepo.put({ id: 'done', plannedSessionId: row.id, templateId: row.templateId, type, completedDate: row.scheduledDate, completedAt: `${row.scheduledDate}T12:00:00.000Z`, variant: 'full', durationMinutes: minutes, source: 'manual' } as SessionLog);
  const byHandTo = async (templateId: string, from: string, to: string): Promise<PlannedSession> => {
    const s = [...(await all()).values()].find((x) => x.templateId === templateId && x.scheduledDate === from);
    if (!s) throw new Error(`no ${templateId} on ${from}`);
    const row = movedRow(s, to, { by: 'user', at: new Date().toISOString() });
    await writeRows([row]);
    for (let i = 0; i < 2; i++) await open();
    return row;
  };

  it.each([['10k', '2027-02-20', '2027-02-27'], ['half', '2027-03-07', '2027-03-14']] as const)('a goal of %s that goes a week later puts no leg day beside it', async (race, from, to) => {
    await start('race', { race, goalDate: from });
    const base = await PlannedSessionsRepo.getAll();
    const goals = await TrainingGoalsRepo.getAll();
    const programs = await ProgramsRepo.getAll();
    const settings = await SettingsRepo.get();
    const legs = base.filter((s) => s.templateId === 'tpl_lower_a' && s.scheduledDate > addDays(TODAY, 7) && s.scheduledDate < addDays(TODAY, 38));
    expect(legs.length).toBeGreaterThan(2);
    for (const s of legs) for (const shift of [-3, 2]) {
      for (const row of await PlannedSessionsRepo.getAll()) await PlannedSessionsRepo.delete(row.id);
      await Promise.all([writeRows(base), ...goals.map((g) => TrainingGoalsRepo.put(g)), ...programs.map((p) => ProgramsRepo.put(p)), SettingsRepo.set(settings)]);
      const mine = await byHandTo(s.templateId, s.scheduledDate, addDays(s.scheduledDate, shift));
      const before = await all();
      const change: HorizonChangeInput = { title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: goals.map((g) => ({ ...g, targetDate: to })) };
      const shown = (await diffFor(change)).run.after;
      expect((await applyHorizonPlanNow(await computeHorizonPlan(change), { prime: primePlanningRegisters })).status).toBe('applied');
      expect(seen(await PlannedSessionsRepo.getAll())).toEqual(seen(shown));
      await open();
      const beside = [...(await all()).values()].filter((x) => x.templateId === 'tpl_lower_a' && x.id !== mine.id && x.status !== 'skipped' && Math.abs(Date.parse(x.scheduledDate) - Date.parse(mine.scheduledDate)) < 2 * 864e5 && before.get(x.id)?.scheduledDate !== x.scheduledDate);
      expect(beside.map((x) => `${x.scheduledDate} beside ${mine.scheduledDate}`)).toEqual([]);
    }
  }, 120000);

  /** Your own move and after it another day for the goal. Gives the days per template from today. */
  async function moveAndGoal(choices: Parameters<typeof start>[1], id: string, from: string, to: string, goalDay: string) {
    await start('race', choices);
    await byHandTo(id, from, to);
    const goals = await TrainingGoalsRepo.getAll();
    const plan = await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: goals.map((g) => ({ ...g, targetDate: goalDay })) });
    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
    await open();
    const rows = [...(await all()).values()].filter((s) => s.status !== 'skipped' && s.scheduledDate >= TODAY);
    return (template: string) => rows.filter((s) => s.templateId === template).map((s) => s.scheduledDate).sort();
  }

  it.each([['2027-01-04', '2027-02-27'], ['2027-01-07', '2027-02-27'], ['2027-01-07', '2027-03-06']])('an upper body day moved to %s and a goal of %s put no leg day right before a tempo run', async (to, goalDay) => {
    const days = await moveAndGoal({ race: '10k', goalDate: '2027-02-20' }, 'tpl_upper_a', '2027-01-05', to, goalDay);
    const tempo = new Set(days('tpl_tempo_run'));
    expect(tempo.size).toBeGreaterThan(0);
    expect(days('tpl_lower_a').filter((d) => tempo.has(d) || tempo.has(addDays(d, 1)))).toEqual([]);
  }, 60000);

  it('an advice that stores at once shows its proposal first when others move beside your own training', async () => {
    await start('race', { race: '10k', goalDate: '2027-02-20' });
    const easier = () => computeHorizonPlan({ title: 'Rustiger instap', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', settings: { reentryWeeks: [{ from: TODAY, until: addDays(TODAY, 6), factor: 0.75 }] } });
    expect((await easier()).besideYours).toBeUndefined();
    await byHandTo('tpl_long_run', '2026-12-13', '2026-12-12');
    const plan = await easier();
    expect(plan.proposal.changes.length).toBeGreaterThan(0);
    expect(plan.besideYours).toBe(true);
  }, 60000);

  it('a move and a new goal keep the test runs', async () => {
    const days = await moveAndGoal({ race: '10k', goalDate: '2027-02-20', daysPerWeek: 4, allowedDays: [2, 4, 6, 7] }, 'tpl_upper_a', '2026-12-29', '2026-12-28', '2027-02-27');
    expect(days('tpl_test_run')).toEqual(expect.arrayContaining(['2026-12-26', '2027-01-30']));
  }, 60000);

  it.each([['10k', '2027-02-20', 'tpl_tempo_run', '2027-02-04', '2027-02-03', '2027-02-27'], ['half', '2027-03-07', 'tpl_long_run', '2027-01-24', '2027-01-30', '2027-02-28']] as const)('%s on %s, %s from %s to %s, goal to %s: no two strength trainings on one day', async (race, goalDate, id, from, to, goalDay) => {
    const days = await moveAndGoal({ race, goalDate }, id, from, to, goalDay);
    expect(days('tpl_lower_a').filter((d) => days('tpl_upper_a').includes(d))).toEqual([]);
  }, 60000);

  it('once you did it, the rest after it counts from the day you did it, with a line in the notice', async () => {
    await start('trek', { goalDate: '2027-03-27' });
    const hike = [...(await all()).values()].filter((s) => s.templateId === 'tpl_mountain_hike').sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
    const day = addDays(hike.scheduledDate, 1);
    const row = await byHandTo(hike.templateId, hike.scheduledDate, day);
    at(day);
    for (let i = 0; i < 2; i++) await open();
    const legs = [...(await all()).values()].find((s) => s.templateId === 'tpl_lower_a' && mondayOfWeek(s.scheduledDate) === mondayOfWeek(day));
    expect(legs?.scheduledDate).toBe(addDays(day, 2));
    await did(row, 'hiking', 240);
    const { repairs } = await open();
    expect((await all()).get(legs?.id ?? '')?.scheduledDate).toBe(addDays(day, 3));
    expect(repairs?.lines.length).toBe(1);
  }, 60000);

  it.each([['tpl_long_run', '2027-01-10', 1], ['tpl_long_run', '2027-01-03', 1], ['tpl_hills_descent', '2027-01-09', 2], ['tpl_hills_descent', '2027-01-09', 3]] as const)('%s of %s done %i days later pulls no heavy legs beside it', async (templateId, from, shift) => {
    await start('race', { race: '10k', goalDate: '2027-02-20' });
    at(addDays(from, -4));
    for (let i = 0; i < 2; i++) await open();
    const day = addDays(from, shift);
    const row = await byHandTo(templateId, from, day);
    at(day);
    for (let i = 0; i < 2; i++) await open();
    const legs = async () => [...(await all()).values()].filter((s) => s.templateId === 'tpl_lower_a' && s.status !== 'skipped' && Math.abs(Date.parse(s.scheduledDate) - Date.parse(day)) < 2 * 864e5).map((s) => s.scheduledDate);
    const before = await legs();
    await did(row, 'cardio', 60);
    for (let i = 0; i < 2; i++) await open();
    expect((await legs()).filter((d) => !before.includes(d))).toEqual([]);
  }, 60000);
});
