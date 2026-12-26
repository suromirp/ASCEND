import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from '../core/database';
import { plannedMinutesOf, walkJogOn } from '../../engine/planning/substitutions';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { CALM_HARD_TEMPLATES } from '../../engine/today/calmStart';
import { beginnerStart, goalNeedsAnswer } from '../../engine/planning/beginnerQuestion';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { RACE_LADDER } from '../../data/raceLadder';
import { raceRoad } from '../../engine/running/raceRoad';
import { blockTempoFrom } from '../../engine/running/ladderRaces';
import { cleanPlanningSettings } from '../integrations/backupClean/cleanPlanningSettings';
import { primePlanningRegisters } from '../../state/planningSync';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';

// Somebody who never trained and picks a race. Made-up profiles.

const TODAY = '2026-12-22';
const START = '2026-12-21';
const RACE_LADDER_WEEKS = RACE_LADDER.length;
const RACE = '2027-02-28';

const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}

async function inputFor(answers: Partial<StartAnswers> = {}): Promise<HorizonChangeInput> {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, beginner: true, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  return {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  };
}

async function start(answers: Partial<StartAnswers> = {}): Promise<void> {
  expect((await applyHorizonPlanNow(await computeHorizonPlan(await inputFor(answers)), { prime: primePlanningRegisters })).status).toBe('applied');
  await open(2);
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

const CONTINUOUS = new Set(['tpl_easy_run', 'tpl_long_run', 'tpl_recovery_run', 'tpl_strides_run']);
const weekOf = (date: string) => Math.floor(daysBetween(START, date) / 7);
const isLong = (r: Row) => r.tpl === 'tpl_long_run' || r.tpl === 'tpl_walk_jog_long';
const heavyLegs = (r: Row) => r.t.type === 'strength' && isLegHeavyTemplate(r.t);

function expectSafe(all: Row[], race: string): void {
  const training = all.filter((r) => r.tpl !== 'tpl_race');
  for (const r of training) {
    const week = weekOf(r.date);
    const say = `${r.date} ${r.tpl} ${r.minutes}`;
    if (week < RACE_LADDER_WEEKS) expect(CALM_HARD_TEMPLATES.has(r.tpl), say).toBe(false);
    if (week < 7) expect(CONTINUOUS.has(r.tpl), say).toBe(false);
    if (r.t.type === 'strength' && week < 4) expect(r.minutes, say).toBeLessThanOrEqual([35, 45, 55, 65][week]);
    const toRace = daysBetween(r.date, race);
    if (toRace >= 1 && toRace <= 6) expect(heavyLegs(r), say).toBe(false);
    if (toRace <= -1 && toRace >= -7) expect(heavyLegs(r), say).toBe(false);
    if (toRace <= -1 && toRace >= -14) {
      expect(CALM_HARD_TEMPLATES.has(r.tpl), say).toBe(false);
      if (r.t.type !== 'recovery') expect(r.minutes, say).toBeLessThanOrEqual(45);
    }
  }
  // The long run never leaps, and after the race it starts lower than before it.
  const long = training.filter(isLong);
  for (let i = 1; i < long.length; i++) {
    const before = Math.max(...long.slice(Math.max(0, i - 4), i).map((r) => r.minutes));
    expect(long[i].minutes, long[i].date).toBeLessThanOrEqual(Math.round((before * 1.1) / 5) * 5 + 5);
  }
}

const snapshot = async () => JSON.stringify((await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test-i518' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('a race for somebody who starts from nothing', () => {
  for (const answers of [
    { race: '5k' }, { race: '10k' }, { race: 'half', goalDate: '2027-04-04' },
    { daysPerWeek: 3 }, { daysPerWeek: 5 }, { daysPerWeek: 6 }, { strength: false, daysPerWeek: 4 },
    { goalDate: '2027-01-10' }, { goalDate: '2027-03-27' },
  ] as Partial<StartAnswers>[]) {
    it(`has a safe plan: ${JSON.stringify(answers)}`, async () => {
      await start(answers);
      const all = await rows();
      expect(all.some((r) => r.tpl === 'tpl_race')).toBe(true);
      expect(all.some((r) => r.tpl === 'tpl_walk_jog')).toBe(true);
      expectSafe(all, answers.goalDate ?? RACE);
    });
  }

  it('the 10 km of ten weeks, week by week', async () => {
    await start();
    const all = await rows();
    const runs = (week: number) => all.filter((r) => weekOf(r.date) === week && r.t.type !== 'strength' && r.t.type !== 'recovery').map((r) => `${r.tpl.slice(4)} ${r.minutes}`);
    expect(runs(0)).toEqual(['walk_jog 20', 'walk_jog_long 30']);
    expect(runs(2)).toEqual(['walk_jog 30', 'walk_jog_long 40']);
    expect(runs(7)).toEqual(['easy_run 20', 'walk_jog_long 50']);
    expect(runs(9)).toEqual(['easy_run 20', 'race 60']);
    expect(runs(10)).toEqual(['easy_run 20', 'walk_jog_long 35']);
    expect(runs(11)).toEqual(['easy_run 25', 'walk_jog_long 45']);
    expect(runs(12)).toEqual(['easy_run 30', 'walk_jog_long 50']);
    expect(runs(15)).toEqual(['easy_run 35', 'long_run 45']);
  });

  it('says how long to jog and walk', async () => {
    await start();
    const program = (await ProgramsRepo.getAll())[0];
    const first = (await rows()).find((r) => r.tpl === 'tpl_walk_jog')!;
    expect(walkJogOn(first.t, first.date, program)).toEqual({ jog: 1, walk: 2 });
    expect(walkJogOn(first.t, addDays(first.date, 7 * RACE_LADDER_WEEKS), program)).toBeUndefined();
  });

  it('opening again, and the weekly prescription, change nothing', async () => {
    await start({ daysPerWeek: 5 });
    const before = await snapshot();
    await open(3);
    expect(await snapshot()).toBe(before);
    for (const day of [TODAY, '2027-01-04', '2027-01-18', '2027-02-08', '2027-02-22', '2027-03-08']) {
      at(day);
      await open();
      await runWeeklyPrescriptionStep(day);
      await open(2);
      expectSafe(await rows(), RACE);
    }
  });

  for (const logged of [true, false]) {
    it(`the weeks after the race stay easy once it is behind you (${logged ? 'logged' : 'not logged'})`, async () => {
      await start({ daysPerWeek: 5 });
      if (logged) {
        const race = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_race')!;
        await SessionLogsRepo.put({ id: 'race', templateId: 'tpl_race', plannedSessionId: race.id, type: 'cardio', completedDate: RACE, completedAt: `${RACE}T10:00:00.000Z`, variant: 'full', durationMinutes: 78, source: 'manual' } as SessionLog);
      }
      for (const day of [RACE, addDays(RACE, 1), addDays(RACE, 6), addDays(RACE, 10)]) {
        at(day);
        await open(2);
        expectSafe(await rows(), RACE);
      }
    });
  }

  it('a race that moves takes the short days along, and gives the old ones their length back', async () => {
    await start();
    const goal = (await TrainingGoalsRepo.getAll())[0];
    const later = addDays(RACE, 28);
    await TrainingGoalsRepo.put({ ...goal, targetDate: later });
    await open(2);
    const planned = await PlannedSessionsRepo.getAll();
    expect(planned.filter((s) => s.raceEase && (s.scheduledDate < addDays(later, -6) || s.scheduledDate > addDays(later, 14)))).toEqual([]);
    expect(planned.filter((s) => s.scheduledDate < addDays(later, -6) && s.plannedMinutes)).toEqual([]);
    expectSafe(await rows(), later);
  });

  const legsIn = async (from: string, until: string) => (await rows()).filter((r) => heavyLegs(r) && r.date >= from && r.date <= until).map((r) => r.date);
  const around = [addDays(RACE, -6), addDays(RACE, 7)] as const;
  for (const [what, change] of [
    ['moves', async () => { const g = (await TrainingGoalsRepo.getAll())[0]; await TrainingGoalsRepo.put({ ...g, targetDate: '2027-04-25' }); }],
    ['is archived', async () => { const g = (await TrainingGoalsRepo.getAll())[0]; await TrainingGoalsRepo.put({ ...g, status: 'archived', targetDate: undefined }); }],
    ['loses the calm entry', async () => { await SettingsRepo.set({ calmStart: undefined, calmLadder: undefined }); }],
  ] as [string, () => Promise<void>][]) {
    it(`the heavy legs come back when the race ${what}`, async () => {
      await start({ daysPerWeek: 5 });
      expect(await legsIn(...around)).toEqual([]);
      const count = (await PlannedSessionsRepo.getAll()).length;
      await change();
      await open(3);
      const back = await legsIn(...around);
      // Without the ladder a race keeps the rules of somebody who trains (one leg day in the week after it).
      expect(back.length).toBeGreaterThanOrEqual(what === 'loses the calm entry' ? 1 : 2);
      expect((await PlannedSessionsRepo.getAll()).length).toBeGreaterThanOrEqual(count - 1);
      const once = await snapshot();
      await open(2);
      expect(await snapshot()).toBe(once);
    });
  }

  const runningOf = (week: Row[]) => week.filter((r) => r.t.type !== 'strength' && r.t.type !== 'recovery').reduce((n, r) => {
    const turn = walkJogOn(r.t, r.date, null);
    return n + (turn ? (r.minutes * turn.jog) / (turn.jog + turn.walk) : r.minutes);
  }, 0);
  for (const [daysPerWeek, goalDate] of [[3, '2027-05-09'], [5, RACE], [5, '2027-05-09'], [6, '2027-05-05']] as [StartAnswers['daysPerWeek'], string][]) {
    it(`no leap after the ladder or after a race: ${daysPerWeek} days, race ${goalDate}`, async () => {
      await start({ daysPerWeek, goalDate });
      const minutes: number[] = [];
      const long: number[] = [];
      // The plan holds sixteen weeks, so the days pass and every week is read when it is there.
      for (let week = 0; week < 26; week++) {
        const monday = addDays(START, 7 * week);
        if (week > 0) at(monday);
        await open();
        const all = (await rows()).filter((r) => weekOf(r.date) === week);
        minutes.push(Math.round(runningOf(all)));
        long.push(all.find(isLong)?.minutes ?? 0);
      }
      for (let w = 1; w < 26; w++) {
        const before = Math.max(...minutes.slice(Math.max(0, w - 4), w));
        if (w >= 7) expect(minutes[w], `week ${w + 1}: ${minutes.join(' ')}`).toBeLessThanOrEqual(before * 1.35);
      }
      const third = weekOf(goalDate) + 3;
      expect(long[third], long.join(' ')).toBeGreaterThan(0);
      expect(long[third], long.join(' ')).toBeLessThanOrEqual(55);
    }, 60_000);
  }

  for (const race of ['2027-02-24', '2027-02-27', '2027-03-21', '2027-05-05']) {
    it(`no running on the first two days after a race on ${race}`, async () => {
      await start({ daysPerWeek: 6, goalDate: race });
      const all = await rows();
      expectSafe(all, race);
      expect(all.filter((r) => daysBetween(race, r.date) >= 1 && daysBetween(race, r.date) <= 2 && r.t.type !== 'strength' && r.t.type !== 'recovery')).toEqual([]);
      const before = await snapshot();
      await open(2);
      expect(await snapshot()).toBe(before);
    });
  }

  it('a second race gets the same days', async () => {
    await start({ daysPerWeek: 5 });
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...goal, id: 'second', targetDate: '2027-04-11' });
    await open(3);
    const all = await rows();
    expectSafe(all, RACE);
    expectSafe(all, '2027-04-11');
  });

  it('a logged race keeps its easy weeks when its goal is archived', async () => {
    await start({ daysPerWeek: 5 });
    const race = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_race')!;
    await SessionLogsRepo.put({ id: 'race', templateId: 'tpl_race', plannedSessionId: race.id, type: 'cardio', completedDate: RACE, completedAt: `${RACE}T10:00:00.000Z`, variant: 'full', durationMinutes: 78, source: 'manual' } as SessionLog);
    at(addDays(RACE, 1));
    await open(2);
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...goal, status: 'archived', targetDate: undefined });
    await open(2);
    expectSafe(await rows(), RACE);
  });

  it('a damaged mark keeps the training', async () => {
    await start();
    for (const raceEase of ['x', {}, { templateId: 'tpl_race' }, { templateId: 'tpl_easy_run', plannedMinutes: -30 }]) {
      // The first after the opening week by date: storage gives them by random id, and week one allows no 40 minutes.
      const row = (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === 'tpl_upper_a' && weekOf(s.scheduledDate) >= 1)
        .sort((x, y) => x.scheduledDate.localeCompare(y.scheduledDate))[0];
      await PlannedSessionsRepo.put({ ...row, plannedMinutes: 40, raceEase: raceEase as never });
      await open(2);
      const { raceEase: _mark, ...kept } = (await PlannedSessionsRepo.getAll()).find((s) => s.id === row.id)!;
      expect(kept).toMatchObject({ templateId: 'tpl_upper_a', plannedMinutes: 40 });
    }
    expectSafe(await rows(), RACE);
  });

  it('a race too long for the time says so', async () => {
    const text = (await computeHorizonPlan(await inputFor({ race: 'half', goalDate: '2027-03-21' }))).notes.join(' ');
    expect(text).toContain('Je langste training voor je wedstrijd is ongeveer 60 minuten.');
  });

  for (const [race, weeks, warns] of [['full', 16, true], ['full', 24, true], ['half', 17, true], ['half', 24, false], ['10k', 9, false]] as [string, number, boolean][]) {
    it(`a ${race} after ${weeks} weeks ${warns ? 'gets' : 'needs no'} warning`, async () => {
      const setup = buildFirstPlan({ ...defaultAnswers('race'), race: race as StartAnswers['race'], goalDate: addDays(START, 7 * weeks + 6), beginner: true }, await SessionTemplatesRepo.getAll(), TODAY);
      expect(setup.lines.some((l) => l.startsWith('Je langste training voor je wedstrijd'))).toBe(warns);
    });
  }

  for (const [race, allowedDays] of [['2027-02-28', [5, 6, 7]], ['2027-02-25', undefined], ['2027-02-26', undefined]] as [string, StartAnswers['allowedDays'] | undefined][]) {
    it(`heavy legs just before a race on ${race} come back too`, async () => {
      const answers = { goalDate: race, ...(allowedDays ? { allowedDays, daysPerWeek: 3 as const } : { daysPerWeek: 5 as const }) };
      await start(answers);
      expectSafe(await rows(), race);
      const goal = (await TrainingGoalsRepo.getAll())[0];
      await TrainingGoalsRepo.put({ ...goal, targetDate: '2027-05-02' });
      await open(3);
      // One leg day in every week of the plan.
      const all = await rows();
      const weeks = new Set(all.filter((r) => r.t.type === 'strength').map((r) => r.date).map(weekOf));
      const withLegs = new Set(all.filter(heavyLegs).map((r) => weekOf(r.date)));
      expect([...weeks].filter((w) => !withLegs.has(w))).toEqual([]);
    });
  }

  it('the proposal shows the minutes of the days around the race', async () => {
    const plan = await computeHorizonPlan(await inputFor({ daysPerWeek: 5 }));
    const on = (date: string) => plan.proposal.changes.find((c) => c.newSessionDraft?.scheduledDate === date && c.newSessionDraft.templateId === 'tpl_walk_jog_long')?.plannedMinutes;
    expect([on('2027-03-07'), on('2027-03-14')]).toEqual([35, 45]);
  });

  it('a training you fixed yourself stays as it is', async () => {
    await start();
    const legs = (await PlannedSessionsRepo.getAll()).find((s) => s.scheduledDate === '2027-02-17')!;
    expect(legs.templateId).toBe('tpl_lower_a');
    const mine = { ...legs, scheduledDate: '2027-02-24', weekStartDate: '2027-02-22', lock: { by: 'user' as const, at: `${TODAY}T08:00:00.000Z` } };
    await PlannedSessionsRepo.put(mine);
    await open(2);
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === legs.id)).toEqual(mine);
  });

  it('the proposal names the week as it will be', async () => {
    const plan = await computeHorizonPlan(await inputFor({ daysPerWeek: 5 }));
    const text = plan.notes.join(' ');
    expect(text).toContain('Wandelen en joggen');
    expect(text).not.toContain('Rustige duurloop');
    expect(text).toContain('steeds 1 minuut rustig joggen en 2 minuten wandelen');
    expect(text).toContain('Reken erop dat je ook dan stukken wandelt.');
  });

  it('turning the calm entry off gives the ordinary plan', async () => {
    await start({ daysPerWeek: 5 });
    await SettingsRepo.set({ calmStart: undefined, calmLadder: undefined });
    await open(2);
    const all = await rows();
    // A walk only stands right around the race.
    expect(all.filter((r) => /walk_jog|tpl_walk$/.test(r.tpl) && Math.abs(daysBetween(r.date, RACE)) > 7)).toEqual([]);
    expect(all.some((r) => /walk_jog/.test(r.tpl))).toBe(false);
    expect(all.some((r) => r.tpl === 'tpl_tempo_run')).toBe(true);
  });
});

describe('who does not get the ladder', () => {
  it('a plan from before it keeps its two calm weeks until you start again', async () => {
    const input = await inputFor();
    await applyHorizonPlanNow(await computeHorizonPlan({ ...input, settings: { ...input.settings, calmLadder: undefined } }), { prime: primePlanningRegisters });
    await open(2);
    const all = await rows();
    expect(all.some((r) => /walk_jog/.test(r.tpl))).toBe(false);
    expect(all.some((r) => r.tpl === 'tpl_tempo_run')).toBe(true);
  });

  it('somebody who trains', async () => {
    const templates = await SessionTemplatesRepo.getAll();
    expect(buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, beginner: false }, templates, TODAY).settings.calmLadder).toBeUndefined();
    expect(buildFirstPlan({ ...defaultAnswers('trek'), goalDate: '2027-07-25', beginner: false }, templates, TODAY).settings.calmLadder).toBeUndefined();
  });

  it('a damaged backup', () => {
    const good: Record<string, unknown> = { calmLadder: 'hikes' };
    const bad: Record<string, unknown> = { calmLadder: true };
    const skipped = { n: 0 };
    cleanPlanningSettings(good, skipped);
    cleanPlanningSettings(bad, skipped);
    expect([good, bad, skipped.n]).toEqual([{ calmLadder: 'hikes' }, {}, 1]);
  });
});

describe('the ladder itself', () => {
  it('grows step by step and walks until week 8', () => {
    RACE_LADDER.slice(1).forEach((w, i) => {
      const prev = RACE_LADDER[i];
      expect(w.long.value.minutes).toBeLessThanOrEqual(Math.max(...RACE_LADDER.slice(0, i + 1).map((x) => x.long.value.minutes)) + 5);
      expect(w.long.value.walkJog.jog - prev.long.value.walkJog.jog).toBeLessThanOrEqual(2);
      expect(w.short.value.walkJog === null).toBe(i + 1 >= 7);
    });
  });

  it('tempo starts after the ladder, or not at all before the race', () => {
    const ladder = { start: START, races: [] };
    const block = (raceWeek: string) => ({ raceWeek, blockStart: addDays(raceWeek, -56) });
    expect(blockTempoFrom(block('2027-02-22'), ladder)).toBeUndefined();
    expect(blockTempoFrom(block('2027-05-03'), ladder)).toBe('2027-03-29');
    expect(blockTempoFrom(block('2027-02-22'), undefined)).toBe('2026-12-28');
  });

  it('the road to the race promises no tempo', async () => {
    await start();
    const [goals, settings, planned, templates] = await Promise.all([TrainingGoalsRepo.getAll(), SettingsRepo.get(), PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll()]);
    const road = raceRoad({ goals, milestones: [], settings, planned, logs: [], templates, leave: [], today: TODAY, mode: 'drempel', register: undefined, proposalWaiting: false, hasUsableTest: false })!;
    expect(road.line).toBe('Wedstrijd op zo 28 feb.');
    expect(road.parts.map((p) => p.text)).toEqual(['Tot ma 22 feb: rustig opbouwen.', 'Vanaf ma 22 feb: afbouw. Kortere trainingen.', 'Wedstrijd op zo 28 feb.']);
    expect(road.notes).toEqual([]);
    expect(mondayOfWeek(RACE)).toBe('2027-02-22');
  });
});

describe('a race added later by somebody who started from nothing', () => {
  const race = () => buildGoalDraft({ id: 'later', now: `${TODAY}T08:00:00.000Z`, tile: 'run_race', details: { variant: '10k' }, date: RACE, name: '', priority: 'top', order: 0 });
  const facts = async (today: string) => ({ settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), logs: await SessionLogsRepo.getAll(), today, kind: 'run_race' as const, dated: true });

  for (const daysPerWeek of [3, 4]) {
    it(`gets the ladder after a yes, in the plan and in the proposal: ${daysPerWeek} days`, async () => {
      await start({ goal: 'fit', daysPerWeek });
      const goal = race();
      expect(goalNeedsAnswer(await facts(TODAY))).toBe(true);
      const calm = beginnerStart({ ...(await facts(TODAY)), goals: [goal], templates: [], milestones: [], program: null });
      const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [goal], settings: calm.settings, notes: calm.lines });
      expect(plan.notes.join(' ')).toContain('Je begint met wandelen en joggen');
      expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
      await open(2);
      const all = await rows();
      expect(all.some((r) => r.tpl === 'tpl_race')).toBe(true);
      expectSafe(all, RACE);
      // The ladder runs, so a second race needs no question.
      expect(goalNeedsAnswer(await facts(TODAY))).toBe(false);
    });
  }

  for (const tile of ['trail', 'triathlon'] as const) {
    it(`a ${tile} starts just as gently`, async () => {
      await start({ goal: 'fit', beginner: true });
      const goal = buildGoalDraft({ id: tile, now: `${TODAY}T08:00:00.000Z`, tile, details: { distanceKm: 15 }, date: RACE, name: '', priority: 'top', order: 0 });
      const calm = beginnerStart({ ...(await facts(TODAY)), goals: [goal], templates: [], milestones: [], program: null });
      expect(calm.lines.join(' ')).toContain('Je wedstrijd valt binnen die weken');
      await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [goal], settings: calm.settings, notes: calm.lines }), { prime: primePlanningRegisters });
      await open(2);
      const first = (await rows()).filter((r) => weekOf(r.date) < 7);
      expect(first.filter((r) => CONTINUOUS.has(r.tpl) || CALM_HARD_TEMPLATES.has(r.tpl))).toEqual([]);
      expect(first.filter((r) => weekOf(r.date) === 0 && r.t.type === 'strength').every((r) => r.minutes <= 35)).toBe(true);
    });
  }

  it('a race that is already in the plan can change without the question', async () => {
    expect(goalNeedsAnswer({ ...(await facts(TODAY)), was: race() })).toBe(false);
    expect(goalNeedsAnswer({ ...(await facts(TODAY)), was: { ...race(), targetDate: '2026-06-07' } })).toBe(true);
    expect(goalNeedsAnswer({ ...(await facts(TODAY)), was: { ...race(), status: 'paused', targetDate: undefined } })).toBe(true);
  });
});
