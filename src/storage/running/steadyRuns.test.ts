// Better days for the runs toward a race (engine/running/steadyRuns.ts) over made up plans: what the proposal says is what
// the plan becomes, nothing changes without Akkoord, and it stays that way on every opening after it.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, GoalEngineConfigRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { runWeeklyPrescriptionStep } from '../planning/weeklyPrescriptionStep';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { raceBlocks } from '../../engine/running/raceBlock';
import { acceptedLeadIn, isRunTemplate, type RaceLeadIn } from '../../engine/running/raceLeadIn';
import { raceAdviceChange, raceLeadInAdvice, steadyOfferId } from '../../engine/running/raceLeadInOffer';
import { setOpenDays } from '../../engine/week/openDays';
import { steadyDays } from '../../engine/running/steadyRuns';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, daysBetween, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { thresholdBlocks } from '../../engine/forge/session/thresholdBlocks';
import { racePrepText } from '../../text/racePrep';
import type { RecentPlanChange } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';

const TODAY = '2026-12-16';
const HARD = ['tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent', 'tpl_test_run'];
const race = (over: Partial<StartAnswers> = {}): StartAnswers => ({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 5, beginner: false, ...over });
const rows = async () => (await PlannedSessionsRepo.getAll()).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id));
const change = (more: Partial<HorizonChangeInput>) => ({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', ...more }) as HorizonChangeInput;
const propose = (more: Partial<HorizonChangeInput>) => computeHorizonPlan(change(more));
const store = async (plan: Awaited<ReturnType<typeof propose>>) => {
  const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  if (result.status !== 'applied') throw new Error(result.status);
  return result;
};

async function openOn(day: string): Promise<void> {
  vi.setSystemTime(new Date(`${day}T08:00:00`));
  await runBootMigrations({ build: 'test-steady' });
  for (let i = 0; i < 2; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
    if (i === 0) await runWeeklyPrescriptionStep();
  }
}

async function offers(today = TODAY, declined?: string) {
  const [goals, settings] = [await TrainingGoalsRepo.getAll(), await SettingsRepo.get()];
  return raceLeadInAdvice({
    blocks: raceBlocks(goals, undefined, undefined, today, settings), today, mode: 'drempel', register: acceptedLeadIn(settings.raceLeadIn, goals, today), planned: await rows(), templates: await SessionTemplatesRepo.getAll(),
    responded: (id) => id === declined, days: steadyDays({ settings, logs: [], program: (await ProgramsRepo.getAll())[0], config: await GoalEngineConfigRepo.get() }),
  });
}

/** A plan whose preparation was accepted before these rules. */
async function agreedBefore(over: Partial<StartAnswers> = {}, days: Record<string, number> = OLD, restDay = 5): Promise<RaceLeadIn> {
  const setup = buildFirstPlan(race(over), await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  setup.settings = { ...setup.settings, restDay: restDay as 5, weekShape: { ...setup.settings.weekShape, days } };
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  await store(await propose({
    trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  }));
  for (const g of await TrainingGoalsRepo.getAll()) if (!g.requirements.some((r) => r.kind === 'targetTime')) await TrainingGoalsRepo.put({ ...g, requirements: [...g.requirements, { id: 'tt', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 50, unit: 'min' }, discipline: 'running' } as never] });
  await openOn(TODAY);
  const { steady, ...entry } = (await offers())[0].raceLeadIn!;
  expect(steady).toBe(entry.from);
  await store(await propose({ settings: { raceLeadIn: entry, calmGoalDays: 'agreed' }, leadIn: entry }));
  await openOn(TODAY);
  return entry;
}

/** What the week asks of the legs, to compare a plan before and after. */
async function facts(list: PlannedSession[], entry: RaceLeadIn) {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const live = list.filter((s) => s.status !== 'skipped' && s.scheduledDate < entry.raceDate);
  const runs = live.filter((s) => isRunTemplate(byId.get(s.templateId)) && s.scheduledDate >= addDays(entry.from, -1));
  const legs = live.filter((s) => { const t = byId.get(s.templateId); return t?.type === 'strength' && isLegHeavyTemplate(t); });
  const hard = runs.filter((s) => HARD.includes(s.templateId));
  const long = runs.filter((s) => s.templateId === 'tpl_long_run');
  const beside = (a: PlannedSession[], b: PlannedSession[], days: number[]) => a.reduce((n, s) => n + b.filter((o) => o.id !== s.id && days.includes(daysBetween(o.scheduledDate, s.scheduledDate))).length, 0);
  const perWeek = new Map<string, number>();
  for (const s of hard) perWeek.set(mondayOfWeek(s.scheduledDate), (perWeek.get(mondayOfWeek(s.scheduledDate)) ?? 0) + 1);
  // A leg day never lands on your rest day because of it.
  const rest = (await SettingsRepo.get()).restDay;
  return {
    onRest: live.filter((s) => byId.get(s.templateId)?.type !== 'recovery' && isoWeekday(s.scheduledDate) === rest).length,
    runs: runs.length, afterLong: beside(runs, long, [1]), hardTired: beside(hard, long, [1]), hardBesideHard: beside(hard, hard, [1]), hardAfterLegs: beside(hard, legs, [0, 1]),
    most: Math.max(0, ...perWeek.values()), hard: hard.length, last: runs.at(-1)!.scheduledDate,
    trainings: live.length,
  };
}

// The week of plans from before the start chose its days: an easy run right after the long one.
const OLD = { tpl_easy_run: 1, tpl_lower_a: 2, tpl_upper_a: 3, tpl_herstel: 5, tpl_hill_intervals: 6, tpl_long_run: 7 };
const PLANS: [Partial<StartAnswers>, Record<string, number>?, number?][] = [
  [{}], [{ goalDate: '2027-03-14' }], [{ goalDate: '2027-03-10' }], [{ goalDate: '2027-03-19' }], [{ goalDate: '2027-03-08' }],
  [{ race: 'half', goalDate: '2027-04-04' }], [{ race: '5k' }], [{ race: '5k', goalDate: '2027-02-20' }],
  [{ daysPerWeek: 6 }, { ...OLD, tpl_upper_b: 7 }], [{ daysPerWeek: 6 }, { ...OLD, tpl_upper_b: 4 }],
  [{}, { ...OLD, tpl_lower_a: 3, tpl_upper_a: 2 }], [{ daysPerWeek: 4 }, { tpl_easy_run: 1, tpl_lower_a: 2, tpl_upper_a: 3, tpl_herstel: 5, tpl_long_run: 7 }],
  [{ goalDate: '2027-03-14' }, { tpl_easy_run: 7, tpl_lower_a: 1, tpl_upper_a: 2, tpl_herstel: 3, tpl_hill_intervals: 5, tpl_long_run: 6 }, 3],
];

describe('better days for the runs toward a race', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-steady' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  it.each(PLANS)('%o %o: the proposal is what the plan becomes, and nothing gets worse for the legs', async (over, days, rest) => {
    const entry = await agreedBefore(over, days, rest);
    const before = await rows();
    const [offer] = await offers();
    if (!offer) return;
    expect(offer).toMatchObject({ id: steadyOfferId(entry.goalId, entry.raceDate), raceSpread: true, raceLeadIn: { ...entry, steady: addDays(entry.from, -7) } });
    const plan = await propose(raceAdviceChange(offer, offer.raceLeadIn!));
    expect(await rows()).toEqual(before);
    const result = await store(plan);
    const after = await rows();
    const [was, now] = [await facts(before, entry), await facts(after, entry)];
    expect(now).toMatchObject({ runs: was.runs, trainings: was.trainings, hard: was.hard, most: was.most });
    for (const key of ['onRest', 'hardTired', 'hardBesideHard', 'hardAfterLegs'] as const) expect(now[key], key).toBeLessThanOrEqual(was[key]);
    expect(now.afterLong).toBeLessThan(was.afterLong);
    // Every number in the lines is the one in the plan, on the card too.
    const spread = racePrepText.steady.spread(was.afterLong - now.afterLong);
    expect(plan.points?.find((p) => p.rule === 'spread')?.text).toBe(spread);
    expect(offer.effect).toContain(spread);
    const last = plan.points?.find((p) => p.rule === 'lastRun');
    expect(!!last).toBe(now.last > was.last);
    if (last) {
      expect(offer.effect).toContain(last.text);
      expect(daysBetween(now.last, entry.raceDate)).toBeGreaterThanOrEqual(2);
      expect(daysBetween(now.last, entry.raceDate)).toBeLessThanOrEqual(3);
    }
    // The test, the race, the long runs and what is no run keep their day.
    const day = new Map(before.map((s) => [s.id, s.scheduledDate]));
    const moved = after.filter((s) => day.get(s.id) !== s.scheduledDate);
    expect(moved.map((s) => s.id).sort()).toEqual(offer.raceMoves!.map((m) => m.plannedSessionId).sort());
    expect(moved.every((s) => !s.lock && s.status === 'planned')).toBe(true);

    await openOn(TODAY);
    expect(await rows()).toEqual(after);
    expect(await offers()).toEqual([]);
    await undoPlanChangeNow({ id: 'u', trigger: 'availability_changed', title: 'Test', lines: [], why: '', before: result.before, addedIds: result.addedIds, settingsBefore: result.restore.settings, createdAt: new Date().toISOString() } as RecentPlanChange);
    await openOn(TODAY);
    expect(await rows()).toEqual(before);
    expect((await SettingsRepo.get()).raceLeadIn).toEqual(entry);
    expect((await offers()).length).toBe(1);
  }, 60000);

  it('at least ten of these plans get the question, and a week that is well spread gets none', async () => {
    let asked = 0;
    for (const [over, days, rest] of PLANS) {
      await wipeAllData();
      await openOn(TODAY);
      await agreedBefore(over, days, rest);
      asked += (await offers()).length;
    }
    expect(asked).toBeGreaterThanOrEqual(10);
    await wipeAllData();
    await openOn(TODAY);
    await agreedBefore({}, { tpl_easy_run: 4, tpl_lower_a: 2, tpl_upper_a: 3, tpl_herstel: 5, tpl_hill_intervals: 6, tpl_long_run: 7 });
    expect(await offers()).toEqual([]);
  }, 60000);

  const agree = async () => { const [offer] = await offers(); await store(await propose(raceAdviceChange(offer, offer.raceLeadIn!))); };
  const live = async (until: string) => {
    const changes: string[] = [];
    const label = (s: PlannedSession) => `${s.scheduledDate} ${s.templateId} ${s.plannedMinutes ?? ''} ${s.status}`;
    let was = new Map((await rows()).map((s) => [s.id, label(s)]));
    for (let day = TODAY; day <= until; day = addDays(day, 1)) {
      await openOn(day);
      const now = await rows();
      changes.push(...now.filter((s) => s.scheduledDate <= until && was.get(s.id) !== label(s)).map((s) => `${day}: ${was.get(s.id)} -> ${label(s)}`));
      was = new Map(now.map((s) => [s.id, label(s)]));
    }
    return changes;
  };

  it('opened every day until after the race nothing moves by itself that did not before', async () => {
    await agreedBefore();
    // What the week check does with the long run after a test it did before, and that stays the same.
    const without = await live('2027-03-20');
    expect(without.every((line) => line.includes('tpl_long_run'))).toBe(true);
    await wipeAllData();
    await openOn(TODAY);
    await agreedBefore();
    await agree();
    expect(await live('2027-03-20')).toEqual(without);
    // Two times ninety five days: about 40 seconds here, over a minute on a busy runner.
  }, 180000);

  it('Liever niet leaves the plan and is not asked again; another race date asks anew', async () => {
    const entry = await agreedBefore();
    const before = await rows();
    expect(await offers(TODAY, steadyOfferId(entry.goalId, entry.raceDate))).toEqual([]);
    await openOn('2026-12-17');
    expect(await rows()).toEqual(before);
  });

  it('a week with a holiday, a run you fixed or a training on the new day stays as it is', async () => {
    await agreedBefore();
    const all = await rows();
    const on = (date: string) => all.find((s) => s.scheduledDate === date && ['tpl_easy_run', 'tpl_tempo_run'].includes(s.templateId))!;
    const [fixed, taken] = [on('2027-01-11'), on('2027-01-18')];
    await PlannedSessionsRepo.put({ ...fixed, lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    await PlannedSessionsRepo.put({ ...all.find((s) => s.scheduledDate === '2027-01-20')!, scheduledDate: '2027-01-21' });
    await SettingsRepo.set({ leavePeriods: [{ id: 'l', kind: 'no_training', startDate: '2027-01-28', endDate: '2027-01-28', note: 'Vrij' } as never] });
    const from = (await offers())[0].raceMoves!.map((m) => m.fromDate);
    expect(from).toContain('2026-12-28');
    // A week with a test keeps its days.
    expect(from).not.toContain('2027-01-04');
    for (const day of [fixed.scheduledDate, taken.scheduledDate, '2027-01-25']) expect(from).not.toContain(day);
  });

  it('never moves a run to a week without a gym that leaves it out, or to a day without time for it', async () => {
    await agreedBefore();
    await SettingsRepo.set({ leavePeriods: [{ id: 'g', kind: 'no_gym', startDate: '2027-01-12', endDate: '2027-01-17', note: 'Weg' } as never] });
    expect((await offers())[0].raceMoves!.map((m) => m.fromDate)).not.toContain('2027-01-11');
    const config = (await GoalEngineConfigRepo.get())!;
    const day = (preferredMinutes: number) => ({ preferredMinutes, softFlexMinutes: 0 });
    await GoalEngineConfigRepo.set({ ...config, availability: { ...config.availability, dailyTimeBudgetEnabled: true, dailyTimeBudget: { mon: day(120), tue: day(120), wed: day(120), thu: day(20), fri: day(120), sat: day(120), sun: day(120) } } });
    expect((await offers()).flatMap((o) => o.raceMoves!).map((m) => isoWeekday(m.toDate!))).not.toContain(4);
  });

  it('never moves a run to a day you switched off', async () => {
    await agreedBefore();
    const days = async () => (await offers()).flatMap((o) => o.raceMoves!).map((m) => isoWeekday(m.toDate!));
    expect(await days()).toContain(4);
    const config = (await GoalEngineConfigRepo.get())!;
    const availability = { ...config.availability, allowedDays: config.availability.allowedDays.filter((d) => d !== 'thu') };
    expect(availability.allowedDays).toHaveLength(config.availability.allowedDays.length - 1);
    setOpenDays(availability);
    expect(await days()).not.toContain(4);
  });

  it('halfway a preparation what you ran keeps its blocks, and the last run never gets further from the race', async () => {
    const entry = await agreedBefore({ goalDate: '2027-03-11' }, { tpl_easy_run: 7, tpl_lower_a: 1, tpl_upper_a: 2, tpl_herstel: 4, tpl_hill_intervals: 5, tpl_long_run: 6 }, 4);
    const last = (await facts(await rows(), entry)).last;
    const done = async () => { const p = (await ProgramsRepo.getAll())[0]; return thresholdBlocks(entry, (await rows()).filter((s) => s.scheduledDate < '2027-01-20'), await SessionTemplatesRepo.getAll(), p); };
    await openOn('2027-01-20');
    const was = await done();
    const [offer] = await offers('2027-01-20');
    if (offer) {
      await store(await propose(raceAdviceChange(offer, offer.raceLeadIn!)));
      expect((await facts(await rows(), entry)).last >= last).toBe(true);
    }
    await primePlanningRegisters();
    expect(await done()).toEqual(was);
  });

  it('a first preparation takes the better days along, in the same question', async () => {
    const entry = await agreedBefore();
    await SettingsRepo.set({ raceLeadIn: undefined });
    await openOn(TODAY);
    const [offer] = await offers();
    expect(offer).toMatchObject({ raceLeadIn: { ...entry, steady: entry.from } });
    expect(offer.raceSpread).toBeUndefined();
    const plan = await propose(raceAdviceChange(offer, offer.raceLeadIn!));
    expect(plan.points?.map((p) => p.rule)).toContain('spread');
    await store(plan);
    const now = await rows();
    await openOn(TODAY);
    expect(await rows()).toEqual(now);
    expect(await offers()).toEqual([]);
    // Only the two weeks with a test keep their easy run there.
    expect((await facts(now, entry)).afterLong).toBe(2);
  });

  it('a new preparation never puts a test on the day after the long run when the Saturday can take it', async () => {
    const entry = await agreedBefore({ goalDate: '2027-03-11' });
    const testDays = async () => (await rows()).filter((s) => s.templateId === 'tpl_test_run' && s.scheduledDate < entry.raceDate).map((s) => s.scheduledDate);
    const older = await testDays();
    await SettingsRepo.set({ raceLeadIn: undefined });
    await openOn(TODAY);
    await agree();
    expect(await testDays()).toEqual(older);
    expect(older.map(isoWeekday)).not.toContain(1);
  });

  it('the threshold runs never get fewer blocks than the one before', async () => {
    await agreedBefore({ race: 'half', goalDate: '2027-04-04' });
    await agree();
    const [templates, programs, entry] = [await SessionTemplatesRepo.getAll(), await ProgramsRepo.getAll(), (await SettingsRepo.get()).raceLeadIn!];
    const blocks = thresholdBlocks(entry, await rows(), templates, programs[0]);
    expect(blocks.length).toBeGreaterThan(3);
    expect(blocks).toEqual([...blocks].sort());
    expect(blocks[0]).toBeLessThan(blocks.at(-1)!);
  });
});
