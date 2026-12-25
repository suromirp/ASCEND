import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalDetails } from '../../models/goals';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { buildGoalDraft, type AddTileId } from '../../engine/goals/goalDraft';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { beginnerStart, hikesJoin, wishesNeedAnswer, withBeginnerStart } from '../../engine/planning/beginnerQuestion';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { planUpdateAdvice, planUpdateConsent } from '../../engine/planning/planUpdateOffer';
import { raceLadderOf } from '../../engine/running/ladderRaces';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, daysBetween } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData, type AppSettings } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';

// A beginner after the ladder: the long run that keeps growing in steps, and every kind of race. Made-up profiles.

const TODAY = '2026-12-22';
const START = '2026-12-21';
/** `weekday` 0 is Monday, `week` 1 the first. */
const dayOf = (week: number, weekday: number) => addDays(START, 7 * (week - 1) + weekday);
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}

async function start(answers: Partial<StartAnswers>, settings: Partial<AppSettings> = {}): Promise<string[]> {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), beginner: true, daysPerWeek: 4, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}), ...settings },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  await open(2);
  return plan.notes;
}

interface Row { id: string; date: string; tpl: string; t: SessionTemplate; minutes: number }
async function rows(): Promise<Row[]> {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.status !== 'skipped')
    .map((s) => ({ id: s.id, date: s.scheduledDate, tpl: s.templateId, t: byId.get(s.templateId)!, minutes: plannedMinutesOf(s, byId.get(s.templateId)!, program) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

const LONG = new Set(['tpl_long_run', 'tpl_walk_jog_long']);

/** The long training of every week as Week shows it in that week, with or without a log of what was done. */
async function longRunsWeekByWeek(weeks: number, race: string, logs: boolean): Promise<number[]> {
  const out: number[] = [];
  for (let week = 1; week <= weeks; week++) {
    const monday = dayOf(week, 0);
    at(week === 1 ? TODAY : monday);
    await open();
    const mine = (await rows()).filter((r) => r.date >= monday && r.date < addDays(monday, 7));
    for (const r of mine) if (LONG.has(r.tpl) && r.date < race) out.push(r.minutes);
    if (logs) {
      for (const r of mine) {
        await SessionLogsRepo.put({ id: `log-${r.id}`, templateId: r.tpl, plannedSessionId: r.id, type: r.t.type, completedDate: r.date, completedAt: `${r.date}T10:00:00.000Z`, variant: 'full', durationMinutes: r.minutes, source: 'manual' } as unknown as SessionLog);
      }
    }
  }
  return out;
}

// One step of 110 percent on 5 minutes, or 5 minutes at least.
const step = (minutes: number) => Math.max(Math.round((minutes * 1.1) / 5) * 5, Math.round(minutes / 5) * 5 + 5);

const facts = async (today = TODAY) => ({
  settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(),
  today, milestones: [], program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(),
});
const goalOf = (tile: AddTileId, date: string | undefined, details: GoalDetails = {}) => buildGoalDraft({ id: 'extra', now: `${TODAY}T08:00:00.000Z`, tile, details, date, name: '', priority: 'top', order: 1 });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('the long run after the ladder', () => {
  for (const [race, weeks, weekday] of [['full', 20, 0], ['full', 20, 6], ['full', 24, 1], ['full', 32, 6], ['full', 52, 6], ['half', 18, 3], ['half', 32, 6], ['10k', 14, 1], ['10k', 40, 5]] as const) {
    for (const logs of [false, true]) {
      it(`never leaps, and the warning names what the plan gives: ${race} in week ${weeks}, day ${weekday}, ${logs ? 'every training' : 'nothing'} logged`, async () => {
        const day = dayOf(weeks, weekday);
        const notes = await start({ race, goalDate: day });
        const long = await longRunsWeekByWeek(weeks, day, logs);
        long.forEach((minutes, i) => {
          if (i > 0) expect(minutes, `week ${i + 1}: ${long.join(' ')}`).toBeLessThanOrEqual(step(Math.max(40, ...long.slice(Math.max(0, i - 4), i))));
        });
        const named = /Je langste training voor je wedstrijd is ongeveer (\d+) minuten/.exec(notes.join(' '))?.[1];
        if (named) expect(Number(named)).toBe(Math.max(...long));
        if (race === 'full') expect(named !== undefined).toBe(weeks < 30);
      }, 60000);
    }
  }

  it('has nothing long on the two days before a race, and no hills in the six days before it', async () => {
    for (const weekday of [0, 1, 2, 6]) {
      at(TODAY);
      await wipeAllData();
      await runBootMigrations({ build: 'test' });
      await primePlanningRegisters();
      const race = dayOf(22, weekday);
      await start({ race: 'half', goalDate: race, daysPerWeek: 5 });
      at(addDays(race, -12));
      await open(2);
      const before = (await rows()).filter((r) => r.date < race && daysBetween(r.date, race) <= 6);
      for (const r of before) {
        const say = `${weekday}: ${r.date} ${r.tpl} ${r.minutes}`;
        if (daysBetween(r.date, race) <= 2 && r.t.type !== 'strength' && r.t.type !== 'recovery') expect(r.minutes, say).toBeLessThanOrEqual(30);
        expect(['tpl_hill_intervals', 'tpl_hills_descent'], say).not.toContain(r.tpl);
      }
    }
  });
});

describe('a trail run and a triathlon', () => {
  for (const [tile, details, minutes] of [['trail', { distanceKm: 25, gainM: 900 }, 204], ['trail', { distanceKm: 25, gainM: 900, expectedMinutes: 240 }, 240], ['triathlon', { variant: 'sprint' }, 105], ['triathlon', { variant: 'olympisch' }, 195]] as [AddTileId, GoalDetails, number][]) {
    for (const [week, weekday] of [[9, 5], [14, 6], [20, 0], [30, 2]] as const) {
      it(`${tile} ${JSON.stringify(details)} in week ${week}, day ${weekday}, has its day and calm days around it`, async () => {
        await start({ goal: 'fit', daysPerWeek: 5 });
        const day = dayOf(week, weekday);
        const known = await facts();
        const goal = goalOf(tile, day, details);
        const calm = beginnerStart({ ...known, goals: [...known.goals, goal] });
        expect(calm.settings.calmLadder).toBe('gentle');
        const plan = await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [goal], settings: calm.settings, notes: calm.lines });
        await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
        await open(2);
        at(addDays(day, -13));
        await open(2);
        const all = await rows();
        expect(all.filter((r) => r.date === day).map((r) => [r.tpl, r.minutes])).toEqual([['tpl_race', minutes]]);
        for (const r of all) {
          const after = daysBetween(day, r.date);
          const say = `${r.date} ${r.tpl}`;
          if (r.t.type === 'strength' && isLegHeavyTemplate(r.t)) expect(after >= -6 && after <= 7, say).toBe(false);
          if (['tpl_tempo_run', 'tpl_intervals', 'tpl_test_run', 'tpl_hill_intervals', 'tpl_hills_descent'].includes(r.tpl)) expect(after >= -6 && after <= 14, say).toBe(false);
        }
        // The next opening changes nothing.
        const was = JSON.stringify(await PlannedSessionsRepo.getAll());
        await open();
        expect(JSON.stringify(await PlannedSessionsRepo.getAll())).toBe(was);
      });
    }
  }

  it('brings nothing for somebody without the ladder', async () => {
    await start({ goal: 'fit', beginner: false, daysPerWeek: 5 });
    const day = dayOf(9, 5);
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [goalOf('trail', day, { distanceKm: 25 })] }), { prime: primePlanningRegisters });
    await open(2);
    expect((await rows()).some((r) => r.tpl === 'tpl_race')).toBe(false);
  });
});

describe('a ladder from before the steps', () => {
  it('keeps its plan until the offer on Vandaag is accepted, and joins with a trail run', async () => {
    const race = dayOf(32, 6);
    await start({ race: 'full', goalDate: race }, { calmLadder: 'hikes' });
    at(dayOf(18, 0));
    await open(2);
    const known = await facts(dayOf(18, 0));
    const offer = planUpdateAdvice({ ...known, responded: () => false });
    expect(offer.map((a) => a.planUpdate)).toEqual(['ladder']);
    expect(planUpdateAdvice({ ...known, responded: (id) => id === offer[0].id })).toEqual([]);
    const joins = hikesJoin({ ...known, goal: goalOf('trail', dayOf(26, 6), { distanceKm: 20 }) });
    expect(joins?.settings).toEqual({ calmLadder: 'steady' });
    expect(joins?.lines.join(' ')).toContain('Een trailrun of triathlon krijgt een eigen dag');
    const longest = async () => Math.max(...(await rows()).filter((r) => LONG.has(r.tpl) && r.date === dayOf(25, 6)).map((r) => r.minutes));
    expect(await longest()).toBe(180);
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'T', why: 'T', explanation: 'T', trigger: 'availability_changed', settings: planUpdateConsent('ladder', dayOf(18, 0)) }), { prime: primePlanningRegisters });
    await open(2);
    expect(await longest()).toBe(130);
    expect(planUpdateAdvice({ ...(await facts(dayOf(18, 0))), responded: () => false })).toEqual([]);
  });
});

describe('a goal without a date that starts to steer', () => {
  it('asks the beginner question for a race or a trek, and not for somebody who trains or already has the ladder', async () => {
    await start({ goal: 'fit', daysPerWeek: 4 });
    for (const tile of ['run_race', 'trek', 'trail'] as const) {
      const goal = goalOf(tile, undefined, tile === 'trek' ? { shelter: 'hut' } : {});
      const known = { ...(await facts()), goals: [goal] };
      expect(wishesNeedAnswer(known), tile).toBe(true);
      const calm = beginnerStart({ ...known, settings: { ...known.settings, goalWithoutDate: 'steer' } });
      expect(calm.settings).toEqual({ calmStart: START, calmLadder: 'gentle' });
      expect(calm.lines.join(' ')).toContain('geen tempo, intervallen of testloop');
      expect(wishesNeedAnswer({ ...known, settings: { ...known.settings, ...calm.settings } }), tile).toBe(false);
    }
    const logs = Array.from({ length: 24 }, (_, i) => ({ id: `l${i}`, templateId: 'tpl_easy_run', type: 'run', completedDate: addDays(TODAY, -2 * i - 2), durationMinutes: 40 }) as unknown as SessionLog);
    expect(wishesNeedAnswer({ ...(await facts()), goals: [goalOf('trek', undefined)], logs })).toBe(false);
    expect(wishesNeedAnswer({ ...(await facts()), goals: [goalOf('stronger', undefined)] })).toBe(false);
    expect(wishesNeedAnswer({ ...(await facts()), goals: [] })).toBe(false);
  });

  it('counts no hikes for a wish in a plan that runs in waves without a direction', async () => {
    const wish = goalOf('trek', undefined, { shelter: 'hut' });
    const ladder = { calmStart: START, calmLadder: 'steady' as const, goalWithoutDate: 'wait' };
    expect(raceLadderOf(ladder, [wish], [], TODAY)?.hikes?.planned).toBe(true);
    expect(raceLadderOf({ ...ladder, noGoalWaves: 'agreed' }, [wish], [], TODAY)?.hikes?.planned).toBe(false);
    expect(raceLadderOf({ ...ladder, noGoalWaves: 'agreed', goalWithoutDate: 'steer' }, [wish], [], TODAY)?.hikes?.planned).toBe(true);
  });

  it('says in a first plan what a trek without a date will do there', async () => {
    const templates = await SessionTemplatesRepo.getAll();
    const setup = buildFirstPlan({ ...defaultAnswers('trek'), beginner: true, daysPerWeek: 4 }, templates, TODAY, `${TODAY}T08:00:00.000Z`);
    const goals = [goalOf('trek', undefined, { shelter: 'hut' })];
    const base = { goals, logs: [], templates, today: TODAY, milestones: [] };
    const without = withBeginnerStart(setup, { ...base, settings: {} }).lines;
    const steering = withBeginnerStart(setup, { ...base, settings: { goalWithoutDate: 'steer' } }).lines;
    expect(without).toEqual(steering);
  });
});

describe('a trek that is added late', () => {
  for (const priority of ['top', 'verkenning'] as const) {
    it(`always says how long the longest training before it is: ${priority}`, async () => {
      await start({ race: '10k', goalDate: dayOf(40, 6), beginner: false });
      for (const week of [2, 15, 23]) {
        at(dayOf(week, 1));
        await open();
        const known = await facts(dayOf(week, 1));
        for (const [ahead, atLeast, atMost] of [[2, 35, 35], [4, 45, 45], [5, 45, 50], [8, 50, 60], [10, 50, 70]] as const) {
          const trek = { ...goalOf('trek', dayOf(week + ahead, 5), { shelter: 'hut', days: 4 }), priority };
          const lines = beginnerStart({ ...known, goals: [...known.goals, trek] }).lines.join(' ');
          const minutes = Number(/Je langste training voor vertrek is ongeveer (\d+) minuten/.exec(lines)?.[1]);
          expect(minutes, `week ${week}, ${ahead} weken`).toBeGreaterThanOrEqual(atLeast);
          expect(minutes, `week ${week}, ${ahead} weken`).toBeLessThanOrEqual(atMost);
        }
      }
    });
  }
});
