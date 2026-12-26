import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { beginnerStart } from '../../engine/planning/beginnerQuestion';
import { templateSport } from '../../engine/history/sports';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';

// The line on the screen of a running goal against the plan itself: at Akkoord, and later when the calendar has moved
// on and the rolling plan has made its new weeks. Made-up profiles and dates.

const TODAY = '2027-01-04';
const sunday = (week: number) => addDays(TODAY, 7 * week - 1);
const KM: Record<string, number> = { '10k': 10, half: 21.1, marathon: 42.2 };
const race = (variant: string, week: number, over: Partial<TrainingGoal> = {}): TrainingGoal => ({
  id: `race-${variant}`, name: 'Wedstrijd', kind: 'run_race', status: 'active', priority: 'top', priorityChosen: true, targetDate: sunday(week), createdAt: TODAY, updatedAt: TODAY,
  details: { variant, distanceKm: KM[variant] }, requirements: [{ id: `${variant}-d`, kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: KM[variant], unit: 'km' }, discipline: 'running' }], ...over,
}) as TrainingGoal;

const setDay = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));
async function open(times = 2): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}
const inputOf = (input: Partial<HorizonChangeInput>) => ({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', ...input }) as HorizonChangeInput;
async function apply(input: Partial<HorizonChangeInput>, roadTo?: string) {
  const plan = await computeHorizonPlan(inputOf(input), { prime: primePlanningRegisters, roadTo });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toMatch(/^(applied|unchanged)$/);
  await open();
  return plan;
}
async function start(more: Partial<StartAnswers> = {}): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('improve'), daysPerWeek: 4, beginner: false, ...more }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
  void _type; void _date;
  await apply({ program: setup.program, goals: setup.goals, settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } });
}
// Read as Week does: the stored rows with the registers of the app, from `from` on.
async function stored(from = ''): Promise<Map<string, number>> {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  const out = new Map<string, number>();
  for (const s of await PlannedSessionsRepo.getAll()) {
    const t = templates.get(s.templateId)!;
    if (s.status === 'skipped' || templateSport(t) !== 'running' || t.id === 'tpl_race' || s.scheduledDate < from) continue;
    const monday = mondayOfWeek(s.scheduledDate);
    out.set(monday, Math.max(out.get(monday) ?? 0, plannedMinutesOf(s, t, program)));
  }
  return out;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  setDay(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

// Every run of the week before `monday` done, at the length it showed on its own day.
async function trainWeekBefore(monday: string): Promise<void> {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  const runs = (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped' && s.templateId !== 'tpl_race' && s.scheduledDate >= todayISO() && s.scheduledDate < monday && templateSport(templates.get(s.templateId)!) === 'running');
  const lengths = runs.map((s) => plannedMinutesOf(s, templates.get(s.templateId)!, program));
  for (const [i, s] of runs.entries()) await SessionLogsRepo.put({ id: `log-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: 'cardio', sport: 'running', completedDate: s.scheduledDate, durationMinutes: lengths[i], completed: true } as never);
}

// A log that goes back further than a month: from then on the runs you did are the measure.
const ranBefore = async (): Promise<void> => {
  for (const [i, days] of [45, 24, 17, 10, 3].entries()) await SessionLogsRepo.put({ id: `before-${i}`, templateId: 'tpl_long_run', type: 'cardio', sport: 'running', completedDate: addDays(TODAY, -days), durationMinutes: 50, completed: true } as never);
};

// Every Monday until the race the app opens, without a log, or with every run done. `ran` gets a race day that was run.
async function weekByWeek(plan: Awaited<ReturnType<typeof apply>>, { ran, trains }: { ran?: string; trains?: true } = {}): Promise<void> {
  const road = plan.runRoad!;
  // Nothing is logged here, so of the week of today only what is still to come counts.
  const now = await stored(todayISO());
  for (const w of road.weeks.slice(0, road.planned)) expect([w.monday, w.minutes]).toEqual([w.monday, now.get(w.monday) ?? null]);
  for (const [i, week] of road.weeks.entries()) {
    if (trains && i > 0) await trainWeekBefore(week.monday);
    setDay(week.monday);
    if (ran && ran < week.monday && ran >= addDays(week.monday, -7)) {
      const row = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_race' && s.scheduledDate === ran)!;
      await SessionLogsRepo.put({ id: 'ran', plannedSessionId: row.id, sessionTemplateId: 'tpl_race', type: 'cardio', completedDate: ran, durationMinutes: 60, completed: true } as never);
    }
    await open();
    if (i >= road.planned) expect([week.monday, week.minutes]).toEqual([week.monday, (await stored()).get(week.monday) ?? null]);
  }
}

describe('the road to a running race', () => {
  it('is the plan after Akkoord, and past it what the plan becomes', async () => {
    await start();
    const goal = race('half', 28);
    const plan = await apply({ goals: [goal] }, goal.id);
    const road = plan.runRoad!;
    expect(road.weeks).toHaveLength(27);
    expect(road.stops).toBe(false);
    expect(road.weeks.at(-1)!.monday).toBe(addDays(mondayOfWeek(goal.targetDate!), -7));
    expect(road.planned).toBeGreaterThanOrEqual(12);
    expect(road.planned).toBeLessThan(27);
    await weekByWeek(plan);
  }, 60000);

  it('without strength, with six days and a marathon far away', async () => {
    await start({ strength: false, daysPerWeek: 6 });
    const goal = race('marathon', 36);
    await weekByWeek(await apply({ goals: [goal] }, goal.id));
  }, 60000);

  it('for a beginner: first walking and jogging, then running', async () => {
    await start({ beginner: true });
    const goal = race('10k', 24);
    const settings = await SettingsRepo.get();
    const calm = beginnerStart({ settings, goals: [goal], logs: [], templates: await SessionTemplatesRepo.getAll(), today: TODAY, milestones: [], program: (await ProgramsRepo.getAll())[0] });
    const plan = await apply({ goals: [goal], settings: calm.settings, notes: calm.lines }, goal.id);
    expect(plan.runRoad!.weeks[0].walkJog).toBe(true);
    expect(plan.runRoad!.weeks.at(-1)!.walkJog).toBeUndefined();
    await weekByWeek(plan);
  }, 60000);

  it('for a runner with a log, who does every run', async () => {
    await ranBefore();
    await start();
    const goal = race('half', 28);
    await weekByWeek(await apply({ goals: [goal] }, goal.id), { trains: true });
  }, 60000);

  it('with another race on the way that you run', async () => {
    await ranBefore();
    await start();
    const first = race('10k', 20, { priority: 'voortop' });
    await apply({ goals: [first] });
    const goal = race('half', 30);
    const plan = await apply({ goals: [goal] }, goal.id);
    expect(plan.runRoad!.planned).toBeLessThan(20);
    await weekByWeek(plan, { ran: first.targetDate, trains: true });
  }, 60000);

  it('halfway a week, with a race inside the weeks of the plan', async () => {
    await start();
    setDay(addDays(TODAY, 10));
    await open();
    const goal = race('10k', 9);
    const plan = await apply({ goals: [goal] }, goal.id);
    expect(plan.runRoad!.planned).toBe(plan.runRoad!.weeks.length);
    await weekByWeek(plan);
  }, 60000);

  it('a run that is done keeps the minutes you ran, whatever the goal becomes, and Akkoord changes nothing behind you', async () => {
    await start();
    for (let week = 1; week <= 12; week++) {
      setDay(addDays(TODAY, 7 * week));
      await open();
    }
    // Thursday, with the long run of this week done early and the easier runs of Monday to Wednesday missed.
    const monday = addDays(TODAY, 7 * 12);
    const today = addDays(monday, 3);
    setDay(today);
    await open();
    const rows = await PlannedSessionsRepo.getAll();
    const long = rows.filter((s) => s.templateId === 'tpl_long_run');
    const log = (id: string, plannedSessionId: string, completedDate: string, durationMinutes: number) => SessionLogsRepo.put({ id, plannedSessionId, type: 'cardio', completedDate, durationMinutes, completed: true } as never);
    await log('last', long.find((s) => mondayOfWeek(s.scheduledDate) === addDays(monday, -7))!.id, addDays(monday, -1), 81);
    await log('this', long.find((s) => mondayOfWeek(s.scheduledDate) === monday)!.id, addDays(monday, 1), 75);
    const behind = async () => JSON.stringify([(await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate < today).sort((a, b) => a.id.localeCompare(b.id)), await SessionLogsRepo.getAll()]);
    const was = await behind();
    for (const [variant, week] of [['marathon', 24], ['half', 24], ['10k', 24], ['10k', 14]] as const) {
      const goal = { ...race(variant, week), id: 'race' };
      const plan = await computeHorizonPlan(inputOf({ goals: [goal] }), { prime: primePlanningRegisters, roadTo: 'race' });
      expect([variant, week, plan.runRoad!.weeks[0]]).toEqual([variant, week, { monday, date: addDays(monday, 1), minutes: 75 }]);
    }
    // A race you ran this week is no step of the build-up.
    await PlannedSessionsRepo.put({ ...rows[0], id: 'raced', templateId: 'tpl_race', scheduledDate: addDays(monday, 2), weekStartDate: monday });
    await log('race', 'raced', addDays(monday, 2), 120);
    const afterRace = await computeHorizonPlan(inputOf({ goals: [{ ...race('10k', 24), id: 'race' }] }), { prime: primePlanningRegisters, roadTo: 'race' });
    expect(afterRace.runRoad!.weeks[0].minutes).toBe(75);
    await PlannedSessionsRepo.delete('raced');
    await SessionLogsRepo.delete('race');
    await apply({ goals: [race('marathon', 24)] }, 'race-marathon');
    expect(await behind()).toBe(was);
  }, 60000);

  it('a moved race draws its new road, and nothing is stored before Akkoord', async () => {
    await start();
    const goal = race('half', 20);
    await apply({ goals: [goal] });
    const before = JSON.stringify([await PlannedSessionsRepo.getAll(), await ProgramsRepo.getAll(), await TrainingGoalsRepo.getAll(), await SettingsRepo.get()]);
    const moved = { ...goal, targetDate: sunday(30) };
    const plan = await computeHorizonPlan(inputOf({ goals: [moved], trigger: 'goal_changed' }), { prime: primePlanningRegisters, roadTo: goal.id });
    expect(JSON.stringify([await PlannedSessionsRepo.getAll(), await ProgramsRepo.getAll(), await TrainingGoalsRepo.getAll(), await SettingsRepo.get()])).toBe(before);
    expect(plan.runRoad!.raceDate).toBe(sunday(30));
    await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    await open();
    await weekByWeek(plan);
  }, 60000);

  it('says that it stops when the main goal lies behind you and is not closed', async () => {
    const setup = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: sunday(8), beginner: false }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
    const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
    void _type; void _date;
    await apply({ program: setup.program, goals: setup.goals, settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } });
    setDay(addDays(sunday(8), 9));
    await open();
    const goal = race('half', 30, { priority: 'voortop' });
    const plan = await apply({ goals: [goal] }, goal.id);
    expect(plan.runRoad).toMatchObject({ weeks: [], planned: 0, stops: true });
  }, 60000);

  it('stops where the plan stops: at the main goal', async () => {
    const setup = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: sunday(20), beginner: false }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
    const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
    void _type; void _date;
    await apply({ program: setup.program, goals: setup.goals, settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } });
    const goal = race('half', 30, { priority: 'voortop' });
    const plan = await apply({ goals: [goal] }, goal.id);
    const road = plan.runRoad!;
    expect(road.stops).toBe(true);
    expect(road.planned).toBe(road.weeks.length);
    expect(road.weeks.at(-1)!.monday < sunday(20)).toBe(true);
    const now = await stored();
    for (const w of road.weeks) expect([w.monday, w.minutes]).toEqual([w.monday, now.get(w.monday) ?? null]);
  }, 60000);
});
