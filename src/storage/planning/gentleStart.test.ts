import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GoalKindId } from '../../models/goals';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { goalNeedsAnswer } from '../../engine/planning/beginnerQuestion';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { runNowFrom } from '../../engine/planning/startNow';
import { planUpdateAdvice, planUpdateConsent, planUpdateProposal } from '../../engine/planning/planUpdateOffer';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { forgeShown } from '../../engine/forge/session/forgeShown';
import { BUDGET_ADVICE, weekValue } from '../../engine/forge/muscles/muscleBudget';
import { primePlanningRegisters } from '../../state/planningSync';
import { knownAtStart } from '../../engine/settings/startPlanSettings';
import { ladderText } from '../../text/ladder';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, DEFAULT_SETTINGS, syncProgramHorizon, TrainingGoalsRepo, wipeAllData, type AppSettings } from '../core/database';
import { settingsAfterFullRestore } from '../integrations/backupMerge';
import { cleanPlanningSettings } from '../integrations/backupClean/cleanPlanningSettings';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';

// Somebody who starts toward a race, from nothing or from what they run now. Made-up profiles.

/** What you run now, as the start asks it. 'none' trains, but does not run. */
const RUNS = { short: { weekKm: 'to10', longestKm: 5 }, hour: { weekKm: 'to20', longestKm: 10 }, long: { weekKm: 'to30', longestKm: 15 } } as const;
const CHOICES = ['none', 'short', 'hour', 'long'] as const;
const runs = (choice: (typeof CHOICES)[number]): Partial<StartAnswers> =>
  (choice === 'none' ? { beginner: false, running: 'none' } : { beginner: false, ...RUNS[choice], running: runNowFrom(RUNS[choice]) });

const TODAY = '2026-12-22';
const START = '2026-12-21';
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}

async function start(answers: Partial<StartAnswers>) {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-04-11', ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  await open(2);
  return { setup, plan };
}

interface Row { id: string; date: string; week: number; tpl: string; t: SessionTemplate; minutes: number }
async function rows(): Promise<Row[]> {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped')
    .map((s) => ({ id: s.id, date: s.scheduledDate, week: Math.floor(daysBetween(START, s.scheduledDate) / 7), tpl: s.templateId, t: byId.get(s.templateId)!, minutes: plannedMinutesOf(s, byId.get(s.templateId)!, program) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test-start' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

const strengthOf = (all: Row[], week: number) => all.filter((r) => r.week === week && r.t.type === 'strength').map((r) => r.minutes);
const TEMPO = new Set(['tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent']);
const accept = async (settings: Partial<AppSettings>) => {
  await applyHorizonPlanNow(await computeHorizonPlan({ title: 'T', why: 'T', explanation: 'T', trigger: 'availability_changed', settings }), { prime: primePlanningRegisters });
  await open(2);
};
const facts = async (today = TODAY) => ({
  settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(),
  milestones: [], program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), today,
});
const plan = async () => (await rows()).map((r) => `${r.date} ${r.tpl} ${r.minutes}`);
const offers = async (today = TODAY) => planUpdateAdvice({ ...(await facts(today)), responded: () => false }).map((a) => a.id);
// The full strength training, so that only the limit of the ladder shortens it.
const LIFTER = { strengthExperience: 'gevorderd' } as const;

describe('strength beside the ladder of walking and jogging', () => {
  it('holds 55 minutes until the runs have no breaks, and is back at its own length four weeks later', async () => {
    await start({ beginner: true, goalDate: '2027-06-27', ...LIFTER });
    const seen: number[] = [];
    for (let week = 0; week < 18; week++) {
      at(addDays(START, 7 * week));
      await open();
      seen.push(Math.max(...strengthOf(await rows(), week)));
    }
    expect(seen).toEqual([35, 45, ...Array(12).fill(55), 65, 65, 75, 75]);
  });

  it('is not short again after a later race', async () => {
    await start({ beginner: true, goalDate: '2027-05-30', ...LIFTER });
    const later: number[] = [];
    for (let week = 25; week < 30; week++) {
      at(addDays(START, 7 * week));
      await open();
      later.push(Math.max(...strengthOf(await rows(), week)));
    }
    expect(later).toEqual([75, 75, 75, 75, 75]);
  });

  it('still gives the large muscles about four sets a week', async () => {
    await start({ beginner: true, daysPerWeek: 4, ...LIFTER });
    const program = (await ProgramsRepo.getAll())[0];
    const settings = await SettingsRepo.get();
    const week = (await rows()).filter((r) => r.week === 5 && r.t.type === 'strength');
    const sets = weekValue(week.map((r) => forgeShown({ template: r.t, date: r.date, program, settings, logs: [] }).capped.slots));
    for (const muscle of ['quadriceps', 'hamstrings', 'glutes', 'chest', 'lats', 'upper_back'] as const) expect(sets[muscle], muscle).toBeGreaterThanOrEqual(BUDGET_ADVICE.minimum);
  });

  it('keeps its length for somebody who trains but does not run yet', async () => {
    const { setup } = await start({ ...runs('none'), ...LIFTER });
    expect(setup.settings).toMatchObject({ calmLadder: 'gentle', calmStrength: 'full' });
    expect(setup.lines.join(' ')).not.toContain('Kracht is in week 1');
    const all = await rows();
    expect(Math.max(...strengthOf(all, 0))).toBe(75);
    expect(all.filter((r) => r.week === 0).some((r) => r.tpl === 'tpl_walk_jog')).toBe(true);
    // Without that experience it is short as well.
    const templates = await SessionTemplatesRepo.getAll();
    expect(buildFirstPlan({ ...defaultAnswers('race'), ...runs('none') }, templates, TODAY).settings.calmStrength).toBeUndefined();
  });
});

describe('the weeks between the ladder and a race', () => {
  it('has no first tempo run in the last weeks before it', async () => {
    await start({ beginner: true, goalDate: '2027-04-11' });
    expect((await rows()).filter((r) => TEMPO.has(r.tpl) && r.date < '2027-04-11')).toEqual([]);
    await SettingsRepo.set({ calmLadder: 'steady' });
    await open(2);
    expect((await rows()).some((r) => TEMPO.has(r.tpl) && r.date < '2027-04-11')).toBe(true);
  });

  it('has tempo when two whole weeks fit', async () => {
    const race = '2027-04-25';
    await start({ beginner: true, goalDate: race });
    at('2027-03-29');
    await open(2);
    const tempo = (await rows()).filter((r) => TEMPO.has(r.tpl) && r.date < race);
    expect(tempo.length).toBeGreaterThanOrEqual(2);
  });

  it('counts the runs per 5 minutes', async () => {
    for (const goalDate of ['2027-03-21', '2027-04-11']) {
      await wipeAllData();
      await runBootMigrations({ build: 'test-start' });
      await primePlanningRegisters();
      await start({ beginner: true, goalDate, daysPerWeek: 5 });
      const odd = (await rows()).filter((r) => r.t.type !== 'strength' && r.minutes % 5 !== 0).map((r) => `${r.date} ${r.tpl} ${r.minutes}`);
      expect(odd).toEqual([]);
    }
  });
});

describe('a start from your longest run', () => {
  const long = (all: Row[]) => all.filter((r) => r.tpl === 'tpl_long_run').map((r) => r.minutes);

  // With four days an hour also brings a third run (thirdRun.test.ts); the long run stays the one it was.
  it.each([3, 4, 5, 6])('an hour is the plan as it was, %i days', async (daysPerWeek) => {
    await start({ beginner: false, daysPerWeek });
    const was = await plan();
    const wasLong = long(await rows());
    await wipeAllData();
    await runBootMigrations({ build: 'test-start' });
    await primePlanningRegisters();
    const { setup } = await start({ ...runs('hour'), daysPerWeek });
    expect(setup.program.ownRun).toBeUndefined();
    if (daysPerWeek === 4) expect(long(await rows())).toEqual(wasLong);
    else expect(await plan()).toEqual(was);
  });

  it('half an hour begins short and never grows more than one step', async () => {
    const { setup } = await start(runs('short'));
    const minutes = long(await rows());
    expect(minutes[0]).toBe(35);
    expect(setup.lines).toContain(ladderText.running.short(35));
    let most = 30;
    for (const m of minutes) {
      expect(m, minutes.join(' ')).toBeLessThanOrEqual(Math.max(most + 5, Math.round((most * 1.1) / 5) * 5));
      most = Math.max(most, m);
    }
    expect(most).toBeGreaterThanOrEqual(60);
  });

  it('half an hour gives no run with tempo longer than the long run of that week', async () => {
    for (const goalDate of ['2027-01-17', '2027-01-31', '2027-02-18', '2027-04-11']) {
      await wipeAllData();
      await runBootMigrations({ build: 'test-start' });
      await primePlanningRegisters();
      await start({ ...runs('short'), goalDate, daysPerWeek: 6 });
      let most = 30;
      // A test run keeps its own length: it is a measurement with an easy part before and after it.
      const all = (await rows()).filter((r) => r.tpl !== 'tpl_test_run' && r.t.type !== 'strength' && r.t.type !== 'recovery' && r.week < 4 && r.date < goalDate);
      for (let week = 0; week < 4; week++) {
        const runs = all.filter((r) => r.week === week);
        for (const r of runs) expect(r.minutes, `${goalDate}: ${r.date} ${r.tpl}`).toBeLessThanOrEqual(Math.max(most + 5, Math.round((most * 1.1) / 5) * 5));
        most = Math.max(most, ...runs.map((r) => r.minutes));
      }
    }
  });

  it('the first proposal names the minutes of Week, also with a race soon', async () => {
    for (const race of ['5k', '10k', 'half', 'full'] as const) for (const goalDate of ['2027-01-03', '2027-01-07', '2027-01-17', '2027-01-21', '2027-02-01', '2027-02-14']) for (const choice of ['short', 'long'] as const) {
      await wipeAllData();
      await runBootMigrations({ build: 'test-start' });
      await primePlanningRegisters();
      const { setup } = await start({ ...runs(choice), race, goalDate, daysPerWeek: 4 });
      const named = /Je lange loop begint met (\d+) minuten(?: en in week 3 is hij (\d+))?/.exec(setup.lines.join(' '));
      if (!named) continue;
      expect(named[2] !== undefined, choice).toBe(choice === 'long');
      const all = (await rows()).filter((r) => r.tpl === 'tpl_long_run');
      const in3 = all.find((r) => r.week === 2)?.minutes;
      expect([all.find((r) => r.week === 0)?.minutes, named[2] ? in3 : undefined], `${race} ${goalDate} ${choice}`).toEqual([Number(named[1]), named[2] ? Number(named[2]) : undefined]);
    }
  }, 60_000);

  it('an hour and a half begins higher, with three runs a week and one strength training', async () => {
    const { setup } = await start({ ...runs('long'), race: 'half', daysPerWeek: 4 });
    const all = await rows();
    const minutes = long(all);
    expect(minutes.slice(0, 4)).toEqual([65, 75, 90, 60]);
    expect(setup.lines).toContain(ladderText.running.long(65, 90));
    expect(setup.lines).toContain(ladderText.running.oneStrength);
    const first = all.filter((r) => r.week === 1);
    expect(first.filter((r) => r.t.type === 'strength')).toHaveLength(1);
    expect(first.filter((r) => r.t.type !== 'strength' && r.t.type !== 'recovery')).toHaveLength(3);
  });

  it('a first run in the log does not pull the plan down', async () => {
    await start({ ...runs('long'), race: 'half' });
    const first = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_long_run' && s.scheduledDate < addDays(START, 7))!;
    await SessionLogsRepo.put({ id: 'l', templateId: 'tpl_long_run', plannedSessionId: first.id, type: 'cardio', completedDate: first.scheduledDate, completedAt: `${first.scheduledDate}T10:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual' } as SessionLog);
    at(addDays(START, 7));
    await open(2);
    expect(long(await rows()).slice(1, 3)).toEqual([75, 90]);
  });

  for (const choice of CHOICES) it(`opening again changes nothing: ${choice}`, async () => {
    await start(runs(choice));
    const was = await plan();
    await open(3);
    expect(await plan()).toEqual(was);
  });
});

describe('a plan that already runs', () => {
  it('keeps its strength until the offer is accepted', async () => {
    await start({ beginner: true, ...LIFTER });
    await SettingsRepo.set({ calmLadder: 'steady' });
    await open(2);
    const was = await plan();
    expect(Math.max(...strengthOf(await rows(), 5))).toBe(75);
    expect(await offers()).toEqual([`gentle-ladder:${START}`]);
    const notes = planUpdateProposal('ladder', await facts()).notes;
    expect(notes).toEqual([ladderText.gentle(55), ladderText.noLateTempo]);
    expect(planUpdateProposal('ladder', await facts()).sameDays).toBe(ladderText.planUpdate.sameDays);
    expect(planUpdateProposal('start', await facts()).sameDays).toBeUndefined();
    await open(2);
    expect(await plan()).toEqual(was);
    await accept(planUpdateConsent('ladder', TODAY));
    expect(Math.max(...strengthOf(await rows(), 5))).toBe(55);
    expect(await offers()).toEqual([]);
  });

  it('offers nothing about strength to who has none, or a light start', async () => {
    for (const answers of [{ strength: false }, {}]) {
      await wipeAllData();
      await runBootMigrations({ build: 'test-start' });
      await primePlanningRegisters();
      await start({ beginner: true, goalDate: '2027-06-27', ...answers });
      await SettingsRepo.set({ calmLadder: 'steady' });
      expect(await offers(), JSON.stringify(answers)).toEqual([]);
    }
  });

  it('offers nothing when a limit of your own is shorter already', async () => {
    for (const [sessionCap, ids] of [[45, []], [30, []], [60, [`gentle-ladder:${START}`]]] as const) {
      await wipeAllData();
      await runBootMigrations({ build: 'test-start' });
      await primePlanningRegisters();
      await start({ beginner: true, ...LIFTER, sessionCap });
      await SettingsRepo.set({ calmLadder: 'steady' });
      expect(await offers(), `${sessionCap}`).toEqual(ids);
    }
  });

  it('names the late tempo run only when the older ladder had one', async () => {
    await start({ beginner: true, goalDate: '2027-04-04', ...LIFTER });
    await SettingsRepo.set({ calmLadder: 'steady' });
    expect(planUpdateProposal('ladder', await facts()).notes).toEqual([ladderText.gentle(55)]);
  });

  it('with only two calm weeks gets the ladder after Akkoord, and not before', async () => {
    await start({ beginner: true });
    await SettingsRepo.set({ calmLadder: undefined });
    await open(2);
    const was = await plan();
    expect(was.some((r) => r.includes('walk_jog'))).toBe(false);
    expect(await offers()).toEqual([`ladder-start:${START}`]);
    const day = addDays(START, 8);
    at(day);
    await open(2);
    expect((await plan()).some((r) => r.includes('walk_jog'))).toBe(false);
    expect(await offers(day)).toEqual([`ladder-start:${START}`]);
    await accept(planUpdateConsent('start', day));
    expect(await SettingsRepo.get()).toMatchObject({ calmStart: addDays(START, 7), calmLadder: 'gentle' });
    expect((await plan()).some((r) => r.includes('walk_jog'))).toBe(true);
    expect(await offers(day)).toEqual([]);
  });

  it('is not offered the ladder once the calm weeks are over, without a race, or with regular training', async () => {
    await start({ beginner: true });
    await SettingsRepo.set({ calmLadder: undefined });
    const known = await facts();
    const ids = (over: object) => planUpdateAdvice({ ...known, ...over, responded: () => false }).map((a) => a.id);
    expect(ids({ today: addDays(START, 21) })).toEqual([]);
    expect(ids({ goals: [] })).toEqual([]);
    const logs = Array.from({ length: 24 }, (_, i) => ({ id: `l${i}`, templateId: 'tpl_easy_run', type: 'cardio', completedDate: addDays(TODAY, -2 * i - 2), durationMinutes: 40 }) as unknown as SessionLog);
    expect(ids({ logs })).toEqual([]);
  });
});

describe('a goal without a date that already steers', () => {
  it('is not asked again at an edit after "Nee"', async () => {
    await start({ beginner: false });
    const wish = buildGoalDraft({ id: 'wish', now: '', tile: 'run_race', details: { variant: '10k' }, date: undefined, name: '', priority: 'top', order: 0 });
    const known = { ...(await facts()), goals: [wish], kind: 'run_race' as const, dated: false };
    const steering = { ...known, settings: { ...known.settings, goalWithoutDate: 'steer' as const } };
    expect(goalNeedsAnswer(steering)).toBe(true);
    expect(goalNeedsAnswer({ ...steering, was: wish })).toBe(false);
    // Another kind, or one that waited until now, is a new question.
    expect(goalNeedsAnswer({ ...steering, kind: 'trek_hut' as GoalKindId, was: wish })).toBe(true);
    expect(goalNeedsAnswer({ ...known, settings: { ...known.settings, goalWithoutDate: 'wait' }, dated: true, was: wish })).toBe(true);
  });
});

it('the first proposal names no minutes beside an amount or ambition of your own', async () => {
  const templates = await SessionTemplatesRepo.getAll();
  const lines = (stored: object) => buildFirstPlan({ ...defaultAnswers('race'), ...runs('short') }, templates, TODAY, undefined, undefined, knownAtStart(stored, [])).lines.join(' ');
  expect(lines({ ambition: 'standaard', kindAmount: {} })).toContain('Je lange loop begint met');
  for (const stored of [{ ambition: 'stevig' }, { kindAmount: { long: 'more' } }]) expect(lines(stored)).not.toContain('Je lange loop begint met');
});

it('a full restore takes the length of strength from the file with its ladder', () => {
  const device = { ...DEFAULT_SETTINGS, calmLadder: 'gentle', calmStrength: 'full' } as AppSettings;
  expect(settingsAfterFullRestore(device, { calmLadder: 'gentle' }).calmStrength).toBeUndefined();
  expect(settingsAfterFullRestore(device, { calmLadder: 'gentle', calmStrength: 'full' }).calmStrength).toBe('full');
  expect(settingsAfterFullRestore(device, {}).calmStrength).toBe('full');
});

it('a back-up keeps the consent and drops anything else', () => {
  const good: Record<string, unknown> = { calmLadder: 'gentle', calmStrength: 'full' };
  const bad: Record<string, unknown> = { calmLadder: 'soft', calmStrength: true };
  const skipped = { n: 0 };
  cleanPlanningSettings(good, skipped);
  cleanPlanningSettings(bad, skipped);
  expect([good, bad, skipped.n]).toEqual([{ calmLadder: 'gentle', calmStrength: 'full' }, {}, 2]);
});
