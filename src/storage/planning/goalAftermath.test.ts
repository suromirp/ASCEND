import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { closingAdviceId } from '../../engine/goals/goalClosing';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { mainGoal } from '../../engine/goals/mainGoal';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { afterMainText, planUpdateAdvice, planUpdateChange, planUpdateProposal } from '../../engine/planning/planUpdateOffer';
import { plannedMinutesOf, resolveVariantDuration } from '../../engine/planning/substitutions';
import type { StartGoalKind } from '../../engine/week/weekShape';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, resolveProgramWeek } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalEngineConfigRepo, GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';
import type { RestWeekday } from '../../engine/week/restDay';
import { planRestDayChange } from '../../engine/week/restDayProposal';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { patternDays } from '../../engine/planning/planPass';
import { planEndDay } from '../../engine/planning/programLayout';
import { isHardRun, isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { routeTrek } from '../../engine/planning/trekRoute';
import { trekEnd, trekRecoveryDays } from '../../engine/planning/trekPhases';
import { afterGoalWindows } from '../../engine/running/afterGoalWindows';
import { raceBlocks } from '../../engine/running/raceBlock';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { goalsText } from '../../text/goals';
import type { PlannedSession } from '../../models/training';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';

// What stays behind in a plan when a goal is over, moves, changes or goes. Made-up profiles.

const TODAY = '2026-12-22';
const START = '2026-12-21';
const dayOf = (week: number, weekday: number) => addDays(START, 7 * (week - 1) + weekday);
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open(times = 2) {
  let last: Awaited<ReturnType<typeof syncProgramHorizon>> | undefined;
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    last = await syncProgramHorizon();
  }
  await primePlanningRegisters();
  return last;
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
  await open();
}

const trekOn = (date: string, days = 5) =>
  buildGoalDraft({ id: 'trek', now: `${TODAY}T08:00:00.000Z`, tile: 'trek', details: { shelter: 'hut', days, distanceKm: 16 * days, gainM: 800 * days, lossM: 800 * days }, date, name: 'Tweede tocht', priority: 'top', order: 1 });
const raceOn = (date: string, distanceKm = 10, id = 'race') =>
  buildGoalDraft({ id, now: `${TODAY}T08:00:00.000Z`, tile: 'run_race', details: { distanceKm }, date, name: 'Herfstloop', priority: 'voortop', order: 1 });

async function change(goals: TrainingGoal[]) {
  const plan = await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals });
  await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  await open();
  return plan;
}

// A plan from before the calm days around a goal (calmGoalDays.ts): the goals stand in it without that Akkoord. With it
// the same trainings are lighter still.
const WITH_AND_WITHOUT = [['a plan from before the calm days', false], ['the calm days', true]] as const;
async function goalsIn(goals: TrainingGoal[], calm: boolean): Promise<void> {
  await change(goals);
  if (calm) return;
  await SettingsRepo.set({ calmGoalDays: undefined });
  await open(3);
}

async function rows(from: string, until: string) {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.status !== 'skipped' && s.scheduledDate >= from && s.scheduledDate <= until)
    .map((s) => ({ date: s.scheduledDate, tpl: s.templateId, minutes: plannedMinutesOf(s, byId.get(s.templateId)!, program), row: s }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.tpl.localeCompare(b.tpl));
}
const short = (all: Awaited<ReturnType<typeof rows>>) => all.map((r) => `${r.date} ${r.tpl} ${r.minutes}`);
const snapshot = async () => JSON.stringify([(await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)), await ProgramsRepo.getAll()]);

async function expectStill(): Promise<void> {
  const was = await snapshot();
  for (let i = 0; i < 3; i++) {
    const result = await open(1);
    expect(result?.repairs?.lines ?? []).toEqual([]);
    expect(await snapshot()).toBe(was);
  }
}

const facts = async (today: string) => ({ settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), milestones: await GoalMilestonesRepo.getAll(), logs: [], templates: await SessionTemplatesRepo.getAll(), program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), today });
const offers = async (today: string, declined: string[] = []) => planUpdateAdvice({ ...(await facts(today)), responded: (id) => declined.includes(id) });
const goalNow = async (id: string) => (await TrainingGoalsRepo.getAll()).find((g) => g.id === id)!;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('a main goal that is over but not closed', () => {
  const day = dayOf(16, 5);
  const main = async () => mainGoal(await TrainingGoalsRepo.getAll(), await GoalMilestonesRepo.getAll(), 'live')!;

  for (const next of ['trek', 'race'] as const) {
    it(`lets the plan go on to a ${next} after your Akkoord`, async () => {
      await start('trek', { goalDate: day });
      const nextDay = dayOf(36, 5);
      await change([next === 'trek' ? trekOn(nextDay) : raceOn(nextDay)]);
      const past = await main();
      const closing = closingAdviceId(past.id);
      const today = addDays(day, 60);
      at(today);
      await open();
      expect((await rows(today, addDays(nextDay, -1))).length).toBe(0);
      const [offer] = await offers(today, [closing]);
      expect(afterMainText(await facts(today))).toContain(next === 'trek' ? 'verder naar Tweede tocht' : 'verder naar Herfstloop');
      expect(offer).toMatchObject({ planUpdate: 'pastMain', id: `main-past:${past.id}:${next}` });
      expect((await offers(today, [closing, offer.id])).some((a) => a.planUpdate === 'pastMain')).toBe(false);

      const before = await snapshot();
      const f = await facts(today);
      const plan = await computeHorizonPlan({ ...planUpdateProposal('pastMain', f), trigger: 'availability_changed', ...planUpdateChange('pastMain', f) });
      expect(plan.notes[0]).toContain(next === 'trek' ? 'maar gaat verder naar Tweede tocht' : 'maar gaat verder naar Herfstloop');
      expect(await snapshot()).toBe(before);
      const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
      expect(result.status).toBe('applied');
      await open();
      const ahead = await rows(today, addDays(nextDay, -1));
      expect(ahead.length).toBeGreaterThan(30);
      if (next === 'trek') {
        expect(plan.notes.join(' ')).toContain('Je weken tellen terug vanaf Tweede tocht.');
        // The route of the trek that is over asks nothing of the hikes any more.
        expect(routeTrek(await TrainingGoalsRepo.getAll(), await GoalMilestonesRepo.getAll(), await SettingsRepo.get())?.ids).toEqual(['trek']);
        expect(resolveProgramWeek((await ProgramsRepo.getAll())[0], nextDay)?.phase.id).toBe('phase_taper');
        expect(ahead.some((r) => r.tpl === 'tpl_mountain_hike')).toBe(true);
      } else expect((await rows(nextDay, nextDay)).map((r) => r.tpl)).toContain('tpl_race');
      await expectStill();
      // The goal itself is only yours to close, and it asks nothing again.
      expect(await goalNow(past.id)).toMatchObject({ status: 'active', targetDate: day, passedDate: day });
      expect((await offers(today, [closing])).some((a) => a.planUpdate === 'pastMain')).toBe(false);
      // With another day it is the main goal again.
      expect(mainGoal([{ ...past, passedDate: day, targetDate: addDays(day, 200) }], [{ goalId: past.id }])?.id).toBe(past.id);
      expect(mainGoal([{ ...past, passedDate: day }], [{ goalId: past.id }])).toBeUndefined();
    }, 60000);
  }

  it('is not asked during the recovery, before you answered how it went, nor without a goal ahead', async () => {
    await start('trek', { goalDate: day });
    const past = await main();
    const later = addDays(day, 60);
    expect((await offers(later, [closingAdviceId(past.id)])).some((a) => a.planUpdate === 'pastMain')).toBe(false);
    await change([trekOn(dayOf(36, 5))]);
    const end = addDays(day, (past.requirements.find((r) => r.kind === 'eventDays')?.target?.amount ?? 1) - 1);
    expect((await offers(end)).some((a) => a.planUpdate === 'pastMain')).toBe(false);
    expect((await offers(addDays(end, 1))).some((a) => a.planUpdate === 'pastMain')).toBe(false);
    expect((await offers(addDays(end, 1), [closingAdviceId(past.id)])).some((a) => a.planUpdate === 'pastMain')).toBe(true);
  }, 30000);
});

describe('going on past a main goal', () => {
  const day = dayOf(16, 5);
  const goOn = async (today: string) => {
    const f = await facts(today);
    const plan = await computeHorizonPlan({ ...planUpdateProposal('pastMain', f), trigger: 'availability_changed', ...planUpdateChange('pastMain', f) });
    await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    await open();
    return plan;
  };

  it('keeps the recovery after a trek, also with a race as next goal', async () => {
    await start('trek', { goalDate: day });
    const past = mainGoal(await TrainingGoalsRepo.getAll(), await GoalMilestonesRepo.getAll())!;
    await change([raceOn(dayOf(30, 5))]);
    const end = trekEnd({ ...past, targetDate: day });
    const today = addDays(end, 1);
    at(today);
    await open();
    await goOn(today);
    const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const recovery = await rows(today, addDays(end, trekRecoveryDays(past)));
    expect(recovery.length).toBeGreaterThan(0);
    for (const r of recovery) {
      const t = byId.get(r.tpl)!;
      expect(isHardRun(t), `${r.date} ${r.tpl}`).toBe(false);
      if (t.type === 'strength' && isLegHeavyTemplate(t)) expect(r.minutes).toBeLessThanOrEqual(t.durationVariants.short!);
    }
    await expectStill();
  }, 60000);

  it('says what is true when the plan keeps you fit after the main goal', async () => {
    await start('trek', { goalDate: day });
    await SettingsRepo.set({ afterMainGoal: 'maintain' });
    await change([trekOn(dayOf(36, 5))]);
    const past = mainGoal(await TrainingGoalsRepo.getAll(), await GoalMilestonesRepo.getAll())!;
    const today = addDays(day, 60);
    at(today);
    await open();
    expect((await rows(today, addDays(today, 60))).length).toBeGreaterThan(0);
    const [offer] = await offers(today, [closingAdviceId(past.id)]);
    expect(offer).toMatchObject({ planUpdate: 'pastMain', brief: goalsText.trek.offerPastKept.brief });
    const plan = await goOn(today);
    expect(plan.notes[0]).toContain('rekent niet meer met');
    await expectStill();
  }, 60000);
});

describe('what a goal leaves in the plan', () => {
  it('no hike on the day before a trek, and it comes back when the trek moves', async () => {
    await start('race', { race: '10k', goalDate: dayOf(14, 6) });
    const monday = dayOf(24, 0);
    await change([trekOn(monday)]);
    const eve = addDays(monday, -1);
    expect(short(await rows(eve, eve))).toEqual([`${eve} tpl_walk 20`]);
    await expectStill();
    await change([{ ...(await goalNow('trek')), targetDate: addDays(monday, 14) }]);
    expect((await rows(eve, eve)).map((r) => r.tpl)).toEqual(['tpl_mountain_hike']);
    await expectStill();
  }, 60000);

  it('a race gets the length of its new distance', async () => {
    const day = dayOf(14, 6);
    await start('race', { race: '10k', goalDate: day });
    const [goal] = await TrainingGoalsRepo.getAll();
    expect(short(await rows(day, day))).toEqual([`${day} tpl_race 60`]);
    await change([buildGoalDraft({ id: goal.id, now: `${TODAY}T08:00:00.000Z`, tile: 'run_race', details: { distanceKm: 21.1 }, date: day, name: '', priority: 'top', order: 1 })]);
    expect(short(await rows(day, day))).toEqual([`${day} tpl_race 127`]);
    await expectStill();
  }, 30000);

  it.each(WITH_AND_WITHOUT)('the short trainings after a trek get their own length back when it goes: %s', async (_name, calm) => {
    const day = dayOf(8, 2);
    await start('race', { race: '10k', goalDate: dayOf(30, 6) });
    const without = await rows(day, addDays(day, 40));
    await goalsIn([trekOn(day, 10)], calm);
    const cut = (await rows(addDays(day, 10), addDays(day, 40))).filter((r) => (calm ? r.row.raceEase : r.row.madeShort))
      .map((r) => ({ ...r, tpl: r.row.raceEase?.templateId ?? r.tpl }));
    expect(cut.map((r) => r.tpl)).toContain('tpl_long_run');
    await expectStill();
    await goalsIn([{ ...(await goalNow('trek')), status: 'archived' }], calm);
    const after = await rows(day, addDays(day, 40));
    expect(after.filter((r) => r.row.plannedMinutes !== undefined)).toEqual([]);
    expect(cut.some((r) => r.tpl === 'tpl_long_run' && without.some((w) => w.date === r.date && w.tpl === r.tpl))).toBe(true);
    for (const r of cut) {
      const was = without.find((w) => w.date === r.date && w.tpl === r.tpl)?.minutes;
      if (was !== undefined) expect(after.find((a) => a.date === r.date && a.tpl === r.tpl)?.minutes, `${r.date} ${r.tpl}`).toBe(was);
    }
    expect(after.filter((r) => r.row.raceEase || r.row.madeShort)).toEqual([]);
    await expectStill();
  }, 60000);

  it('the short trainings before a race get their own length back when it moves', async () => {
    const day = dayOf(14, 6);
    await start('race', { race: '10k', goalDate: day });
    const [goal] = await TrainingGoalsRepo.getAll();
    expect((await rows(addDays(day, -6), day)).filter((r) => r.row.madeShort).length).toBeGreaterThan(0);
    await expectStill();
    await change([{ ...goal, targetDate: addDays(day, 70) }]);
    expect((await rows(addDays(day, -14), addDays(day, 14))).filter((r) => r.row.plannedMinutes !== undefined)).toEqual([]);
    await expectStill();
  }, 30000);

  it.each(WITH_AND_WITHOUT)('the long training after a race stays light on race day and the day after: %s', async (_name, calm) => {
    const race = dayOf(12, 5);
    const sunday = addDays(race, 1);
    await start('race', { race: '10k', goalDate: dayOf(30, 6) });
    await goalsIn([raceOn(race)], calm);
    const long = async () => (await rows(sunday, sunday)).filter((r) => r.row.madeShort || r.row.raceEase).map((r) => `${r.tpl} ${r.minutes}`);
    const cut = await long();
    expect(cut).toEqual([calm ? 'tpl_walk 30' : expect.stringContaining('tpl_long_run')]);
    for (const today of [race, sunday]) {
      at(today);
      expect((await open(1))?.repairs?.lines ?? []).toEqual([]);
      expect(await long()).toEqual(cut);
    }
  }, 30000);

  it('a training that a race and a trek both touched is itself again without them', async () => {
    const race = dayOf(12, 5);
    const sunday = addDays(race, 1);
    await start('race', { race: '10k', goalDate: dayOf(30, 6) });
    const without = short(await rows(sunday, sunday));
    await change([raceOn(race)]);
    await change([trekOn(addDays(race, 2))]);
    expect(short(await rows(sunday, sunday))).toEqual([`${sunday} tpl_walk 20`]);
    await change([{ ...(await goalNow('trek')), status: 'archived' }]);
    await change([{ ...(await goalNow('race')), status: 'archived' }]);
    const after = await rows(sunday, sunday);
    expect(short(after)).toEqual(without);
    expect(after[0].row.plannedMinutes).toBeUndefined();
  }, 60000);

  // The app only offers Monday to Friday; with the weekend the week check moves a training that the race made short.
  for (const [weekday, restDay, km, week] of [[2, 3, 10, 8], [5, 4, 10, 8], [2, 6, 10, 8], [5, 7, 10, 8], [0, 2, 21.1, 10]] as const) {
    it(`another rest day (${restDay}) with ${km} km on day ${weekday}: with a race in the plan is the same at the next opening`, async () => {
      await start('race', { race: '10k', goalDate: dayOf(30, 6) });
      await change([raceOn(dayOf(week, weekday), km)]);
      const stored = await PlannedSessionsRepo.getAll();
      const settings = await SettingsRepo.get();
      const goals = await TrainingGoalsRepo.getAll();
      const milestones = await GoalMilestonesRepo.getAll();
      const templates = await SessionTemplatesRepo.getAll();
      const program = (await ProgramsRepo.getAll())[0];
      const config = await GoalEngineConfigRepo.get();
      const anchor = planEndDay(goals, milestones, TODAY, settings.afterMainGoal, settings);
      const main = mainGoal(goals, milestones)?.id;
      const plan = planRestDayChange({
        restDay, sessions: stored, logs: [], templates, today: TODAY, anchor,
        context: {
          today: TODAY, placeFrom: TODAY, logs: [], templates, program, restDay, goalDay: anchor, newId: () => 'new',
          blocks: raceBlocks(goals, main, anchor, TODAY, settings), afterGoals: afterGoalWindows(goals, main, anchor, TODAY, settings),
          dailyTimeBudget: effectiveTimeBudget(config.availability, settings.restDay), sameDayPairingPreference: config.strategy.sameDayPairingPreference,
          slotDays: patternDays(templates, settings, restDay), minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program),
          leaveAround: 'wide', fixedSports: null, kindAmounts: null,
        },
      });
      let n = 0;
      const { sessions } = applyPlanChangeItems(plan.proposal.changes, stored, () => `rest-${n++}`);
      const touched = new Map(sessions.map((s) => [s.id, s]));
      for (const s of sessions) if (s.madeShort) expect(s.plannedMinutes).toBe(s.madeShort.minutes);
      for (const s of sessions) await PlannedSessionsRepo.put(s);
      await SettingsRepo.set({ restDay: restDay as RestWeekday });
      await open(1);
      const now = await PlannedSessionsRepo.getAll();
      const seen = (s?: PlannedSession) => s && s.status !== 'skipped' && `${s.scheduledDate} ${s.templateId} ${s.plannedMinutes ?? ''}`;
      expect(now.filter((s) => (s.madeShort || touched.get(s.id)?.madeShort) && seen(s) !== seen(touched.get(s.id))).map(seen)).toEqual([]);
      await expectStill();
    }, 60000);
  }

  it('says in the notice what a new rule changes in a stored plan', async () => {
    await start('race', { race: '10k', goalDate: dayOf(14, 6) });
    const monday = dayOf(24, 0);
    await change([trekOn(monday)]);
    const [eve] = await rows(addDays(monday, -1), addDays(monday, -1));
    const [race] = await rows(dayOf(14, 6), dayOf(14, 6));
    const { raceEase, plannedMinutes: _minutes, ...plain } = eve.row;
    void _minutes;
    for (const s of [{ ...plain, templateId: raceEase!.templateId }, { ...race.row, plannedMinutes: 90 }]) await PlannedSessionsRepo.put(s);
    const repairs = (await open(1))!.repairs!;
    const { lines } = repairs;
    expect(lines).toHaveLength(2);
    expect(lines.join(' ')).toContain('wordt 20 minuten wandelen (dag voor je tocht)');
    expect(lines.join(' ')).toContain('duurt 60 minuten (past bij je doel)');
    await expectStill();
    // One tap back gives what stood there, and it stays.
    await undoPlanChangeNow({ id: 'check', trigger: 'plan_check', title: 'Planning bijgewerkt', lines, why: '', before: repairs.before, addedIds: [], createdAt: new Date().toISOString() });
    const back = async () => (await PlannedSessionsRepo.getAll()).filter((r) => [eve.row.id, race.row.id].includes(r.id)).map((r) => `${r.templateId} ${r.plannedMinutes ?? ''}`).sort();
    const stood = [`${raceEase!.templateId} `, 'tpl_race 90'].sort();
    expect(await back()).toEqual(stood);
    await open();
    expect(await back()).toEqual(stood);
  }, 60000);

  it('two races on one day give that day one length, whatever stood there', async () => {
    const day = dayOf(12, 5);
    await start('race', { race: '10k', goalDate: dayOf(30, 6) });
    await change([raceOn(day, 5, 'short'), raceOn(day, 21.1, 'long')]);
    const race = (await rows(day, day)).filter((r) => r.tpl === 'tpl_race');
    expect(race.map((r) => r.minutes)).toEqual([127]);
    await PlannedSessionsRepo.put({ ...race[0].row, plannedMinutes: 30 });
    expect((await open(1))?.repairs?.lines).toHaveLength(1);
    expect((await rows(day, day)).map((r) => r.minutes)).toEqual([127]);
    await expectStill();
  }, 60000);

  it.each(WITH_AND_WITHOUT)('between two races a training is light for the first, also when the second goes: %s', async (_name, calm) => {
    const first = dayOf(12, 5);
    const sunday = addDays(first, 1);
    await start('race', { race: '10k', goalDate: dayOf(30, 6) });
    await goalsIn([raceOn(first, 10, 'b'), { ...raceOn(addDays(first, 3), 21.1, 'a'), priority: 'top' }], calm);
    const long = async () => (await rows(sunday, sunday)).map((r) => `${r.tpl} ${r.minutes} ${r.row.madeShort?.for}`);
    const was = await long();
    expect(was).toEqual([calm ? 'tpl_walk 30 undefined' : expect.stringContaining(` ${first}`)]);
    at(sunday);
    await open();
    await goalsIn([{ ...(await goalNow('a')), status: 'archived' }], calm);
    expect(await long()).toEqual(was);
  }, 60000);

  it.each(WITH_AND_WITHOUT)('a leg day between two races close together keeps one length over the openings: %s', async (_name, calm) => {
    await start('race', { race: '10k', goalDate: dayOf(30, 6) });
    const monday = dayOf(7, 0);
    await goalsIn([raceOn(monday, 10, 'a'), raceOn(addDays(monday, 5), 10, 'b')].map((g) => ({ ...g, priority: 'verkenning' as const, priorityChosen: true })), calm);
    expect((await rows(addDays(monday, 1), addDays(monday, 4))).some((r) => (calm ? r.row.raceEase : r.row.madeShort))).toBe(true);
    await expectStill();
  }, 60000);
});
