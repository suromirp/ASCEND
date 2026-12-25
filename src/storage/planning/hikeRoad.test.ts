import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { templateSport } from '../../engine/history/sports';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { plannedMinutesOf } from '../../engine/planning/substitutions';

// The line on the screen of a trek against the plan itself: at Akkoord, and later when the calendar has moved on and the
// rolling plan has made its new weeks. Made-up profile and dates.

const TODAY = '2027-01-04';
const saturday = (week: number) => addDays(TODAY, 7 * week - 2);
const prime = primePlanningRegisters;
const trek = (week: number, over: Partial<TrainingGoal> = {}): TrainingGoal => ({
  ...buildGoalDraft({ id: 'trek', now: TODAY, tile: 'trek', details: { shelter: 'tent', days: 5, distanceKm: 75, gainM: 3500, lossM: 3500, packKg: 14 }, date: saturday(week), name: 'Tocht', priority: 'top', order: 0 }), ...over,
}) as TrainingGoal;
const inputOf = (input: Partial<HorizonChangeInput>) => ({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', ...input }) as HorizonChangeInput;
const setDay = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open(times = 2): Promise<void> {
  for (let i = 0; i < times; i++) {
    await prime();
    await syncProgramHorizon();
  }
  await prime();
}
async function apply(input: Partial<HorizonChangeInput>, roadTo?: string) {
  const plan = await computeHorizonPlan(inputOf(input), { prime, roadTo });
  expect((await applyHorizonPlanNow(plan, { prime })).status).toMatch(/^(applied|unchanged)$/);
  await open();
  return plan;
}
/** The longest run or hike of every week, read as Week does. */
async function stored(): Promise<Map<string, number>> {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  const out = new Map<string, number>();
  for (const s of await PlannedSessionsRepo.getAll()) {
    const t = templates.get(s.templateId)!;
    const sport = templateSport(t);
    if (s.status === 'skipped' || (sport !== 'running' && sport !== 'hiking')) continue;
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
  await prime();
  const setup = buildFirstPlan({ ...defaultAnswers('improve'), daysPerWeek: 4, beginner: false }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
  void _type; void _date;
  await apply({ program: setup.program, goals: setup.goals, settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } });
});
afterEach(() => vi.useRealTimers());

describe('the road to a trek', () => {
  it('is the plan after Akkoord, up to the week before you leave', async () => {
    const goal = trek(24);
    const { hikeRoad: road, runRoad } = await apply({ goals: [goal] }, goal.id);
    expect(runRoad).toBeUndefined();
    expect(road!.stops).toBe(false);
    expect(road!.weeks.at(-1)!.monday).toBe(addDays(mondayOfWeek(goal.targetDate!), -7));
    const now = await stored();
    for (const w of road!.weeks.slice(0, road!.planned)) expect([w.monday, w.minutes]).toEqual([w.monday, now.get(w.monday) ?? null]);
    const hikes = road!.weeks.filter((w) => w.hike);
    expect(hikes.length).toBeGreaterThan(3);
    expect(Math.max(...hikes.map((w) => w.hike!.metres))).toBeGreaterThan(0);
    // The hikes come after the runs, not before.
    expect(road!.weeks[0].hike).toBeUndefined();
  }, 60000);

  it('past the rows of a rolling plan it is what the plan becomes', async () => {
    const goal = trek(30, { priority: 'verkenning' });
    const { hikeRoad: road } = await apply({ goals: [goal] }, goal.id);
    expect(road!.planned).toBeLessThan(road!.weeks.length);
    for (const [i, week] of road!.weeks.entries()) {
      setDay(week.monday);
      await open();
      if (i >= road!.planned) expect([week.monday, week.minutes]).toEqual([week.monday, (await stored()).get(week.monday) ?? null]);
    }
  }, 60000);

  it('counts what you did this week with the minutes of its log', async () => {
    const [run] = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= TODAY).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    setDay(addDays(TODAY, 6));
    await SessionLogsRepo.put({ id: 'done', plannedSessionId: run.id, sessionTemplateId: run.templateId, type: 'hiking', completedDate: TODAY, durationMinutes: 200, completed: true } as never);
    await prime();
    const goal = trek(24);
    const { hikeRoad: road } = await computeHorizonPlan(inputOf({ goals: [goal] }), { prime, roadTo: goal.id });
    expect(road!.weeks[0]).toMatchObject({ minutes: 200, date: TODAY, walked: true });
    expect(road!.weeks[0].hike).toBeUndefined();
  }, 60000);

  it('knows that another pack changes the hikes, also without a route', async () => {
    const noRoute = (packKg: number) => ({ ...buildGoalDraft({ id: 'trek', now: TODAY, tile: 'trek', details: { shelter: 'tent', packKg }, date: saturday(20), name: 'Tocht', priority: 'top', order: 0 }) });
    await apply({ goals: [noRoute(14)] });
    const same = await computeHorizonPlan(inputOf({ goals: [noRoute(14)] }), { prime, roadTo: 'trek' });
    expect(same.otherHikes).toBeUndefined();
    const heavier = await computeHorizonPlan(inputOf({ goals: [noRoute(18)] }), { prime, roadTo: 'trek' });
    expect(heavier.otherHikes!.rows.length).toBeGreaterThan(3);
    expect(heavier.otherHikes!.pack).toEqual({ was: 15, now: 19 });
    // A hike you did today does not change any more.
    const [first] = heavier.otherHikes!.rows;
    setDay(first.date);
    const later = async () => (await computeHorizonPlan(inputOf({ goals: [noRoute(18)] }), { prime, roadTo: 'trek' })).otherHikes!.rows.map((r) => r.id);
    await prime();
    expect(await later()).toContain(first.id);
    await SessionLogsRepo.put({ id: 'hiked', plannedSessionId: first.id, sessionTemplateId: 'tpl_mountain_hike', type: 'hiking', completedDate: first.date, durationMinutes: 100, completed: true } as never);
    await prime();
    expect(await later()).not.toContain(first.id);
  }, 60000);

  it('asking for the road changes nothing in the plan', async () => {
    const goal = trek(24);
    const strip = ({ proposal, runRoad: _run, hikeRoad: _hike, bigStep: _step, otherHikes: _other, ...plan }: Awaited<ReturnType<typeof computeHorizonPlan>>) => {
      void _run; void _other; void _hike; void _step;
      return JSON.stringify([plan.notes, plan.lengths, plan.counts, plan.input, proposal.changes]);
    };
    const read = async () => JSON.stringify([await PlannedSessionsRepo.getAll(), await ProgramsRepo.getAll(), await TrainingGoalsRepo.getAll(), await SettingsRepo.get()]);
    const before = await read();
    const without = await computeHorizonPlan(inputOf({ goals: [goal] }), { prime });
    const withRoad = await computeHorizonPlan(inputOf({ goals: [goal] }), { prime, roadTo: goal.id });
    expect(without.hikeRoad).toBeUndefined();
    expect(strip(withRoad)).toBe(strip(without));
    expect(await read()).toBe(before);
  }, 60000);
});
