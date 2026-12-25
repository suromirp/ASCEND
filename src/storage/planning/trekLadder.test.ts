import { it, expect, beforeEach, afterEach, describe, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from '../core/database';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { progressionTarget } from '../../engine/planning/programProgression';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { beginnerStart, goalNeedsAnswer, hikesJoin } from '../../engine/planning/beginnerQuestion';
import { CALM_HARD_TEMPLATES, currentRaceLadder, parseHikePeriods } from '../../engine/today/calmStart';
import { buildGoalDraft, type AddTileId } from '../../engine/goals/goalDraft';
import { MOUNTAIN_HIKE_LADDER } from '../../data/hikeLadder';
import { primePlanningRegisters } from '../../state/planningSync';
import type { AppSettings } from '../core/database';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween } from '../../utils/dates';

// Somebody who never trained and picks a trek. Made-up profiles.

const TODAY = '2026-12-22';
const START = '2026-12-21';
const saturday = (week: number) => addDays(START, 7 * week + 5);

const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}

async function inputFor(answers: Partial<StartAnswers>, settings: Partial<AppSettings> = {}): Promise<HorizonChangeInput> {
  const setup = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: saturday(31), beginner: true, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  return {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}), ...settings },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  };
}

async function start(answers: Partial<StartAnswers> = {}, settings: Partial<AppSettings> = {}): Promise<void> {
  expect((await applyHorizonPlanNow(await computeHorizonPlan(await inputFor(answers, settings)), { prime: primePlanningRegisters })).status).toBe('applied');
  await open(2);
}

interface Row { id: string; date: string; tpl: string; t: SessionTemplate; minutes: number; metres: number; kg: number }
async function rows(): Promise<Row[]> {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.status !== 'skipped')
    .map((s) => {
      const t = byId.get(s.templateId)!;
      const step = progressionTarget(t, program, s.scheduledDate)?.step;
      return { id: s.id, date: s.scheduledDate, tpl: s.templateId, t, minutes: plannedMinutesOf(s, t, program), metres: step?.elevationGainM ?? 0, kg: step?.backpackKg ?? 0 };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

const weekOf = (date: string) => Math.floor(daysBetween(START, date) / 7);
const SUNDAY = ['tpl_long_run', 'tpl_walk_jog_long', 'tpl_mountain_hike'];
const isHike = (r: Row) => r.tpl === 'tpl_mountain_hike' || r.tpl === 'tpl_hike_day_one';
const heavyLegs = (r: Row) => r.t.type === 'strength' && isLegHeavyTemplate(r.t);
const CONTINUOUS = new Set(['tpl_easy_run', 'tpl_long_run', 'tpl_recovery_run', 'tpl_strides_run']);

// Without hikes the long run follows the ladder toward a race, and that has its own test (raceLadder.test.ts).
function expectSafe(all: Row[], trek: string, hikesOn = true): void {
  for (const r of all) {
    const week = weekOf(r.date);
    const say = `${r.date} ${r.tpl} ${r.minutes}`;
    if (week < 12) expect(CALM_HARD_TEMPLATES.has(r.tpl), say).toBe(false);
    if (week < 7) expect(CONTINUOUS.has(r.tpl), say).toBe(false);
    if (week < 4) expect(isHike(r), say).toBe(false);
    if (week < 4 && r.t.type === 'strength') expect(r.minutes, say).toBeLessThanOrEqual([35, 45, 55, 65][week]);
    const left = daysBetween(r.date, trek);
    if (left >= 1 && left <= 6) expect(heavyLegs(r), say).toBe(false);
  }
  const long = all.filter((r) => SUNDAY.includes(r.tpl));
  const most = (list: Row[], of: 'minutes' | 'metres' | 'kg') => Math.max(0, ...list.map((r) => r[of]));
  for (let i = 1; i < long.length; i++) {
    const month = long.slice(Math.max(0, i - 4), i);
    const say = `${long[i].date} ${long[i].minutes} min ${long[i].metres} m ${long[i].kg} kg`;
    // One step per week. A Sunday can be empty: the plan does not fill the day of a race or a trek that has moved.
    let limit = most(month, 'minutes');
    const steps = weekOf(long[i].date) - weekOf(month[0].date) - month.length + 1;
    for (let step = 0; step < steps; step++) limit = Math.max(Math.round((limit * 1.1) / 5) * 5, limit + 5);
    if (hikesOn) expect(long[i].minutes, say).toBeLessThanOrEqual(limit);
  }
  const hikes = long.filter((r) => r.tpl === 'tpl_mountain_hike');
  const emptySunday = (date: string) => [1, 2, 3].some((w) => !long.some((r) => weekOf(r.date) === weekOf(date) - w));
  for (let i = 1; i < hikes.length; i++) {
    const [metres, kg] = [most(hikes.slice(0, i), 'metres'), most(hikes.slice(0, i), 'kg')];
    const say = `${hikes[i].date} ${hikes[i].metres} m ${hikes[i].kg} kg after ${metres} m ${kg} kg`;
    // An empty Sunday counts as a step.
    if (!emptySunday(hikes[i].date)) expect(hikes[i].metres > metres && hikes[i].kg > kg, say).toBe(false);
    expect(hikes[i].kg, say).toBeLessThanOrEqual(kg + 2);
    expect(hikes[i].metres, say).toBeLessThanOrEqual(Math.max(metres + 100, metres * 1.25));
  }
  // Two days in a row: Saturday is the shorter one with the same pack.
  for (const first of all.filter((r) => r.tpl === 'tpl_hike_day_one')) {
    const second = all.find((r) => r.date === addDays(first.date, 1) && r.tpl === 'tpl_mountain_hike');
    if (!second) continue;
    expect(first.minutes, first.date).toBeLessThanOrEqual(Math.max(20, second.minutes * 0.6));
    expect(first.kg, first.date).toBe(second.kg);
    expect(first.metres, first.date).toBeLessThanOrEqual(second.metres);
  }
}

// Recovery left out, as in the total of the week.
const weekTotals = (all: Row[]): number[] => {
  const out: number[] = [];
  for (const r of all) if (r.t.type !== 'recovery') out[weekOf(r.date)] = (out[weekOf(r.date)] ?? 0) + r.minutes;
  return out;
};
const snapshot = async () => JSON.stringify((await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test-i520' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('a trek for somebody who starts from nothing', () => {
  for (const [weeks, answers] of [
    [31, {}], [31, { daysPerWeek: 3 }], [31, { daysPerWeek: 4 }], [31, { daysPerWeek: 5 }], [31, { daysPerWeek: 6 }],
    [31, { strength: false, daysPerWeek: 3 }], [31, { shelter: 'hut' }], [52, {}], [24, {}], [20, {}], [16, { daysPerWeek: 5 }], [12, {}], [10, { daysPerWeek: 6 }], [6, {}], [3, {}],
  ] as [number, Partial<StartAnswers>][]) {
    it(`has a safe plan: ${weeks} weeks ${JSON.stringify(answers)}`, async () => {
      await start({ ...answers, goalDate: saturday(weeks) });
      const all = await rows();
      expect(all.some((r) => r.tpl === 'tpl_walk_jog_long')).toBe(true);
      expectSafe(all, saturday(weeks));
      const totals = weekTotals(all);
      for (let w = 5; w < totals.length; w++) {
        expect(totals[w], `week ${w + 1}: ${totals.join(' ')}`).toBeLessThanOrEqual(Math.max(...totals.slice(Math.max(0, w - 4), w).filter(Boolean)) * 1.35);
      }
      const before = await snapshot();
      await open(3);
      expect(await snapshot()).toBe(before);
    });
  }

  it('the trek of 31 weeks, hike by hike', async () => {
    await start({ daysPerWeek: 5 });
    const all = await rows();
    const sunday = (week: number) => { const r = all.find((x) => weekOf(x.date) === week - 1 && SUNDAY.includes(x.tpl))!; return `${r.tpl.slice(4)} ${r.minutes} ${r.metres} ${r.kg}`; };
    expect([1, 4, 5, 6, 7, 8, 12, 17, 20, 25, 29].map(sunday)).toEqual([
      'walk_jog_long 30 0 0', 'walk_jog_long 45 0 0',
      'mountain_hike 50 150 4', 'mountain_hike 55 150 5', 'mountain_hike 60 200 5', 'mountain_hike 40 100 4',
      'mountain_hike 85 250 5.5', 'mountain_hike 120 350 6.5', 'mountain_hike 130 400 7', 'mountain_hike 195 550 11', 'mountain_hike 260 800 13',
    ]);
    expect(all.filter((r) => weekOf(r.date) >= 4 && r.tpl === 'tpl_long_run')).toEqual([]);
  });

  it('never asks more than the ordinary plan of somebody who trains', async () => {
    await start({ daysPerWeek: 5, beginner: false });
    const ordinary = new Map((await rows()).filter(isHike).map((r) => [r.date, r]));
    await SettingsRepo.set({ calmStart: START, calmLadder: 'hikes' });
    await open(2);
    for (const r of (await rows()).filter((x) => isHike(x) && ordinary.has(x.date))) {
      const plain = ordinary.get(r.date)!;
      expect(r.minutes <= plain.minutes && r.metres <= plain.metres && r.kg <= plain.kg, `${r.date} ${JSON.stringify([r.minutes, r.metres, r.kg])}`).toBe(true);
    }
  });

  it('stays safe while the weeks pass and the weekly prescription runs', async () => {
    await start({ daysPerWeek: 5, goalDate: saturday(20) });
    for (let week = 0; week <= 20; week += 2) {
      at(week === 0 ? TODAY : addDays(START, 7 * week));
      await open();
      await runWeeklyPrescriptionStep(week === 0 ? TODAY : addDays(START, 7 * week));
      await open(2);
      expectSafe(await rows(), saturday(20));
      const once = await snapshot();
      await open(2);
      expect(await snapshot(), `week ${week + 1}`).toBe(once);
    }
  }, 60_000);

  it('a high ambition and "Meer" make no hike longer', async () => {
    await start({ daysPerWeek: 5 });
    const before = (await rows()).filter(isHike).map((r) => `${r.date} ${r.minutes}`);
    await SettingsRepo.set({ ambition: 'stevig', kindAmount: { long: 'more' } });
    await open(2);
    expect((await rows()).filter(isHike).map((r) => `${r.date} ${r.minutes}`)).toEqual(before);
    expectSafe(await rows(), saturday(31));
  });

  it('a trek that moves takes its hikes and its easy days along', async () => {
    await start({ daysPerWeek: 5, goalDate: saturday(20) });
    const goal = (await TrainingGoalsRepo.getAll())[0];
    for (const weeks of [28, 14, 20]) {
      await TrainingGoalsRepo.put({ ...goal, targetDate: saturday(weeks) });
      await open(3);
      expectSafe(await rows(), saturday(weeks));
      expect((await PlannedSessionsRepo.getAll()).filter((s) => s.raceEase && s.scheduledDate < addDays(saturday(weeks), -6))).toEqual([]);
      const once = await snapshot();
      await open(2);
      expect(await snapshot()).toBe(once);
    }
  });

  it('without a date it starts the same way, and the proposal shows it', async () => {
    const plan = await computeHorizonPlan(await inputFor({ goalDate: undefined, daysPerWeek: 5 }));
    await start({ goalDate: undefined, daysPerWeek: 5 });
    const all = await rows();
    expectSafe(all, addDays(START, 7 * 60));
    const shown = plan.proposal.changes.flatMap((c) => (c.newSessionDraft && SUNDAY.includes(c.newSessionDraft.templateId!) ? [`${c.newSessionDraft.scheduledDate} ${c.newSessionDraft.templateId} ${c.plannedMinutes}`] : []));
    expect(shown.length).toBeGreaterThan(10);
    expect(shown.sort()).toEqual(all.filter((r) => SUNDAY.includes(r.tpl)).map((r) => `${r.date} ${r.tpl} ${r.minutes}`).slice(0, shown.length));
  });

  for (const day of [0, 1, 2, 3, 4, 6]) {
    it(`starts its hikes in week 5 when it leaves on day ${day + 1} of the week`, async () => {
      const trek = addDays(START, 7 * 20 + day);
      await start({ goalDate: trek, daysPerWeek: 5 });
      const all = await rows();
      expectSafe(all, trek);
      expect(all.filter((r) => SUNDAY.includes(r.tpl) && weekOf(r.date) >= 4 && r.tpl !== 'tpl_mountain_hike')).toEqual([]);
    });
  }

  for (const [name, settings] of [['the long run on Sunday', { longSundaySession: 'run' }], ['no hiking', { enabledSports: { running: true, hiking: false, cycling: false } }]] as [string, Partial<AppSettings>][]) {
    it(`takes the hikes of the last days along when you choose ${name}`, async () => {
      await start({ daysPerWeek: 5, goalDate: saturday(20) });
      expect((await rows()).some((r) => isHike(r) && daysBetween(r.date, saturday(20)) <= 6)).toBe(true);
      await SettingsRepo.set(settings);
      await open();
      expect((await rows()).filter(isHike)).toEqual([]);
      const once = await snapshot();
      await open();
      expect(await snapshot()).toBe(once);
    });
  }

  for (const proposed of [true, false]) it(`an archived trek keeps the length of the hikes behind you, and one opening is enough (${proposed ? 'proposal' : 'stored'})`, async () => {
    await start({ daysPerWeek: 5, goalDate: saturday(20) });
    const day = addDays(START, 7 * 7);
    at(day);
    await open(2);
    const behind = async () => (await rows()).filter((r) => isHike(r) && r.date < day).map((r) => `${r.date} ${r.minutes}`);
    const before = await behind();
    expect(before.length).toBeGreaterThan(2);
    const goal = { ...(await TrainingGoalsRepo.getAll())[0], status: 'archived' as const };
    if (proposed) expect((await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: [goal] }), { prime: primePlanningRegisters })).status).toBe('applied');
    else await TrainingGoalsRepo.put(goal);
    await open();
    expect(await behind()).toEqual(before);
    const once = await snapshot();
    await open();
    expect(await snapshot()).toBe(once);
  });

  it('a limit on the time holds for the climb too', async () => {
    await start({ daysPerWeek: 5, sessionCap: 60 });
    const hikes = (await rows()).filter(isHike);
    for (const r of hikes) expect(r.minutes <= 60 && r.metres <= 200, `${r.date} ${r.minutes} ${r.metres}`).toBe(true);
    for (const r of hikes.filter((x) => x.tpl === 'tpl_hike_day_one')) expect(r.minutes, r.date).toBeLessThanOrEqual(30);
  });

  it('turning the calm entry off gives the ordinary plan', async () => {
    await start({ daysPerWeek: 5, beginner: false });
    const shape = (list: Row[]) => list.map((r) => `${r.date} ${r.tpl} ${r.minutes} ${r.metres} ${r.kg}`);
    const ordinary = shape(await rows());
    await SettingsRepo.set({ calmStart: START, calmLadder: 'hikes' });
    await open(3);
    expect(shape(await rows())).not.toEqual(ordinary);
    await SettingsRepo.set({ calmStart: undefined, calmLadder: undefined });
    await open(3);
    expect(shape(await rows())).toEqual(ordinary);
  });

  for (const settings of [{ longSundaySession: 'run' }, { enabledSports: { running: true, hiking: false, cycling: false } }] as Partial<AppSettings>[]) {
    it(`no hikes when the plan has none: ${JSON.stringify(settings)}`, async () => {
      await start({ daysPerWeek: 5 }, settings);
      const all = await rows();
      expect(all.filter(isHike)).toEqual([]);
      expectSafe(all, saturday(31), false);
    });
  }

  it('a training you fixed yourself stays as it is', async () => {
    await start({ daysPerWeek: 5 });
    const row = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_walk_jog_long')!;
    const mine = { ...row, templateId: 'tpl_long_run', plannedMinutes: 70, lock: { by: 'user' as const, at: `${TODAY}T08:00:00.000Z` } };
    await PlannedSessionsRepo.put(mine);
    await open(2);
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === row.id)).toEqual(mine);
  });
});

describe('a race beside the trek', () => {
  const RACE = '2027-04-04';
  const race = async () => buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, beginner: true }, await SessionTemplatesRepo.getAll(), TODAY).goals[0];

  for (const logged of [false, true]) {
    it(`gets its easy days and the hikes go on after it (${logged ? 'logged' : 'ahead'})`, async () => {
      await start({ daysPerWeek: 5 });
      await TrainingGoalsRepo.put(await race());
      await open(3);
      if (logged) {
        const row = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_race')!;
        await SessionLogsRepo.put({ id: 'race', templateId: 'tpl_race', plannedSessionId: row.id, type: 'cardio', completedDate: RACE, completedAt: `${RACE}T10:00:00.000Z`, variant: 'full', durationMinutes: 78, source: 'manual' } as SessionLog);
        at(addDays(RACE, 1));
        await open(2);
      }
      const all = await rows();
      expect(all.some((r) => r.tpl === 'tpl_race')).toBe(true);
      const after = all.filter((r) => isHike(r) && r.date > RACE && r.date <= addDays(RACE, 14));
      expect(after.length).toBeGreaterThan(0);
      for (const r of after) expect([r.minutes, r.metres, r.kg].every((n, i) => n <= [45, 150, 4][i]), `${r.date} ${r.minutes} ${r.metres} ${r.kg}`).toBe(true);
      const hikes = all.filter((r) => r.tpl === 'tpl_mountain_hike');
      const longest = Math.max(...hikes.filter((r) => r.date < RACE).map((r) => r.minutes));
      const back = hikes.filter((r) => r.date > addDays(RACE, 14)).slice(0, 4).map((r) => r.minutes);
      expect(back[0]).toBeLessThanOrEqual(longest * 0.7);
      for (let i = 1; i < 4; i++) expect(back[i], back.join(' ')).toBeLessThanOrEqual(back[i - 1] * 1.35);
    });
  }

  it('a trek without a date beside a race is a wish and changes nothing', async () => {
    await start({ goal: 'race', race: '10k', goalDate: RACE, daysPerWeek: 5 });
    const shape = async () => (await rows()).map((r) => `${r.date} ${r.tpl} ${r.minutes} ${r.metres} ${r.kg}`);
    const before = await shape();
    const wish = buildFirstPlan({ ...defaultAnswers('trek'), beginner: true }, await SessionTemplatesRepo.getAll(), TODAY).goals[0];
    expect(wish.status).toBe('paused');
    await TrainingGoalsRepo.put(wish);
    await open(3);
    expect(await shape()).toEqual(before);
  });

  const inPlaceOfRace = (weeks: number) => it(`a trek in the place of the race starts its hikes from the ladder: ${weeks} weeks`, async () => {
    const input = await inputFor({ daysPerWeek: 5, goalDate: saturday(weeks) });
    await start({ goal: 'race', race: '10k', goalDate: RACE, daysPerWeek: 5 });
    await TrainingGoalsRepo.put({ ...(await TrainingGoalsRepo.getAll())[0], status: 'archived', targetDate: undefined });
    const { GoalMilestonesRepo } = await import('../core/database');
    for (const g of input.goals!) await TrainingGoalsRepo.put(g);
    for (const m of input.firstPlan!.milestones) await GoalMilestonesRepo.put(m);
    await open(3);
    const all = await rows();
    expect(all.some((r) => weekOf(r.date) === 4 && r.tpl === 'tpl_mountain_hike')).toBe(true);
    expect(all.filter((r) => weekOf(r.date) >= 4 && r.date < saturday(weeks) && /walk_jog_long|long_run/.test(r.tpl))).toEqual([]);
    expectSafe(all, saturday(weeks));
  });
  for (const weeks of [9, 11, 16, 21, 31]) inPlaceOfRace(weeks);

  for (const added of [0, 12]) {
    it(`a trek you add yourself in week ${added + 1} builds up from there`, async () => {
      await start({ goal: 'race', race: '10k', goalDate: RACE, daysPerWeek: 5 });
      const day = added === 0 ? TODAY : addDays(START, 7 * added);
      at(day);
      const trek = buildFirstPlan({ ...defaultAnswers('trek'), goalDate: saturday(26), beginner: true }, await SessionTemplatesRepo.getAll(), day, `${day}T08:00:00.000Z`).goals[0];
      expect((await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [trek] }), { prime: primePlanningRegisters })).status).toBe('applied');
      await open();
      const all = await rows();
      const first = all.find((r) => r.tpl === 'tpl_mountain_hike')!;
      expect([weekOf(first.date) >= Math.max(4, added), first.minutes <= 70, first.kg <= 4], `${first.date} ${first.minutes} ${first.metres} ${first.kg}`).toEqual([true, true, true]);
      expect(all.filter((r) => heavyLegs(r) && daysBetween(r.date, saturday(26)) <= 6 && r.date < saturday(26))).toEqual([]);
      const once = await snapshot();
      await open();
      expect(await snapshot()).toBe(once);
    });
  }
});

describe('hikes that come into the plan later', () => {
  const RACE = '2027-04-04';
  const change = async (goals: HorizonChangeInput['goals'], settings?: Partial<AppSettings>) => {
    expect((await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals, ...(settings ? { settings } : {}) }), { prime: primePlanningRegisters })).status).toBe('applied');
    await open();
  };
  const trekFor = async (weeks: number | undefined) => (await inputFor({ goalDate: weeks === undefined ? undefined : saturday(weeks) })).goals![0];
  const weekly = async (from: number, to: number) => {
    for (let week = from; week < to; week++) {
      at(week === 0 ? TODAY : addDays(START, 7 * week));
      await open();
    }
  };
  const expectFirstHike = async (week: number) => {
    const all = await rows();
    const first = all.find((r) => r.tpl === 'tpl_mountain_hike' && weekOf(r.date) >= week)!;
    expect([first.minutes <= 70, first.metres <= 250, first.kg <= 4], `${first.date} ${first.minutes} ${first.metres} ${first.kg}`).toEqual([true, true, true]);
    const once = await snapshot();
    await open();
    expect(await snapshot()).toBe(once);
  };

  for (const week of [9, 13]) {
    it(`a wish beside a race that gets its date in week ${week}`, async () => {
      await start({ goal: 'race', race: '10k', goalDate: RACE, daysPerWeek: 5 });
      const wish = await trekFor(undefined);
      await TrainingGoalsRepo.put(wish);
      await weekly(0, week);
      await change([{ ...wish, status: 'active', targetDate: saturday(26) } as typeof wish]);
      await expectFirstHike(week - 1);
    });
  }

  it('a trek archived in week 2 and another one in week 13', async () => {
    await start({ goal: 'race', race: '10k', goalDate: RACE, daysPerWeek: 5 });
    const first = await trekFor(26);
    await TrainingGoalsRepo.put(first);
    await weekly(0, 2);
    await TrainingGoalsRepo.put({ ...first, status: 'archived' });
    await weekly(2, 13);
    await change([{ ...(await trekFor(26)), id: 'second' }]);
    await expectFirstHike(12);
  });

  it('hiking that you switch on in week 14', async () => {
    await start({ daysPerWeek: 5 }, { enabledSports: { running: true, hiking: false, cycling: false } });
    await weekly(0, 14);
    await SettingsRepo.set({ enabledSports: { running: true, hiking: true, cycling: false } });
    await open(2);
    await expectFirstHike(13);
  });

  it('a trek that goes and comes back at once keeps its build-up', async () => {
    await start({ daysPerWeek: 5, goalDate: saturday(20) });
    await weekly(0, 10);
    const [goal, before] = [(await TrainingGoalsRepo.getAll())[0], await snapshot()];
    await TrainingGoalsRepo.put({ ...goal, status: 'archived' });
    await open();
    await TrainingGoalsRepo.put(goal);
    await open(2);
    const hikes = (json: string) => (JSON.parse(json) as { templateId: string; scheduledDate: string }[]).filter((r) => r.templateId === 'tpl_mountain_hike').map((r) => r.scheduledDate).sort();
    expect(hikes(await snapshot())).toEqual(hikes(before));
    expect((await SettingsRepo.get()).calmHikes).toEqual([{ from: addDays(START, 28) }]);
  });
});

describe('the hikes behind you', () => {
  const behind = async (day: string) => (await rows()).filter((r) => isHike(r) && r.date < day).map((r) => `${r.date} ${r.minutes} ${r.metres} ${r.kg}`);
  const weekly = async (from: number, to: number) => {
    for (let week = from; week <= to; week++) {
      at(week === 0 ? TODAY : addDays(START, 7 * week));
      await open();
    }
  };

  for (const [name, away, back] of [
    ['a trek that is archived and restored', async () => { await TrainingGoalsRepo.put({ ...(await TrainingGoalsRepo.getAll())[0], status: 'archived' }); }, async () => { await TrainingGoalsRepo.put({ ...(await TrainingGoalsRepo.getAll())[0], status: 'active', targetDate: saturday(31) }); }],
    ['the long run on Sunday and back', async () => { await SettingsRepo.set({ longSundaySession: 'run' }); }, async () => { await SettingsRepo.set({ longSundaySession: 'hike' }); }],
  ] as [string, () => Promise<void>, () => Promise<void>][]) {
    it(`keep their length when the hikes come back after three weeks: ${name}`, async () => {
      await start({ daysPerWeek: 5 });
      await weekly(0, 13);
      const day = addDays(START, 7 * 13);
      const before = await behind(day);
      expect(before.length).toBeGreaterThan(7);
      await away();
      await open(2);
      // Without a trek the phases move, and a light week with them, but no hike turns into one of the ordinary plan.
      const longest = Math.max(...before.map((b) => Number(b.split(' ')[1])));
      for (const b of await behind(day)) expect(Number(b.split(' ')[1]), b).toBeLessThanOrEqual(longest);
      await weekly(14, 16);
      await back();
      await open(2);
      expect(await behind(day)).toEqual(before);
      const first = (await rows()).find((r) => r.tpl === 'tpl_mountain_hike' && r.date > addDays(START, 7 * 16))!;
      expect([first.minutes <= 70, first.kg <= 4], `${first.date} ${first.minutes} ${first.kg}`).toEqual([true, true]);
    });
  }

  it('and the plan ahead come back when the calm entry goes off and on again', async () => {
    await start({ daysPerWeek: 5 });
    await weekly(0, 15);
    const hikes = async () => (await rows()).filter(isHike).map((r) => `${r.date} ${r.minutes} ${r.metres} ${r.kg}`);
    const before = await hikes();
    await SettingsRepo.set({ calmStart: undefined, calmLadder: undefined });
    await open(2);
    await SettingsRepo.set({ calmStart: START, calmLadder: 'hikes' });
    await open(2);
    expect(await hikes()).toEqual(before);
  });

  it('do not count for a trek after one that is over', async () => {
    await start({ daysPerWeek: 5, goalDate: saturday(17) });
    await weekly(0, 28);
    const goal = (await TrainingGoalsRepo.getAll())[0];
    expect((await SettingsRepo.get()).calmHikes).toEqual([{ from: addDays(START, 28), until: saturday(17) }]);
    await TrainingGoalsRepo.put({ ...goal, targetDate: saturday(50) });
    await open(2);
    const first = (await rows()).find((r) => r.tpl === 'tpl_mountain_hike' && r.date >= addDays(START, 7 * 28))!;
    expect([first.minutes <= 70, first.kg <= 4], `${first.date} ${first.minutes} ${first.kg}`).toEqual([true, true]);
  });
});

describe('hikes that get another length', () => {
  const RACE = '2027-04-11';
  const race = async () => buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, beginner: true }, await SessionTemplatesRepo.getAll(), TODAY).goals[0];
  const byDate = async () => new Map((await rows()).filter((r) => r.tpl === 'tpl_mountain_hike').map((r) => [r.date, r.minutes]));

  const expectNamed = async (line: string | undefined, was: Map<string, number>) => {
    const now = await byDate();
    const count = [...now].filter(([date, minutes]) => was.has(date) && was.get(date) !== minutes).length;
    const [longest, before] = [Math.max(...now.values()), Math.max(...was.values())];
    expect(count).toBeGreaterThan(0);
    expect(line).toBe(`${count === 1 ? 'Eén bergtocht krijgt' : `${count} bergtochten krijgen`} een andere lengte.${longest === before ? '' : ` Over je hele plan is de langste straks ${longest} minuten, nu ${before}.`}`);
  };

  it('are not told a second time when the list of changes already names them', async () => {
    await start({ daysPerWeek: 5 });
    const goal = (await TrainingGoalsRepo.getAll())[0];
    const plan = await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: [{ ...goal, targetDate: addDays(saturday(31), 1) }] });
    expect(plan.proposal.consequences).toContain('krijgt een andere lengte');
    expect(plan.hikes).toBeUndefined();
  });

  for (const [name, beginner] of [['a yes for a race beside a trek of somebody who trained', false], ['a race beside the trek of a beginner', true]] as [string, boolean][]) {
    it(`are in the proposal: ${name}`, async () => {
      await start({ daysPerWeek: 4, goalDate: saturday(27), beginner });
      const goal = await race();
      const yes = beginner ? undefined : beginnerStart({ settings: await SettingsRepo.get(), logs: [], today: TODAY, goals: [goal], templates: [], milestones: [], program: null });
      const was = await byDate();
      const plan = await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [goal], ...(yes ? { settings: yes.settings, notes: yes.lines } : {}) });
      expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
      await open(2);
      await expectNamed(plan.hikes, was);
    });
  }

  for (const [name, change] of [
    ['a trek that moves later', async (goals) => goals.filter((g) => g.kind !== 'run_race').map((g) => ({ ...g, targetDate: saturday(33) }))],
    ['a trek that moves earlier', async (goals) => goals.filter((g) => g.kind !== 'run_race').map((g) => ({ ...g, targetDate: saturday(23) }))],
    ['a race that is archived', async (goals) => goals.filter((g) => g.name.startsWith('10')).map((g) => ({ ...g, status: 'archived' }))],
  ] as [string, (goals: NonNullable<HorizonChangeInput['goals']>) => Promise<HorizonChangeInput['goals']>][]) {
    it(`name the longest of the whole plan: ${name}`, async () => {
      await start({ daysPerWeek: 5, goalDate: saturday(27) });
      await TrainingGoalsRepo.put(await race());
      await open(3);
      const was = await byDate();
      const goals = (await change(await TrainingGoalsRepo.getAll()))!;
      expect(goals).toHaveLength(name.includes('race') ? 1 : goals.length);
      const plan = await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals });
      expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
      await open(2);
      await expectNamed(plan.hikes, was);
    });
  }

  it('are not named for a change that says it itself', async () => {
    await start({ daysPerWeek: 5 });
    expect((await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', settings: { ambition: 'rustig' } })).hikes).toBeUndefined();
  });
});

it('a Saturday hike keeps to half of the Sunday when the trek moves', async () => {
  await start({ daysPerWeek: 5, goalDate: saturday(17) });
  for (let week = 0; week <= 15; week++) {
    at(week === 0 ? TODAY : addDays(START, 7 * week));
    await open();
  }
  const goal = (await TrainingGoalsRepo.getAll())[0];
  await TrainingGoalsRepo.put({ ...goal, targetDate: saturday(30) });
  await open(2);
  const saturdays = (await rows()).filter((r) => r.tpl === 'tpl_hike_day_one' && r.date < addDays(START, 7 * 15));
  expect(saturdays.length).toBeGreaterThan(0);
  for (const r of saturdays) expect(r.minutes, r.date).toBeLessThanOrEqual(60);
});

describe('a stored period of hikes', () => {
  it('stays only when it is whole and in order', () => {
    const good = [{ from: '2027-01-18', until: '2027-03-01' }, { from: '2027-04-05' }];
    expect(parseHikePeriods(good)).toEqual(good);
    for (const bad of [undefined, [], {}, 'x', [null], [{ from: '2027-01-19' }], [{ from: '2027-01-18' }, { from: '2027-04-05' }], [{ from: '2027-01-18', until: '2027-01-10' }]]) expect(parseHikePeriods(bad)).toBeUndefined();
  });

  it('in the future is not used', async () => {
    await start({ daysPerWeek: 5 }, { calmHikes: [{ from: '2099-01-05' }] });
    expect((await SettingsRepo.get()).calmHikes).toEqual([{ from: addDays(START, 28) }]);
  });
});

describe('who does not get it', () => {
  it('a race on the ladder from before the hikes, with a trek beside it, keeps its Sundays', async () => {
    const race = await inputFor({ goal: 'race', race: '10k', goalDate: '2027-04-04', daysPerWeek: 5 }, { calmLadder: 'agreed' });
    expect((await applyHorizonPlanNow(await computeHorizonPlan(race), { prime: primePlanningRegisters })).status).toBe('applied');
    const trek = await inputFor({ daysPerWeek: 5, goalDate: saturday(26) });
    for (const g of trek.goals!) await TrainingGoalsRepo.put(g);
    const { GoalMilestonesRepo } = await import('../core/database');
    for (const m of trek.firstPlan!.milestones) await GoalMilestonesRepo.put(m);
    await open(2);
    const all = await rows();
    expect(all.filter((r) => isHike(r) && weekOf(r.date) < 12)).toEqual([]);
    expect(currentRaceLadder()?.hikes).toBeUndefined();
    // The Sunday a week after the race was a long run before the hikes had a build-up, and it stays one.
    expect(all.filter((r) => r.date === '2027-04-11').map((r) => `${r.tpl} ${r.minutes}`)).toEqual(['tpl_long_run 35']);
  });

  it('a plan from before it keeps two calm weeks and the ordinary hikes', async () => {
    const input = await inputFor({ daysPerWeek: 5 }, { calmLadder: undefined });
    // Such a plan has no smaller step to its weekends either.
    const { weekendStep: _step, ...program } = input.program!;
    void _step;
    await applyHorizonPlanNow(await computeHorizonPlan({ ...input, program }), { prime: primePlanningRegisters });
    await open(2);
    const all = await rows();
    expect(all.some((r) => /walk_jog/.test(r.tpl))).toBe(false);
    expect(all.some((r) => weekOf(r.date) === 2 && r.tpl === 'tpl_hill_intervals')).toBe(true);
    const hikes = all.filter((r) => r.tpl === 'tpl_mountain_hike').map((r) => r.minutes);
    expect(hikes.slice(0, 12)).toEqual(MOUNTAIN_HIKE_LADDER.slice(0, 12).map((s) => s.targetMinutes));
  });
});

describe('the proposal', () => {
  const notes = async (answers: Partial<StartAnswers>) => (await computeHorizonPlan(await inputFor(answers))).notes.join(' ');

  it('says what the first weeks are and when the hikes begin', async () => {
    const text = await notes({});
    expect(text).toContain('steeds 1 minuut rustig joggen en 2 minuten wandelen');
    expect(text).toContain('Vanaf week 5 is je lange training een bergtocht met een lichte rugzak.');
    expect(text).not.toContain('Je langste training voor vertrek');
    expect(text).not.toContain('Rustige duurloop');
  });

  it('says so when the trek comes too early for the hikes', async () => {
    expect(await notes({ goalDate: saturday(10) })).toContain('Je langste training voor vertrek is ongeveer 60 minuten.');
    const soon = await notes({ goalDate: saturday(3) });
    expect(soon).toContain('Tot je tocht geen tempo');
    expect(soon).toContain('Je langste training voor vertrek is ongeveer 40 minuten.');
    expect(soon).not.toContain('Vanaf week 5');
  });

  it('names a longest training that fits your time per training', async () => {
    expect(await notes({ goalDate: saturday(16), sessionCap: 45 })).toContain('Je langste training voor vertrek is ongeveer 45 minuten.');
  });

  it('shows the minutes Week will show', async () => {
    const plan = await computeHorizonPlan(await inputFor({ daysPerWeek: 5 }));
    const shown = plan.proposal.changes.filter((c) => c.newSessionDraft?.templateId === 'tpl_mountain_hike');
    await start({ daysPerWeek: 5 });
    const week = new Map((await rows()).map((r) => [`${r.date} ${r.tpl}`, r.minutes]));
    expect(shown.length).toBeGreaterThan(5);
    for (const c of shown) expect(c.plannedMinutes, c.newSessionDraft!.scheduledDate).toBe(week.get(`${c.newSessionDraft!.scheduledDate} tpl_mountain_hike`));
  });
});

describe('a trek added later', () => {
  const later = (tile: AddTileId, date: string) =>
    buildGoalDraft({ id: 'later', now: `${TODAY}T08:00:00.000Z`, tile, details: tile === 'trek' ? { shelter: 'hut' } : {}, date, name: '', priority: 'top', order: 1 });
  const facts = async (today = TODAY) => ({ settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(), today, kind: 'trek_hut' as const, dated: true, milestones: [], program: (await ProgramsRepo.getAll())[0] });
  const added = (goal: ReturnType<typeof later>, calm?: { settings: Partial<AppSettings>; lines: string[] }) =>
    computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [goal], ...(calm ? { settings: calm.settings, notes: calm.lines } : {}) });
  const store = async (plan: Awaited<ReturnType<typeof added>>) => {
    // A plan of strength alone only gets other lengths, and those are stored too.
    expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toMatch(/^(applied|unchanged)$/);
    await open(2);
  };

  for (const goal of ['fit', 'stronger'] as const) {
    for (const [tile, week, daysPerWeek] of [['trek', 31, 3], ['trek', 10, 4], ['trek', 14, 5], ['trek', 3, 3], ['day_hike', 14, 3], ['mountaineering', 31, 4]] as [AddTileId, number, number][]) {
      it(`asks a beginner first, and a yes starts gently: ${goal}, ${tile} in week ${week}, ${daysPerWeek} days`, async () => {
        await start({ goal, daysPerWeek });
        const trek = later(tile, saturday(week));
        const known = await facts();
        expect(goalNeedsAnswer(known)).toBe(true);
        const calm = beginnerStart({ ...known, goals: [...known.goals, trek] });
        await store(await added(trek, calm));
        // The hikes end once that day is there; the rows behind it are still from before.
        const all = (await rows()).filter((r) => r.date < trek.targetDate!);
        expectSafe(all, trek.targetDate!);
        const lines = calm.lines.join(' ');
        expect(lines).toContain('geen tempo, intervallen of testloop');
        // Only a week with a long training promises one. The warning names the longest that the plan really has.
        const long = all.filter((r) => SUNDAY.includes(r.tpl)).map((r) => r.minutes);
        expect(lines.includes('Je begint met wandelen en joggen')).toBe(long.length > 0);
        expect(lines.includes('je lange training een bergtocht')).toBe(all.some(isHike));
        const named = Number(/Je langste training voor (?:vertrek|je tocht) is ongeveer (\d+) minuten/.exec(lines)?.[1]);
        if (long.length > 0 && week < 15) expect(Math.abs(named - Math.max(...long))).toBeLessThanOrEqual(5);
        else expect(named).toBeNaN();
        if (tile !== 'trek') expect(lines).not.toMatch(/rugzak: kies|vertrek/);
        // The ladder runs, so the next goal needs no question.
        expect(goalNeedsAnswer(await facts())).toBe(false);
      });
    }
  }

  it('asks nothing of somebody who trains, and nothing for a trek that is in the plan', async () => {
    await start({ goal: 'fit', daysPerWeek: 3 });
    const known = await facts();
    const logs = Array.from({ length: 24 }, (_, i) => ({ id: `l${i}`, templateId: 'tpl_easy_run', type: 'run', completedDate: addDays(TODAY, -2 * i - 2), durationMinutes: 40 }) as unknown as SessionLog);
    expect(goalNeedsAnswer({ ...known, logs })).toBe(false);
    expect(goalNeedsAnswer({ ...known, was: later('trek', saturday(20)) })).toBe(false);
    expect(goalNeedsAnswer({ ...known, was: { ...later('trek', saturday(20)), priority: 'verkenning' } })).toBe(false);
    expect(goalNeedsAnswer({ ...known, was: later('trek', '2026-06-06') })).toBe(true);
    for (const kind of ['bike', 'stronger', 'fit'] as const) expect(goalNeedsAnswer({ ...known, kind }), kind).toBe(false);
    for (const kind of ['trek_tent', 'day_hike', 'mountaineering', 'run_race', 'trail', 'triathlon'] as const) expect(goalNeedsAnswer({ ...known, kind }), kind).toBe(true);
  });

  for (const consent of ['agreed', 'hikes'] as const) {
    for (const week of [0, 6]) {
      it(`joins the ladder of a race without a leap: ${consent}, from week ${week + 1}`, async () => {
        await start({ goal: 'race', race: '10k', goalDate: '2027-05-30', daysPerWeek: 4 }, { calmLadder: consent });
        for (let w = 1; w <= week; w++) {
          at(addDays(START, 7 * w));
          await open();
        }
        const today = week === 0 ? TODAY : addDays(START, 7 * week);
        const trek = later('trek', saturday(31));
        const known = await facts(today);
        expect(goalNeedsAnswer(known)).toBe(false);
        const joins = hikesJoin({ ...known, goal: trek })!;
        expect(joins.settings).toEqual({ calmLadder: 'steady' });
        expect(joins.lines.join(' ')).toContain('steeds met een kleine stap');
        expect(joins.lines.join(' ')).toContain(week === 0 ? 'Vanaf week 5 is je lange training een bergtocht' : 'Je lange training wordt een bergtocht');
        await store(await added(trek, joins));
        const all = await rows();
        expect(all.some(isHike)).toBe(true);
        expectSafe(all, trek.targetDate!);
        // Changing that trek says nothing about hikes again.
        expect(hikesJoin({ ...(await facts(today)), goal: { ...trek, targetDate: saturday(33) }, was: trek })).toBeUndefined();
      });
    }
  }

  it('brings no consent when nothing gentle runs, or for a race', async () => {
    await start({ goal: 'fit', daysPerWeek: 3 });
    expect(hikesJoin({ ...(await facts()), goal: later('trek', saturday(20)) })).toBeUndefined();
    await start({ goal: 'race', race: '10k', goalDate: '2027-05-30' });
    expect(hikesJoin({ ...(await facts()), goal: later('run_race', saturday(20)) })).toBeUndefined();
  });

  it('asks again when the goal becomes another kind of build-up', async () => {
    await start({ goal: 'fit', daysPerWeek: 4 });
    const known = await facts();
    expect(goalNeedsAnswer({ ...known, kind: 'run_race', was: later('trek', saturday(21)) })).toBe(true);
    expect(goalNeedsAnswer({ ...known, kind: 'trek_hut', was: later('run_race', saturday(21)) })).toBe(true);
    expect(goalNeedsAnswer({ ...known, kind: 'day_hike', was: later('trek', saturday(21)) })).toBe(false);
    expect(goalNeedsAnswer({ ...known, kind: 'trail', was: later('run_race', saturday(21)) })).toBe(false);
  });

  it('promises no hikes for a trek that is over, leaves before the first one, or is not the first', async () => {
    await start({ goal: 'race', race: '10k', goalDate: '2027-05-30', daysPerWeek: 4 });
    const known = await facts();
    const over = later('trek', '2026-12-05');
    expect(hikesJoin({ ...known, goal: { ...over, name: 'Anders' }, was: over })).toBeUndefined();
    for (const week of [3, 4]) expect(hikesJoin({ ...known, goal: later('trek', saturday(week)) })!.lines, String(week)).toEqual([]);
    expect(hikesJoin({ ...known, goal: later('trek', saturday(6)) })!.lines).toHaveLength(1);
    expect(hikesJoin({ ...known, goals: [...known.goals, { ...later('trek', saturday(20)), id: 'first' }], goal: later('trek', saturday(30)) })).toBeUndefined();
  });

  it('a yes for a race beside a trek that is over speaks of no hikes', async () => {
    await start({ goal: 'fit', daysPerWeek: 4 });
    const known = await facts();
    const goals = [...known.goals, { ...later('trek', '2026-12-05'), id: 'over' }, later('run_race', saturday(20))];
    expect(beginnerStart({ ...known, goals }).lines.join(' ')).not.toContain('bergtocht');
  });

  for (const week of [10, 14]) {
    it(`a wish in a plan of waves counts no hikes, so its date in week ${week} starts from the first one`, async () => {
      await start({ goal: 'fit', daysPerWeek: 4 }, { calmStart: START, calmLadder: 'hikes' });
      const wish = { ...later('trek', saturday(31)), status: 'paused' as const, targetDate: undefined };
      await TrainingGoalsRepo.put(wish);
      for (let w = 1; w <= week; w++) {
        at(addDays(START, 7 * w));
        await open();
      }
      expect((await rows()).some(isHike)).toBe(false);
      expect((await SettingsRepo.get()).calmHikes).toBeUndefined();
      const trek = { ...wish, status: 'active' as const, targetDate: saturday(31) };
      const known = await facts(addDays(START, 7 * week));
      await store(await added(trek, hikesJoin({ ...known, goal: trek, was: wish })));
      const first = (await rows()).find((r) => r.tpl === 'tpl_mountain_hike')!;
      expect(first.kg).toBe(4);
      expect(first.metres).toBeLessThanOrEqual(200);
    });
  }

  for (const [week, trekWeek] of [[11, 31], [15, 31], [19, 49], [5, 20], [3, 14]]) {
    it(`promises hikes only when the plan gets them: added in week ${week + 1} for week ${trekWeek + 1}`, async () => {
      await start({ goal: 'fit', daysPerWeek: 4, beginner: false });
      for (let w = 1; w <= week; w++) {
        at(addDays(START, 7 * w));
        await open();
      }
      const today = addDays(START, 7 * week);
      const trek = later('trek', saturday(trekWeek));
      const known = await facts(today);
      const calm = beginnerStart({ ...known, goals: [...known.goals, trek] });
      await store(await added(trek, calm));
      const hikes = (await rows()).filter((r) => r.tpl === 'tpl_mountain_hike' && r.date >= today && r.date < trek.targetDate!);
      expect(calm.lines.join(' ').includes('je lange training een bergtocht'), `${hikes.length} hikes`).toBe(hikes.length > 2);
    });
  }

  for (const week of [11, 15, 17]) {
    it(`joins a ladder late with a promise only when hikes come: week ${week + 1}`, async () => {
      await start({ goal: 'race', race: '10k', goalDate: saturday(25), daysPerWeek: 4 });
      for (let w = 1; w <= week; w++) {
        at(addDays(START, 7 * w));
        await open();
      }
      const today = addDays(START, 7 * week);
      const trek = later('trek', saturday(35));
      const joins = hikesJoin({ ...(await facts(today)), goal: trek })!;
      await store(await added(trek, joins));
      const hikes = (await rows()).filter((r) => r.tpl === 'tpl_mountain_hike' && r.date >= today);
      expect(joins.lines.length > 0, `${hikes.length} hikes`).toBe(hikes.length > 2);
    });
  }

  it('asks about a goal without a date only when your setting lets it steer', async () => {
    await start({ goal: 'fit', daysPerWeek: 4 });
    const known = await facts();
    for (const kind of ['run_race', 'trek_hut'] as const) {
      expect(goalNeedsAnswer({ ...known, kind, dated: false })).toBe(false);
      expect(goalNeedsAnswer({ ...known, kind, dated: false, settings: { ...known.settings, goalWithoutDate: 'steer' } })).toBe(true);
    }
  });

  it('the date of a trek that already steered brings nothing new', async () => {
    await start({ goalDate: undefined, daysPerWeek: 4 });
    const was = (await TrainingGoalsRepo.getAll())[0];
    expect(hikesJoin({ ...(await facts()), goal: { ...was, status: 'active', targetDate: saturday(30) }, was })).toBeUndefined();
  });
});
