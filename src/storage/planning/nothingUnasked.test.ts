import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flatWayOf } from '../../data/modalities';
import type { TrainingGoal } from '../../models/goals';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession } from '../../models/training';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { asksWavesAgain } from '../../engine/goals/noGoalWaves';
import { mainGoal } from '../../engine/goals/mainGoal';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { patternDays, planPass, type PlanPassContext } from '../../engine/planning/planPass';
import { planUpdateAdvice, planUpdateChange, planUpdateProposal } from '../../engine/planning/planUpdateOffer';
import { walkBeforeLines } from '../../engine/planning/walkBeforeMain';
import { planEndDay } from '../../engine/planning/programLayout';
import { previewProposal } from '../../engine/planning/proposalPreview';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { plannedMinutesOf, resolveVariantDuration } from '../../engine/planning/substitutions';
import { trekRecoveryDays } from '../../engine/planning/trekPhases';
import { isHike } from '../../engine/running/ladderHikes';
import { LADDER_SATURDAY } from '../../engine/today/calmStart';
import { afterGoalWindows } from '../../engine/running/afterGoalWindows';
import { raceBlocks } from '../../engine/running/raceBlock';
import { planLeaveChange } from '../../engine/week/leaveProposal';
import { allBut, planOtherDays } from '../../test/trainingDaysTestKit';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';
import type { StartGoalKind } from '../../engine/week/weekShape';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalEngineConfigRepo, GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { cleanPlanningSettings } from '../integrations/backupClean/cleanPlanningSettings';
import { clearTrainingPlace, resetTrainingPlaceCache, saveTrainingPlace } from '../route/trainingPlace';
import { writePlanChange } from '../week/planChangeWrite';
import { planWeekReplan } from '../week/weekReplan';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';
import type { HorizonPlan } from './horizonTypes';

// The plan never changes without a proposal, and a proposal says exactly what is stored. Made-up profiles.

const TODAY = '2026-12-22';
const NOW = `${TODAY}T08:00:00.000Z`;
const dayOf = (week: number, weekday: number) => addDays('2026-12-21', 7 * (week - 1) + weekday);
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open() {
  await primePlanningRegisters();
  const result = await syncProgramHorizon();
  await primePlanningRegisters();
  return result;
}

async function start(kind: StartGoalKind, answers: Partial<StartAnswers>): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers(kind), beginner: false, daysPerWeek: 5, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, NOW);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await computeHorizonPlan({
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  await open();
}

const trekOn = (date: string, days = 5, id = 'trek') =>
  buildGoalDraft({ id, now: NOW, tile: 'trek', details: { shelter: 'hut', days, distanceKm: 16 * days, gainM: 800 * days, lossM: 800 * days }, date, name: 'Tweede tocht', priority: 'top', order: 1 });
const raceOn = (date: string, distanceKm = 10, id = 'race') =>
  buildGoalDraft({ id, now: NOW, tile: 'run_race', details: { distanceKm }, date, name: 'Herfstloop', priority: 'voortop', order: 1 });

async function change(goals: TrainingGoal[], accept = true) {
  await primePlanningRegisters();
  const plan = await computeHorizonPlan({ title: 'Doel', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals });
  if (accept) {
    await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    await open();
  }
  return plan;
}

const main = async () => mainGoal(await TrainingGoalsRepo.getAll(), await GoalMilestonesRepo.getAll(), 'live')!;
const rows = async (from: string, until: string) => (await PlannedSessionsRepo.getAll())
  .filter((s) => s.status !== 'skipped' && s.scheduledDate >= from && s.scheduledDate <= until)
  .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.templateId.localeCompare(b.templateId));
// What you see of a row, so without its marks.
const seen = (all: readonly PlannedSession[]) => all.filter((s) => s.status !== 'skipped').map((s) => `${s.scheduledDate} ${s.templateId} ${s.plannedMinutes ?? ''}`).sort();
/** The same with the minutes that Week shows, by row. */
async function week(day: string): Promise<Map<string, string>> {
  await primePlanningRegisters();
  const [templates, [program]] = [new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t])), await ProgramsRepo.getAll()];
  return new Map((await rows(day, '2030-01-01')).map((s) => [s.id, `${seen([s])[0]} ${plannedMinutesOf(s, templates.get(s.templateId)!, program)} min`]));
}

/** The openings of the days after `from`: what stood ahead stays as it was. */
async function expectQuiet(from: string, days = 3): Promise<void> {
  for (let i = 0; i < days; i++) {
    const day = addDays(from, i);
    at(day);
    const was = await week(day);
    const result = await open();
    const now = await week(day);
    // Rows that were off the plan already may go for good.
    expect((result.repairs?.lines ?? []).filter((line) => !/vervangen training/.test(line))).toEqual([]);
    expect([...was.keys()].map((id) => now.get(id))).toEqual([...was.values()]);
  }
}

/** What the sheet told is what is stored: every row on the day, in the kind and the length the proposal gave it. */
async function expectTold(plan: HorizonPlan): Promise<void> {
  const before = await PlannedSessionsRepo.getAll();
  const told = new Map(applyPlanChangeItems(plan.proposal.changes, before, () => 'new', { by: 'proposal', at: 'then' }).sessions.map((r) => [r.id, r]));
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  const now = new Map((await PlannedSessionsRepo.getAll()).map((r) => [r.id, r]));
  const say = (r?: PlannedSession) => (!r || r.status === 'skipped' ? 'gone' : `${r.scheduledDate} ${r.templateId} ${r.plannedMinutes ?? ''}`);
  expect(before.map((r) => `${r.id} ${say(now.get(r.id))}`)).toEqual(before.map((r) => `${r.id} ${say(told.get(r.id))}`));
}

async function context(): Promise<{ stored: PlannedSession[]; periods: LeavePeriod[]; restDay: number; anchor?: string; base: (restDay: number, leave: LeavePeriod[]) => PlanPassContext }> {
  const today = new Date().toLocaleDateString('sv');
  const [stored, settings, goals, milestones, templates, programs, config] = await Promise.all([PlannedSessionsRepo.getAll(), SettingsRepo.get(), TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), GoalEngineConfigRepo.get()]);
  const anchor = planEndDay(goals, milestones, today, settings.afterMainGoal, settings);
  const id = mainGoal(goals, milestones)?.id;
  let n = 0;
  return {
    stored, periods: settings.leavePeriods ?? [], restDay: settings.restDay ?? 1, anchor,
    base: (restDay, leave) => ({
      today, placeFrom: today, logs: [], templates, program: programs[0], restDay, goalDay: anchor, leave, newId: () => `new-${n++}`,
      blocks: raceBlocks(goals, id, anchor, today, settings), afterGoals: afterGoalWindows(goals, id, anchor, today, settings),
      dailyTimeBudget: effectiveTimeBudget(config.availability, settings.restDay), sameDayPairingPreference: config.strategy.sameDayPairingPreference,
      slotDays: patternDays(templates, settings, restDay), minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, programs[0]),
      hikingEnabled: true, leaveAround: 'wide', fixedSports: null, kindAmounts: null,
    }),
  };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  resetTrainingPlaceCache();
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('the day after your last race', () => {
  it('no training becomes another one, also after an earlier goal went off the plan', async () => {
    await start('trek', { goalDate: dayOf(24, 5), daysPerWeek: 3 });
    at(dayOf(11, 0));
    await change([{ ...(await main()), status: 'archived' }]);
    expect((await SettingsRepo.get()).noGoalWaves).toBe('agreed');
    at(dayOf(16, 0));
    const race = dayOf(18, 4);
    await change([raceOn(race)]);
    // The Akkoord on waves was for the plan without a goal, and there is a goal again.
    expect((await SettingsRepo.get()).noGoalWaves).toBeUndefined();
    expect((await rows(race, addDays(race, 60))).some((s) => s.templateId === 'tpl_hills_descent')).toBe(true);
    await expectQuiet(race, 5);
  }, 60000);
});

describe('Akkoord on another week', () => {
  const goal = dayOf(30, 6);
  // A race on every weekday, because the rows around it are where the proposal lost what the race block had done.
  for (const [weekday, empty] of [[0, 2], [2, 2], [4, 2], [5, 2], [6, 2], [2, 4], [5, 4]] as const) {
    it(`no training on weekday ${empty} any more stays as agreed, with a race on day ${weekday}`, async () => {
      await start('race', { race: '10k', goalDate: goal });
      await change([raceOn(dayOf(7, weekday))]);
      const { plan } = await planOtherDays(allBut(empty), TODAY, 'race');
      await expectTold(plan);
      await expectQuiet(TODAY);
    }, 60000);
  }

  for (const kind of ['no_training', 'no_gym', 'free_days'] as const) {
    it(`${kind} in the weeks before a race stores the whole row`, async () => {
      await start('race', { race: '10k', goalDate: goal });
      await change([raceOn(dayOf(7, 5))]);
      const { stored, periods, restDay, base } = await context();
      const templates = await SessionTemplatesRepo.getAll();
      const period: LeavePeriod = { id: 'away', kind, startDate: dayOf(5, 1), endDate: dayOf(5, 4) };
      const { proposal } = planLeaveChange({ mode: 'add', period, existing: periods, sessions: stored, logs: [], templates, today: TODAY, context: (ps) => ({ ...base(restDay, ps), until: addDays(period.endDate, 21) }) });
      expect(await writePlanChange(proposal, { settings: { leavePeriods: [period] } })).not.toBe('stale');
      await expectQuiet(TODAY);
    }, 60000);
  }
});

// Flat weighs less for the legs: another proposal may follow, but what you agreed to stays.
describe('hill trainings on the flat in the weeks around a race', () => {
  const flat = async () => {
    const hills = (await rows(TODAY, dayOf(12, 0))).flatMap((s) => (flatWayOf(s.templateId) ? [{ id: s.id, date: s.scheduledDate, way: flatWayOf(s.templateId)! }] : []));
    expect(hills.length).toBeGreaterThan(3);
    for (const h of hills) await saveTrainingPlace(h.id, h.date, h.way);
  };

  it('planning a week again gives the same week', async () => {
    await start('race', { race: '10k', goalDate: '2027-03-14' });
    const monday = '2027-02-08';
    const inWeek = (all: readonly PlannedSession[]) => seen(all.filter((s) => s.weekStartDate === monday));
    const hills = await rows(TODAY, '2027-01-31');
    const test = (await rows(monday, addDays(monday, 6))).find((s) => s.templateId === 'tpl_test_run')!;
    for (let d = 0; d < 7; d++) {
      for (const h of hills) await clearTrainingPlace(h.id);
      await PlannedSessionsRepo.put({ ...test, scheduledDate: addDays(monday, d), lock: { by: 'user', at: NOW } });
      await primePlanningRegisters();
      const real = (await planWeekReplan(monday))!;
      for (const h of hills) if (flatWayOf(h.templateId)) await saveTrainingPlace(h.id, h.scheduledDate, flatWayOf(h.templateId)!);
      await primePlanningRegisters();
      const onFlat = (await planWeekReplan(monday))!;
      expect(inWeek(onFlat.after), `test on day ${d}`).toEqual(inWeek(real.after));
    }
  }, 60000);

  it('other training days stay as agreed', async () => {
    await start('race', { race: '10k', goalDate: dayOf(30, 6) });
    await change([raceOn(dayOf(7, 5))]);
    await flat();
    await expectQuiet(TODAY, 1);
    const { plan } = await planOtherDays(allBut(4), TODAY, 'race');
    expect(plan.proposal.changes.length).toBeGreaterThan(0);
    await expectTold(plan);
    await expectQuiet(TODAY);
  }, 60000);

  it('a holiday stays as agreed', async () => {
    await start('race', { race: '10k', goalDate: dayOf(30, 6) });
    await change([raceOn(dayOf(7, 5))]);
    await flat();
    await expectQuiet(TODAY, 1);
    const { stored, periods, restDay, base } = await context();
    const templates = await SessionTemplatesRepo.getAll();
    const period: LeavePeriod = { id: 'away', kind: 'no_training', startDate: dayOf(5, 1), endDate: dayOf(5, 4) };
    const { proposal } = planLeaveChange({ mode: 'add', period, existing: periods, sessions: stored, logs: [], templates, today: TODAY, context: (ps) => ({ ...base(restDay, ps), until: addDays(period.endDate, 21) }) });
    expect(proposal.changes.length).toBeGreaterThan(0);
    expect(await writePlanChange(proposal, { settings: { leavePeriods: [period] } })).not.toBe('stale');
    await expectQuiet(TODAY);
  }, 60000);
});

// Akkoord fixes a row on its new day, so an easy run that became hard there would stay so, close to the legs.
describe('a period in the weeks around a race', () => {
  /** Akkoord on a period, for a new one or in place of `replaces`. */
  const away = async (today: string, id: string, kind: LeavePeriod['kind'], startDate: string, endDate: string, replaces?: LeavePeriod) => {
    const templates = await SessionTemplatesRepo.getAll();
    const period: LeavePeriod = { id, kind, startDate, endDate };
    const { stored, periods, restDay, base } = await context();
    const plan = planLeaveChange({ mode: 'add', period, existing: periods, replaces, sessions: stored, logs: [], templates, today, context: (ps) => ({ ...base(restDay, ps), until: addDays(endDate, 21) }) });
    expect(await writePlanChange(plan.proposal, { settings: { leavePeriods: plan.periodsAfter } })).not.toBe('stale');
    return { period, plan };
  };

  it('stays as agreed when a period takes the place of another one, or lies over it', async () => {
    const cases = [
      { kind: 'trek', daysPerWeek: 4, race: ['2027-03-06', 5], today: '2027-01-10', first: ['no_gym', '2027-01-20', '2027-01-29'], next: ['2027-01-20', '2027-02-02'], replace: true },
      { kind: 'race', daysPerWeek: 3, race: ['2027-02-24', 21.1], today: '2027-01-02', first: ['no_gym', '2027-02-11', '2027-02-17'], next: ['2027-02-11', '2027-02-19'], replace: true },
      { kind: 'trek', daysPerWeek: 4, race: ['2027-03-03', 5], today: '2027-01-12', first: ['no_gym', '2027-01-29', '2027-02-01'], next: ['2027-01-30', '2027-02-08'], replace: false },
    ] as const;
    for (const c of cases) {
      await wipeAllData();
      await runBootMigrations({ build: 'test' });
      at(TODAY);
      await start(c.kind, { goalDate: dayOf(24, 6), daysPerWeek: c.daysPerWeek, ...(c.kind === 'race' ? { race: '10k' as const } : {}) });
      await change([raceOn(c.race[0], c.race[1])]);
      at(c.today);
      await open();
      const { period } = await away(c.today, 'away', c.first[0], c.first[1], c.first[2]);
      await open();
      await away(c.today, c.replace ? 'away' : 'second', 'no_training', c.next[0], c.next[1], c.replace ? period : undefined);
      await expectQuiet(c.today);
    }
  }, 60000);

  /** What the app does when a period goes: Akkoord on what changes, or only the period when nothing does. */
  const back = async (today: string, period: LeavePeriod) => {
    const templates = await SessionTemplatesRepo.getAll();
    const { stored, periods, restDay, base } = await context();
    const plan = planLeaveChange({ mode: 'remove', period, existing: periods, sessions: stored, logs: [], templates, today, context: (ps) => ({ ...base(restDay, ps), until: addDays(period.endDate, 21) }) });
    if (plan.proposal.changes.length === 0) await SettingsRepo.set({ leavePeriods: plan.periodsAfter });
    else expect(await writePlanChange(plan.proposal, { settings: { leavePeriods: plan.periodsAfter } })).not.toBe('stale');
    await open();
  };

  it('loses no training when two periods that overlap go, the last one first', async () => {
    const cases = [
      { kind: 'trek', race: ['2027-03-03', 5], today: '2027-01-12', first: ['2027-01-29', '2027-02-01'], second: ['2027-01-30', '2027-02-08'] },
      { kind: 'race', race: ['2027-03-02', 5], today: '2027-01-13', first: ['2027-01-18', '2027-01-24'], second: ['2027-01-18', '2027-01-27'] },
    ] as const;
    for (const c of cases) {
      await wipeAllData();
      await runBootMigrations({ build: 'test' });
      at(TODAY);
      await start(c.kind, { goalDate: dayOf(24, 6), daysPerWeek: 4, ...(c.kind === 'race' ? { race: '10k' as const } : {}) });
      await change([raceOn(c.race[0], c.race[1])]);
      at(c.today);
      await open();
      const ids = async () => (await rows(c.today, addDays(c.second[1], 14))).map((s) => s.id).sort();
      const all = await ids();
      const first = await away(c.today, 'first', 'no_gym', c.first[0], c.first[1]);
      const second = await away(c.today, 'second', 'no_training', c.second[0], c.second[1]);
      await back(c.today, second.period);
      await back(c.today, first.period);
      expect(await ids()).toEqual(expect.arrayContaining(all));
    }
  }, 60000);

  it('gives a long run its length back when the holiday goes first and the time without a gym after it', async () => {
    await start('race', { race: '10k', goalDate: dayOf(24, 6), daysPerWeek: 4 });
    await change([raceOn('2027-02-28')]);
    const today = '2027-01-08';
    at(today);
    await open();
    const was = [...(await week('2027-02-08')).values()].filter((row) => row < '2027-02-22');
    const holiday = await away(today, 'holiday', 'no_training', '2027-02-12', '2027-02-21');
    const noGym = await away(today, 'no-gym', 'no_gym', '2027-02-13', '2027-02-15');
    await back(today, holiday.period);
    await back(today, noGym.period);
    expect([...(await week('2027-02-08')).values()].filter((row) => row < '2027-02-22')).toEqual(was);
  }, 60000);

  it('puts a training back on its day when a period that grew goes', async () => {
    await start('race', { race: '10k', goalDate: dayOf(24, 6), daysPerWeek: 6 });
    await change([raceOn('2027-03-07', 21.1)]);
    at('2027-01-17');
    await open();
    const days = async () => (await rows('2027-02-22', '2027-02-28')).map((s) => `${s.scheduledDate} ${s.templateId}`);
    const was = await days();
    const { period } = await away('2027-01-17', 'away', 'no_training', '2027-02-25', '2027-02-28');
    const longer = await away('2027-01-17', 'away', 'no_training', '2027-02-25', '2027-03-04', period);
    await back('2027-01-17', longer.period);
    expect(await days()).toEqual(was);
  }, 60000);

  it('gives a run its own length back when the period that put it close to a race goes', async () => {
    await start('race', { race: '10k', goalDate: dayOf(24, 6), daysPerWeek: 6 });
    await change([raceOn('2027-03-07', 21.1)]);
    at('2027-01-17');
    await open();
    const was = [...(await week('2027-02-22')).values()];
    const { period } = await away('2027-01-17', 'away', 'no_training', '2027-02-25', '2027-02-28');
    await back('2027-01-17', period);
    expect([...(await week('2027-02-22')).values()]).toEqual(was);
  }, 60000);

  it('names a long run that stays as short, but now for want of a gym', async () => {
    await start('race', { race: '10k', goalDate: dayOf(24, 6), daysPerWeek: 6 });
    await change([raceOn('2027-02-08', 21.1)]);
    at('2027-01-08');
    await open();
    await away('2027-01-08', 'away', 'no_gym', '2027-02-07', '2027-02-16');
    await expectQuiet('2027-01-08');
  }, 60000);

  it('makes an easy run on a weekday no harder because of a run it brings', async () => {
    await start('trek', { goalDate: dayOf(24, 6), daysPerWeek: 6 });
    await change([raceOn('2027-03-06', 5)]);
    at('2027-01-16');
    await open();
    const easy = (await rows('2027-02-11', '2027-02-11')).filter((s) => s.templateId === 'tpl_easy_run').map((s) => s.id);
    expect(easy).toHaveLength(1);
    await away('2027-01-16', 'away', 'no_training', '2027-02-03', '2027-02-09');
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === easy[0])?.templateId).toBe('tpl_easy_run');
    await expectQuiet('2027-01-16');
  }, 60000);

  it('calls nothing yours that a period moved', async () => {
    await start('race', { race: '10k', goalDate: dayOf(24, 6), daysPerWeek: 6 });
    await change([raceOn('2027-03-07', 21.1)]);
    at('2027-01-17');
    await open();
    const { period } = await away('2027-01-17', 'away', 'no_training', '2027-02-14', '2027-02-17');
    await open();
    const { plan } = await away('2027-01-17', 'away', 'no_training', '2027-02-14', '2027-02-21', period);
    expect(plan.notes.join(' ')).not.toContain('zelf vastgezet');
  }, 60000);

  it('puts no hard run beside heavy legs, also not one that stays on its day', async () => {
    for (const [daysPerWeek, race] of [[4, '2027-01-24'], [5, '2027-01-30']] as const) {
      await wipeAllData();
      await runBootMigrations({ build: 'test' });
      at(TODAY);
      await start('trek', { goalDate: dayOf(24, 6), daysPerWeek });
      await change([raceOn(race, 5)]);
      at('2027-01-08');
      await open();
      const templates = await SessionTemplatesRepo.getAll();
      const period: LeavePeriod = { id: 'away', kind: 'no_training', startDate: addDays(race, 1), endDate: addDays(race, 7) };
      const { stored, periods, restDay, base } = await context();
      const tooClose = async (leave: LeavePeriod[]) => {
        const now = await context();
        return planPass(now.stored, { ...now.base(restDay, leave), until: addDays(period.endDate, 21) }).remaining.filter((f) => f.rule === 'LEG-SPACING').map((f) => f.message);
      };
      expect(await tooClose([])).toEqual([]);
      const { proposal } = planLeaveChange({ mode: 'add', period, existing: periods, sessions: stored, logs: [], templates, today: '2027-01-08', context: (ps) => ({ ...base(restDay, ps), until: addDays(period.endDate, 21) }) });
      expect(await writePlanChange(proposal, { settings: { leavePeriods: [period] } })).not.toBe('stale');
      expect(await tooClose([period])).toEqual([]);
      await expectQuiet('2027-01-08');
    }
  }, 60000);

  for (const kind of ['no_training', 'no_gym', 'free_days'] as const) {
    for (const [from, days] of [['2027-01-25', 6], ['2027-01-26', 9], ['2027-01-11', 6]] as const) {
      it(`${kind} from ${from}, ${days} days: what it moves keeps its kind`, async () => {
        await start('trek', { goalDate: dayOf(24, 6), daysPerWeek: 4 });
        await change([raceOn('2027-01-24', 5)]);
        at('2027-01-10');
        await open();
        const { stored, periods, restDay, base } = await context();
        const templates = await SessionTemplatesRepo.getAll();
        const period: LeavePeriod = { id: 'away', kind, startDate: from, endDate: addDays(from, days) };
        const { proposal } = planLeaveChange({ mode: 'add', period, existing: periods, sessions: stored, logs: [], templates, today: '2027-01-10', context: (ps) => ({ ...base(restDay, ps), until: addDays(period.endDate, 21) }) });
        const kinds = new Map(stored.map((s) => [s.id, s.templateId]));
        const HARD = ['tpl_tempo_run', 'tpl_test_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent'];
        expect(await writePlanChange(proposal, { settings: { leavePeriods: [period] } })).not.toBe('stale');
        const moved = new Set(proposal.changes.filter((c) => c.action === 'move' && c.fromDate !== c.toDate).map((c) => c.plannedSessionId));
        const now = (await PlannedSessionsRepo.getAll()).filter((s) => moved.has(s.id) && HARD.includes(s.templateId) && !HARD.includes(kinds.get(s.id)!));
        expect(seen(now)).toEqual([]);
        await expectQuiet('2027-01-10');
      }, 60000);
    }
  }
});

describe('a race that moves', () => {
  it('stands in the proposal with the minutes that Akkoord stores', async () => {
    await start('race', { race: '10k', goalDate: dayOf(30, 6) });
    await change([raceOn(dayOf(2, 5), 21.1)]);
    const to = dayOf(2, 6);
    const plan = await change([raceOn(to, 21.1)], false);
    const [stored, templates, programs] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll()]);
    const line = previewProposal(plan.proposal.changes, stored, templates, undefined, undefined, programs[0]).moves.find((m) => m.action === 'add' && m.to === to);
    await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    const race = (await rows(to, to)).find((s) => s.templateId === 'tpl_race')!;
    expect(plannedMinutesOf(race, templates.find((t) => t.id === race.templateId)!, programs[0])).toBeGreaterThan(100);
    expect(line?.minutes).toBe(race.plannedMinutes);
  }, 60000);
});

describe('going on past a long main trek', () => {
  for (const days of [3, 12]) {
    it(`no test run in the recovery after ${days} days`, async () => {
      const day = dayOf(12, 5);
      await start('trek', { goalDate: day });
      const trek = await main();
      await change([{ ...trekOn(day, days, trek.id), order: trek.order }]);
      const end = addDays(day, days - 1);
      // Nine weeks before a race its week has a test run.
      await change([raceOn(dayOf(days === 3 ? 21 : 23, 5))]);
      at(addDays(end, 1));
      await open();
      const today = addDays(end, 1);
      const facts = { settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), milestones: await GoalMilestonesRepo.getAll(), logs: [], templates: await SessionTemplatesRepo.getAll(), program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), today };
      const plan = await computeHorizonPlan({ ...planUpdateProposal('pastMain', facts), trigger: 'availability_changed', ...planUpdateChange('pastMain', facts) });
      expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
      const recovery = await rows(today, addDays(end, trekRecoveryDays(await main())));
      expect(recovery.length).toBeGreaterThan(0);
      expect(recovery.filter((s) => ['tpl_test_run', 'tpl_tempo_run', 'tpl_run_intervals', 'tpl_run_hills'].includes(s.templateId))).toEqual([]);
      expect(recovery.filter((s) => s.scheduledDate === today && (isHike(s.templateId) || s.templateId === 'tpl_long_run'))).toEqual([]);
      await expectQuiet(today);
    }, 60000);
  }
});

describe('the day before the main trek', () => {
  const facts = async (today: string) => ({ settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), milestones: await GoalMilestonesRepo.getAll(), logs: [], templates: await SessionTemplatesRepo.getAll(), program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), today });
  const offers = async (today: string, no: string[] = []) => planUpdateAdvice({ ...(await facts(today)), responded: (id) => no.includes(id) }).map((a) => a.planUpdate);
  const longOn = async (day: string) => (await rows(day, day)).filter((s) => isHike(s.templateId) || s.templateId === 'tpl_long_run').map((s) => s.templateId);
  // The day after the hiking day and after the long run.
  const DAYS = [6, 7];
  // A plan from before the walk and the calm days: neither consent is there, so the training of that day stands.
  const asBefore = async () => { await SettingsRepo.set({ walkBeforeMain: undefined, calmGoalDays: undefined }); await open(); };

  it('has a walk in a new plan, whatever day you leave', async () => {
    for (const weekday of [0, 1, 2, 3, 4, 5, 6]) {
      await wipeAllData(); await runBootMigrations();
      const day = dayOf(12, weekday);
      await start('trek', { goalDate: day });
      expect(await longOn(addDays(day, -1)), day).toEqual([]);
    }
  }, 120000);

  it('stays as it is in an older plan until your Akkoord', async () => {
    let found = 0;
    for (const weekday of DAYS) {
      await wipeAllData(); await runBootMigrations();
      const day = dayOf(12, weekday);
      const eve = addDays(day, -1);
      await start('trek', { goalDate: day });
      await asBefore();
      if ((await longOn(eve)).length === 0) continue;
      found += 1;
      await expectQuiet(TODAY);
      expect(await offers(TODAY)).toEqual(['goalDays']);
      expect(await offers(TODAY, ['goal-days'])).toEqual([]);
      at(TODAY);
      const before = seen(await rows(TODAY, addDays(day, -8)));
      const now = await facts(TODAY);
      const plan = await computeHorizonPlan({ ...planUpdateProposal('goalDays', now), trigger: 'availability_changed', ...planUpdateChange('goalDays', now) });
      expect(plan.notes.join(' ')).toContain('In de week voor je wedstrijd of tocht train je korter en lichter, en de dag ervoor hooguit een half uur.');
      expect(plan.proposal.changes.length).toBeGreaterThan(0);
      // The card already shows which training goes, how long it was and what comes in its place.
      const moves = planUpdateAdvice({ ...now, responded: () => false })[0].moves ?? [];
      const shown = moves.find((m) => m.to === eve)!;
      const [was] = now.planned.filter((s) => s.id === shown.sessionId);
      const templateOf = (id: string) => now.templates.find((t) => t.id === id);
      expect(moves.filter((m) => !m.to || m.to < addDays(day, -7))).toEqual([]);
      expect(shown).toMatchObject({ action: 'change', to: eve, name: templateOf(was.templateId)?.name, newName: 'Wandeling', minutes: 30 });
      expect(shown.wasMinutes).toBeGreaterThan(30);
      expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
      expect(await rows(eve, eve)).toContainEqual(expect.objectContaining({ id: shown.sessionId, templateId: LADDER_SATURDAY, plannedMinutes: shown.minutes }));
      expect(await longOn(eve)).toEqual([]);
      expect(seen(await rows(TODAY, addDays(day, -8)))).toEqual(before);
      expect(await offers(TODAY)).toEqual([]);
      await expectQuiet(TODAY);
    }
    expect(found).toBeGreaterThan(0);
  }, 120000);

  it('gives the training back when the trek moves, and says so', async () => {
    const day = dayOf(12, 7);
    await start('trek', { goalDate: day });
    await asBefore();
    const kept = await longOn(addDays(day, -1));
    expect(kept.length).toBeGreaterThan(0);
    const trek = await main();
    const later = await change([{ ...trek, targetDate: addDays(day, 7) }]);
    expect(later.input.settings?.walkBeforeMain).toBe('agreed');
    expect(later.notes.join(' ')).toContain('wandel je kort');
    expect(await longOn(addDays(day, 6))).toEqual([]);
    expect(await longOn(addDays(day, -1))).not.toEqual([]);
    await expectQuiet(TODAY);
  }, 60000);

  it('is named each time a long training becomes the walk, and only then', async () => {
    const thursday = dayOf(12, 3);
    await start('trek', { goalDate: thursday });
    await asBefore();
    const trek = await main();
    // The day before holds no long training, so there is nothing to say yet.
    const later = await change([{ ...trek, targetDate: addDays(thursday, 7) }]);
    expect(later.notes.join(' ')).not.toContain('wandel je kort');
    const monday = await change([{ ...trek, targetDate: addDays(thursday, 11) }]);
    expect(monday.notes.join(' ')).toContain('wandel je kort');
  }, 60000);

  it('is a line only for a hike or a long run', async () => {
    const templates = await SessionTemplatesRepo.getAll();
    const trek = trekOn('2027-06-12') as Parameters<typeof walkBeforeLines>[0];
    const row = (templateId: string, before?: string): PlannedSession => ({ id: 'eve', templateId, scheduledDate: '2027-06-11', weekStartDate: '2027-06-07', status: 'planned', order: 0, ...(before ? { raceEase: { templateId: before } } : {}) });
    const lines = (was: PlannedSession, now: PlannedSession) => walkBeforeLines(trek, [was], [now], templates).length;
    expect(lines(row('tpl_long_run'), row('tpl_walk', 'tpl_long_run'))).toBe(1);
    expect(lines(row('tpl_easy_run'), row('tpl_walk', 'tpl_easy_run'))).toBe(0);
    expect(lines(row('tpl_walk', 'tpl_long_run'), row('tpl_walk', 'tpl_long_run'))).toBe(0);
  });

  it('says nothing about a day of a beginner that was light already', async () => {
    await start('trek', { goalDate: dayOf(20, 6), beginner: true, daysPerWeek: 4 });
    const trek = await main();
    const later = await change([{ ...trek, targetDate: addDays(trek.targetDate!, 7) }]);
    const eve = await rows(dayOf(21, 5), dayOf(21, 5));
    expect(eve.map((s) => s.templateId)).not.toContain('tpl_walk');
    expect(later.notes.join(' ')).not.toContain('wandel je kort');
  }, 60000);

  it('comes with a goal proposal only when the main trek is new or moves', async () => {
    const day = dayOf(12, 7);
    await start('trek', { goalDate: day });
    await asBefore();
    const trek = await main();
    const [kept] = (await rows(addDays(day, -1), addDays(day, -1))).filter((s) => isHike(s.templateId) || s.templateId === 'tpl_long_run');
    const renamed = await change([{ ...trek, name: 'Andere naam' }], false);
    expect(renamed.input.settings?.walkBeforeMain).toBeUndefined();
    const race = await change([raceOn(dayOf(6, 6))]);
    expect(race.input.settings?.walkBeforeMain).toBeUndefined();
    // A new race brings the calm days around every goal, so the proposal names the training of that day.
    expect(race.input.settings?.calmGoalDays).toBe('agreed');
    expect(race.proposal.changes.map((c) => c.plannedSessionId)).toContain(kept.id);
  }, 60000);
});

it('keeps only a whole consent from a back-up', () => {
  const [bad, good]: Record<string, unknown>[] = [{ walkBeforeMain: 'yes' }, { walkBeforeMain: 'agreed' }];
  const skipped = { n: 0 };
  cleanPlanningSettings(bad, skipped);
  cleanPlanningSettings(good, skipped);
  expect([bad, good, skipped.n]).toEqual([{}, { walkBeforeMain: 'agreed' }, 1]);
});

it('asks about waves again once the Akkoord is spent, and never after a no', () => {
  expect([undefined, { response: 'accepted' }, { response: 'declined' }].map(asksWavesAgain)).toEqual([true, true, false]);
});

describe('a beginner without a goal', () => {
  it('keeps the recovery runs as they are when a race of the past goes off the plan', async () => {
    await start('easy', { beginner: true, daysPerWeek: 5, strength: true });
    at('2027-01-10');
    await change([raceOn('2027-01-29')]);
    expect([...(await week('2027-01-30')).values()].filter((row) => row.includes('tpl_recovery_run')).length).toBeGreaterThan(3);
    await expectQuiet('2027-01-29', 5);
  }, 60000);
});

// Made-up people who change goals along the way: an opening says whatever it changes in the day, kind or
// stored length of a training that stood there.
describe('a replay of made-up plans', () => {
  for (let seed = 0; seed < 9; seed++) {
    it(`plan ${seed}`, async () => {
      let x = seed * 7919 + 13;
      const rnd = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
      const one = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)];
      const kind = one(['race', 'race', 'trek', 'fit', 'easy'] as const);
      const weeks = one([10, 14, 20]);
      await start(kind, { beginner: rnd() < 0.5, daysPerWeek: one([3, 4, 5]), ...(kind === 'race' ? { race: one(['5k', '10k', 'half'] as const) } : {}), ...(kind === 'race' || kind === 'trek' ? { goalDate: dayOf(weeks, one([0, 3, 6])) } : {}) });
      const changes = new Map([3, 6].map((w) => [addDays(TODAY, 7 * w + Math.floor(rnd() * 7)), one(['race', 'trek', 'move'] as const)]));
      const silent: string[] = [];
      for (let day = TODAY; day <= dayOf(weeks + 3, 0); day = addDays(day, 1)) {
        const what = changes.get(day);
        if (!what && Math.round((Date.parse(day) - Date.parse(TODAY)) / 864e5) % 5 !== 0) continue;
        at(day);
        if (what) {
          const ahead = (await TrainingGoalsRepo.getAll()).filter((g) => g.status === 'active' && !!g.targetDate && g.targetDate > addDays(day, 10));
          if (what === 'move' && ahead.length > 0) await change([{ ...ahead[0], targetDate: addDays(ahead[0].targetDate!, 7) }]);
          else await change([what === 'trek' ? trekOn(addDays(day, one([25, 47])), 4, `trek-${day}`) : raceOn(addDays(day, one([20, 39])), one([5, 10, 21.1]), `race-${day}`)]);
        }
        const stored = async () => new Map((await rows(day, '2030-01-01')).map((s) => [s.id, seen([s])[0]]));
        const was = await stored();
        const result = await open();
        const now = await stored();
        const told = new Set([...(result.repairs?.before ?? []).map((s) => s.id), ...(result.repairs?.addedIds ?? [])]);
        for (const [id, row] of was) if (now.get(id) !== row && !told.has(id)) silent.push(`${day}: ${row} > ${now.get(id)}`);
      }
      expect(silent).toEqual([]);
    }, 60000);
  }
});
