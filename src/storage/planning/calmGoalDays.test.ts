import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import type { RecentPlanChange } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { otherLengthOnly } from '../../engine/planning/changeCounts';
import { patternDays } from '../../engine/planning/planPass';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { previewProposal, withOldLengths } from '../../engine/planning/proposalPreview';
import { progressionTarget } from '../../engine/planning/programProgression';
import { planUpdateAdvice, planUpdateChange, planUpdateProposal } from '../../engine/planning/planUpdateOffer';
import { isHardRun, isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { plannedMinutesOf, withDurationScope } from '../../engine/planning/substitutions';
import { GOAL_DAYS_ID, goalDaysOffer } from '../../engine/running/calmGoalDaysOffer';
import { askedClimb, isHike } from '../../engine/running/ladderHikes';
import { weekNotice } from '../../engine/week/weekFixProposal';
import type { CheckInput } from '../../engine/week/weekValidator';
import type { StartGoalKind } from '../../engine/week/weekShape';
import { primePlanningRegisters } from '../../state/planningSync';
import { racePrepText } from '../../text/racePrep';
import { replay } from '../../test/goalReplayKit';
import { addDays, daysBetween, mondayOfWeek, todayISO } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';

// The days right around a race or a trek, on every kind of weekday. Made-up people and dates.

const TODAY = '2027-01-04';
const [WEDNESDAY, FRIDAY, SATURDAY, SUNDAY] = [2, 4, 5, 6];
const DAYS = [['Wednesday', WEDNESDAY], ['Friday', FRIDAY], ['Saturday', SATURDAY], ['Sunday', SUNDAY]] as const;
const dayOf = (week: number, weekday: number) => addDays(TODAY, 7 * (week - 1) + weekday);

async function open(times = 1): Promise<string[]> {
  const lines: string[] = [];
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    lines.push(...((await syncProgramHorizon())?.repairs?.lines ?? []));
  }
  await primePlanningRegisters();
  return lines;
}
async function apply(input: Partial<HorizonChangeInput>) {
  const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', ...input } as HorizonChangeInput);
  const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  expect(result.status).toMatch(/^(applied|unchanged)$/);
  await open(2);
  return { ...plan, result };
}
async function start(kind: StartGoalKind, answers: Partial<StartAnswers> = {}): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers(kind), beginner: false, daysPerWeek: 5, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  await apply({
    trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  });
}
const raceOn = (date: string, distanceKm = 10): TrainingGoal =>
  buildGoalDraft({ id: 'race', now: `${TODAY}T08:00:00.000Z`, tile: 'run_race', details: { distanceKm }, date, name: 'Herfstloop', priority: 'top', order: 1 });
const trekOn = (date: string, days = 4): TrainingGoal =>
  buildGoalDraft({ id: 'trek', now: `${TODAY}T08:00:00.000Z`, tile: 'trek', details: { shelter: 'hut', days, distanceKm: 14 * days, gainM: 800 * days, lossM: 800 * days }, date, name: 'Huttentocht', priority: 'top', order: 2 });

interface Row { id: string; date: string; t: SessionTemplate; minutes: number }
async function rows(): Promise<Row[]> {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped')
    .map((s) => ({ id: s.id, date: s.scheduledDate, t: byId.get(s.templateId)!, minutes: plannedMinutesOf(s, byId.get(s.templateId)!, program) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.t.id.localeCompare(b.t.id));
}
const line = (r: Row) => `${r.date} ${r.t.id} ${r.minutes}`;
const plan = async () => (await rows()).map(line);
const legs = (r: Row) => r.t.type === 'strength' && isLegHeavyTemplate(r.t);

/** Everything that is too heavy around a goal that starts on `first` and ends on `last`. */
async function tooHeavy(first: string, last = first): Promise<string[]> {
  const training = (await rows()).filter((r) => (r.t.type !== 'recovery' || r.t.id === 'tpl_walk') && r.t.id !== 'tpl_race');
  return training.filter((r) => {
    const before = daysBetween(r.date, first);
    const after = daysBetween(last, r.date);
    if (before <= 0 && after <= 0) return true;
    if (before === 1 || after === 1 || after === 2) return r.minutes > 30 || legs(r) || isHardRun(r.t);
    if (before > 0 && before <= 3 && (isHardRun(r.t) || isHike(r.t.id))) return true;
    if (before > 0 && before <= 4 && legs(r)) return true;
    return before > 0 && before <= 7 && (r.t.id === 'tpl_hills_descent' || (isHike(r.t.id) && r.minutes > 60));
  }).map(line);
}

const facts = async () => ({ settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), milestones: await GoalMilestonesRepo.getAll(), logs: [], templates: await SessionTemplatesRepo.getAll(), program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), strategies: [], today: TODAY });
const offers = async (no: string[] = []) => planUpdateAdvice({ ...(await facts()), responded: (id) => no.includes(id) }).filter((a) => a.planUpdate === 'goalDays');
async function agree() {
  const now = await facts();
  return apply({ ...planUpdateProposal('goalDays', now), trigger: 'availability_changed', ...planUpdateChange('goalDays', now) });
}
/** A plan from before these days: the goals stand in it and the Akkoord does not. */
async function asBefore(): Promise<string[]> {
  await SettingsRepo.set({ calmGoalDays: undefined, walkBeforeMain: undefined });
  await open(3);
  return plan();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('the days around a goal are calm, whatever the weekday', () => {
  it.each(DAYS)('a 10 km on a %s as the goal of the start', async (_name, weekday) => {
    const day = dayOf(11, weekday);
    await start('race', { race: '10k', goalDate: day });
    expect(await tooHeavy(day)).toEqual([]);
  }, 30000);

  it.each(DAYS)('a 10 km on a %s added to a plan that runs on', async (_name, weekday) => {
    const day = dayOf(11, weekday);
    await start('race', { race: 'half', goalDate: dayOf(28, SUNDAY) });
    await apply({ goals: [raceOn(day)] });
    expect(await tooHeavy(day)).toEqual([]);
    // Recovery after it: nothing hard, and a long run is short.
    const after = (await rows()).filter((r) => r.date > addDays(day, 2) && r.date <= addDays(day, 6));
    expect(after.filter((r) => isHardRun(r.t) || (r.t.id === 'tpl_long_run' && r.minutes > r.t.durationVariants.short!)).map(line)).toEqual([]);
  }, 30000);

  it.each(DAYS)('a marathon on a %s', async (_name, weekday) => {
    const day = dayOf(20, weekday);
    await start('race', { race: 'full', goalDate: day });
    expect(await tooHeavy(day)).toEqual([]);
  }, 30000);

  it.each(DAYS)('a trek that leaves on a %s', async (_name, weekday) => {
    const day = dayOf(18, weekday);
    await start('race', { race: 'half', goalDate: dayOf(36, SUNDAY) });
    await apply({ goals: [trekOn(day)] });
    expect(await tooHeavy(day, addDays(day, 3))).toEqual([]);
  }, 30000);

  it('no long hike in the week before a race when a trek asks for hikes', async () => {
    const day = dayOf(12, SATURDAY);
    await start('trek', { goalDate: dayOf(16, SATURDAY) });
    const without = (await rows()).filter((r) => isHike(r.t.id) && r.minutes > 60 && r.date >= addDays(day, -7) && r.date < day);
    expect(without.length).toBeGreaterThan(0);
    await apply({ goals: [raceOn(day)] });
    expect(await tooHeavy(day)).toEqual([]);
  }, 30000);
});

describe('the longest run toward a race of up to 10 km', () => {
  const longest = async (day: string) => Math.max(...(await rows()).filter((r) => r.t.id === 'tpl_long_run' && r.date < day).map((r) => r.minutes));

  it('is 90 minutes, also without the accepted preparation, and a longer race lifts it', async () => {
    const day = dayOf(40, SATURDAY);
    await start('race', { race: '10k', goalDate: day, running: 'long' });
    expect((await SettingsRepo.get()).raceLeadIn).toBeUndefined();
    expect(await longest(day)).toBeLessThanOrEqual(90);
    await SettingsRepo.set({ calmGoalDays: undefined });
    await open(2);
    expect(await longest(day)).toBeGreaterThan(90);
    const [goal] = await TrainingGoalsRepo.getAll();
    await apply({ goals: [buildGoalDraft({ id: goal.id, now: `${TODAY}T08:00:00.000Z`, tile: 'run_race', details: { distanceKm: 21.1 }, date: day, name: '', priority: 'top', order: 1 })] });
    expect((await SettingsRepo.get()).calmGoalDays).toBe('agreed');
    expect(await longest(day)).toBeGreaterThan(90);
  }, 30000);
});

describe('a longer goal on the way to a race of up to 10 km', () => {
  const race = dayOf(24, SATURDAY);
  const half = dayOf(13, SUNDAY);
  const longRuns = async (from: string) => (await rows()).filter((r) => r.t.id === 'tpl_long_run' && r.date >= from && r.date < race);
  const LONGER = [['half marathon', half, () => ({ ...raceOn(half, 21.1), id: 'half' })], ['trek', addDays(half, 2), () => trekOn(addDays(half, -1))]] as const;

  it.each(LONGER)('a %s: the long runs after it have their limit from the start and never get shorter by themselves', async (_name, last, longer) => {
    await start('race', { race: '10k', goalDate: race, running: 'long' });
    await apply({ goals: [longer()] });
    vi.setSystemTime(new Date(`${addDays(half, -3)}T08:00:00`));
    await open(2);
    expect((await longRuns(addDays(last, 1))).filter((r) => r.minutes > 90)).toEqual([]);
    // Far enough ahead that no log measures them any more.
    const from = addDays(last, 21);
    const was = await longRuns(from);
    expect(was.length).toBeGreaterThan(2);
    for (let day = addDays(half, -2); day <= addDays(last, 3); day = addDays(day, 1)) {
      vi.setSystemTime(new Date(`${day}T08:00:00`));
      await open();
      const now = await longRuns(from);
      expect(now.map((r) => r.date), day).toEqual(was.map((r) => r.date));
      expect(now.filter((r, i) => r.minutes < was[i].minutes || r.minutes > 90).map(line), day).toEqual([]);
    }
  }, 60000);
});

describe('the hikes of a beginner', () => {
  const hikesBefore = async (day: string) => (await rows()).filter((r) => isHike(r.t.id) && r.date < day && r.date >= addDays(day, -7))
    .filter((r) => daysBetween(r.date, day) <= 3 || r.minutes > 60).map(line);

  it.each(DAYS)('before a trek that leaves on a %s, and before a race on the way to it', async (_name, weekday) => {
    const trek = dayOf(26, weekday);
    const race = dayOf(16, weekday);
    await start('trek', { beginner: true, daysPerWeek: 4, goalDate: trek });
    await apply({ goals: [raceOn(race)] });
    expect((await rows()).some((r) => isHike(r.t.id))).toBe(true);
    expect(await hikesBefore(trek)).toEqual([]);
    // Before the race only the last days: a short hike there makes the first one after its easy weeks a jump.
    expect((await rows()).filter((r) => isHike(r.t.id) && r.date < race && r.date >= addDays(race, -3)).map(line)).toEqual([]);
    expect(await open(3)).toEqual([]);
  }, 60000);
});

describe('the hikes toward a trek with a race just before it', () => {
  it('go on from the hike that the race made short, also once the race is behind you', async () => {
    const race = dayOf(18, SATURDAY);
    await start('race', { race: '10k', goalDate: race });
    await apply({ goals: [trekOn(dayOf(22, SATURDAY), 5)] });
    const seenOn = new Map<string, number>();
    const planned = new Map<string, number>();
    for (let now = addDays(race, -13); now <= addDays(race, 12); now = addDays(now, 1)) {
      vi.setSystemTime(new Date(`${now}T08:00:00`));
      await open();
      const program = (await ProgramsRepo.getAll())[0];
      for (const r of (await rows()).filter((x) => x.t.id === 'tpl_mountain_hike' && x.date >= now && x.date <= addDays(race, 14))) {
        if (seenOn.has(r.id)) expect(r.minutes, `${now}: ${line(r)}`).toBe(seenOn.get(r.id));
        seenOn.set(r.id, r.minutes);
        planned.set(r.date, progressionTarget(r.t, program, r.date)!.minutes);
      }
    }
    const minutes = new Map((await rows()).filter((r) => r.t.id === 'tpl_mountain_hike').map((r) => [r.date, r.minutes]));
    const [before, after] = [addDays(race, -6), addDays(race, 8)];
    expect(minutes.get(before)).toBe(60);
    expect(planned.get(after)).toBeGreaterThan(planned.get(before)!);
    expect(minutes.get(after)).toBe(planned.get(before));
    // Skipping the short one never earns a longer one.
    vi.setSystemTime(new Date(`${addDays(race, 1)}T08:00:00`));
    const eased = (await PlannedSessionsRepo.getAll()).find((s) => s.scheduledDate === before && s.raceEase)!;
    await PlannedSessionsRepo.put({ ...eased, status: 'skipped' });
    await open(3);
    expect((await rows()).find((r) => r.t.id === 'tpl_mountain_hike' && r.date === after)?.minutes).toBe(planned.get(before));
  }, 60000);
});

describe('a race that you follow only', () => {
  it('gives a leg day its own length back when it goes', async () => {
    await start('race', { race: 'half', goalDate: dayOf(28, SUNDAY) });
    const day = dayOf(12, SATURDAY);
    const week = async () => (await rows()).filter((r) => r.t.type === 'strength' && r.date > addDays(day, -8) && r.date < addDays(day, 8)).map(line);
    const was = await week();
    const look: TrainingGoal = { ...raceOn(day), priority: 'verkenning' };
    await apply({ goals: [look] });
    expect(await week()).not.toEqual(was);
    await apply({ goals: [{ ...look, status: 'archived' }] });
    expect(await week()).toEqual(was);
  }, 60000);
});

// Week as the runner sees it on that day, with Akkoord on fresher legs for the race.
async function weekOf(race: string, today: string, week: string) {
  const [sessions, logs, templates, programs, settings] = await Promise.all([PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), SettingsRepo.get()]);
  const program = programs[0] ?? null;
  const restDay = settings.restDay ?? 1;
  const minutesOf = (s: PlannedSession, t: SessionTemplate) => plannedMinutesOf(s, t, program);
  const input: CheckInput = { sessions, logs, templates, today, restDay, program, raceDays: [race], minutesOf, slotDays: patternDays(templates, settings, restDay) };
  return weekNotice(input, week, true);
}
async function agreeToFresherLegs(race: string, today: string, week = mondayOfWeek(race)): Promise<boolean> {
  const notice = await weekOf(race, today, week);
  const sessions = await PlannedSessionsRepo.getAll();
  const concern = notice.concerns.find((c) => c.rule === 'TEST-FRESH');
  if (!concern) return false;
  const proposal = notice.fixes[concern.key]?.proposal;
  expect(proposal, concern.headline).toBeDefined();
  const { sessions: agreed, unsupported } = applyPlanChangeItems(proposal!.changes, sessions, undefined, { by: 'proposal', proposalId: proposal!.id, at: `${today}T08:00:00.000Z` });
  expect(unsupported).toEqual([]);
  for (const s of agreed) await PlannedSessionsRepo.put(s);
  return true;
}

describe('what is measured per day never lengthens or shortens an eased training', () => {
  it.each([[0, 'no'], [2, 'every second'], [1, 'every']] as const)('a leg day before a race you follow stays as short as it was: %s, %s day logged', async (every, _name) => {
    await start('race', { race: 'half', goalDate: dayOf(28, SUNDAY) });
    const day = dayOf(9, SUNDAY);
    await apply({ goals: [{ ...raceOn(day), priority: 'verkenning' }] });
    const lengths = new Map<string, number>();
    for (let now = addDays(day, -14), i = 0; now < day; now = addDays(now, 1), i++) {
      vi.setSystemTime(new Date(`${now}T08:00:00`));
      const stood = (await rows()).filter((x) => legs(x) && x.date >= now && x.date < day).map(line);
      await open();
      // An opening asks in Week and changes no leg day by itself.
      expect((await rows()).filter((x) => legs(x) && x.date >= now && x.date < day).map(line)).toEqual(stood);
      await agreeToFresherLegs(day, now);
      for (const r of (await rows()).filter((x) => legs(x) && x.date >= now && x.date < day)) {
        const was = lengths.get(r.id);
        if (was !== undefined && was < 75) expect(r.minutes, `${now}: ${line(r)}`).toBeLessThanOrEqual(was);
        lengths.set(r.id, r.minutes);
      }
      if (every === 0 || i % every !== 0) continue;
      for (const r of (await rows()).filter((x) => x.date === now && x.t.type !== 'recovery')) {
        await SessionLogsRepo.put({ id: `log_${r.id}`, plannedSessionId: r.id, templateId: r.t.id, type: r.t.type, completedDate: now, completedAt: `${now}T18:00:00`, variant: 'full', durationMinutes: r.minutes, rpe: 7, source: 'manual' } as SessionLog);
      }
    }
    // With every day logged the legs are fresh enough and nothing gets shorter.
    if (every !== 1) expect([...lengths.values()].some((m) => m < 75)).toBe(true);
  }, 60000);

  it('a race on a Wednesday: Week asks for fresher legs in the week before it already, with a proposal', async () => {
    const day = dayOf(11, WEDNESDAY);
    const now = addDays(day, -9);
    await replay({ name: 'Wednesday', level: 'average', route: { kind: 'wizard', answers: { goal: 'race', race: '10k', goalDate: day } }, after: -9 });
    expect(todayISO()).toBe(now);
    const stood = (await rows()).filter((r) => legs(r) && r.date >= now && r.date < day).map((r) => r.minutes);
    expect(await agreeToFresherLegs(day, now, mondayOfWeek(now))).toBe(true);
    await open(2);
    const agreed = (await rows()).filter((r) => legs(r) && r.date >= now && r.date < day).map((r) => r.minutes);
    expect(Math.max(...agreed)).toBeLessThan(Math.max(...stood));
  }, 60000);

  it('a test of next week that only the test itself could solve is not asked this week', async () => {
    const day = dayOf(11, WEDNESDAY);
    const now = addDays(day, -37);
    await replay({ name: 'Wednesday', level: 'average', route: { kind: 'wizard', answers: { goal: 'race', race: '10k', goalDate: day } }, after: -37 });
    const planned = await PlannedSessionsRepo.getAll();
    const week = mondayOfWeek(now);
    const asked = async (weekStart: string) => (await weekOf(day, now, weekStart)).concerns.some((c) => c.rule === 'TEST-FRESH');
    expect(planned.some((s) => s.templateId === 'tpl_test_run' && mondayOfWeek(s.scheduledDate) === addDays(week, 7))).toBe(true);
    expect(await asked(addDays(week, 7))).toBe(true);
    expect(await asked(week)).toBe(false);
  }, 60000);

  it('a test that moves gives the short leg day before it its length back, and Week does not ask for that leg day again', async () => {
    const day = dayOf(11, WEDNESDAY);
    const now = addDays(day, -37);
    await replay({ name: 'Wednesday', level: 'average', route: { kind: 'wizard', answers: { goal: 'race', race: '10k', goalDate: day } }, after: -37 });
    const week = addDays(mondayOfWeek(now), 7);
    const lengths = async () => (await rows()).filter((r) => legs(r) && mondayOfWeek(r.date) === week && r.t.type === 'strength').map((r) => r.minutes);
    expect(await lengths()).toEqual([45]);
    expect(await agreeToFresherLegs(day, now, week)).toBe(true);
    await open(2);
    expect(await lengths()).toEqual([75]);
    expect((await weekOf(day, now, week)).concerns.map((c) => c.rule)).not.toContain('TEST-FRESH');
  }, 60000);

  it('a leg day that goes to another day and gets short comes back when the race goes', async () => {
    await start('race', { race: 'half', goalDate: dayOf(28, SUNDAY) });
    const own = new Map((await rows()).filter(legs).map((r) => [r.id, r.minutes]));
    const look: TrainingGoal = { ...raceOn(dayOf(9, SUNDAY)), priority: 'verkenning' };
    await apply({ goals: [look] });
    vi.setSystemTime(new Date(`${addDays(dayOf(9, SUNDAY), -7)}T08:00:00`));
    await open(2);
    await apply({ goals: [{ ...look, targetDate: dayOf(9, SATURDAY) }] });
    expect((await PlannedSessionsRepo.getAll()).some((s) => s.madeShort?.fresh)).toBe(true);
    await apply({ goals: [{ ...look, targetDate: undefined, status: 'archived' }] });
    expect((await rows()).filter((r) => legs(r) && r.date >= dayOf(9, 0) && r.date <= dayOf(9, SUNDAY)).map((r) => [r.id, r.minutes])).toEqual((await rows()).filter((r) => legs(r) && r.date >= dayOf(9, 0) && r.date <= dayOf(9, SUNDAY)).map((r) => [r.id, own.get(r.id) ?? 75]));
    expect((await PlannedSessionsRepo.getAll()).filter((s) => s.madeShort)).toEqual([]);
  }, 60000);

  it('a strength training that really takes you 35 minutes is never made 45', async () => {
    const day = dayOf(9, SATURDAY);
    await start('race', { race: '10k', goalDate: day });
    await SettingsRepo.set({ sessionDurationEstimates: { tpl_upper_a: 35, tpl_upper_b: 35 } });
    await open(2);
    await apply({ goals: [{ ...raceOn(dayOf(5, SATURDAY)), priority: 'voortop' }] });
    const strength = (await rows()).filter((r) => ['tpl_upper_a', 'tpl_upper_b'].includes(r.t.id));
    expect(strength.filter((r) => r.date > dayOf(5, SATURDAY) && r.date < dayOf(7, 0)).length).toBeGreaterThan(0);
    expect(strength.filter((r) => r.minutes > 35 && r.date > dayOf(5, SATURDAY) && r.date < dayOf(7, 0)).map(line)).toEqual([]);
  }, 60000);
});

describe('a plan from before the calm days', () => {
  const day = dayOf(11, WEDNESDAY);

  it('changes only after your Akkoord, exactly as the card shows, and undo brings it back', async () => {
    await start('race', { race: 'half', goalDate: dayOf(28, SUNDAY) });
    await apply({ goals: [raceOn(day)] });
    const was = await asBefore();
    expect(await tooHeavy(day)).not.toEqual([]);
    expect(await open(3)).toEqual([]);
    expect(await plan()).toEqual(was);

    const [offer, ...more] = await offers();
    expect(more).toEqual([]);
    const shown = offer.moves!;
    expect(shown.length).toBeGreaterThan(0);
    const { result } = await agree();
    const now = await rows();
    for (const m of shown.filter((x) => x.newName)) expect(now.find((r) => r.id === m.sessionId), JSON.stringify(m)).toMatchObject({ t: { name: m.newName }, minutes: m.minutes });
    expect(await tooHeavy(day)).toEqual([]);
    expect(await open(4)).toEqual([]);
    expect(await plan()).toEqual(now.map(line));
    expect(await offers()).toEqual([]);

    if (!('before' in result)) throw new Error(result.status);
    await undoPlanChangeNow({ id: 'u', trigger: 'availability_changed', title: 'Test', lines: [], why: '', before: result.before, addedIds: result.addedIds, settingsBefore: result.restore.settings, createdAt: new Date().toISOString() } as RecentPlanChange);
    expect((await SettingsRepo.get()).calmGoalDays).toBeUndefined();
    await open(3);
    expect(await plan()).toEqual(was);
  }, 60000);

  it('names only the trainings that change, and only the side of the race where they stand', async () => {
    const sat = dayOf(11, SATURDAY);
    await start('race', { race: 'half', goalDate: dayOf(28, SUNDAY) });
    await apply({ goals: [raceOn(sat)] });
    await asBefore();
    const now = await facts();
    const { before, after } = racePrepText.goalDays;
    // A strength training after the race, once with its usual length and once when it already takes you as long as the calm days allow.
    const [row] = now.planned.filter((s) => s.status !== 'skipped' && now.templates.find((t) => t.id === s.templateId)?.type === 'strength' && s.scheduledDate > addDays(sat, 2));
    const template = now.templates.find((t) => t.id === 'tpl_upper_a')!;
    const own = { ...row, templateId: template.id, plannedMinutes: undefined, raceEase: undefined, madeShort: undefined };
    // `learned` is how long this training really takes you, by your logs.
    const offerFor = (days: number[], learned?: number) => withDurationScope(learned ? { learnedDurations: { [template.id]: learned } } : {}, () => goalDaysOffer({
      ...now, planned: days.map((n) => ({ ...own, id: `s${n}`, scheduledDate: addDays(sat, n), weekStartDate: mondayOfWeek(addDays(sat, n)) })),
    }));
    const usual = offerFor([1, 3]);
    expect(usual?.moves.map((m) => [m.sessionId, m.action])).toEqual([['s1', 'change'], ['s3', 'length']]);
    expect(usual?.moves.every((m) => m.wasMinutes! > m.minutes!)).toBe(true);
    const short = offerFor([1, 3], usual!.moves[1].minutes);
    expect(short?.moves.map((m) => m.sessionId)).toEqual(['s1']);
    expect(short?.lines).toEqual([after]);
    expect(offerFor([3], usual!.moves[1].minutes)).toBeUndefined();
    expect(offerFor([-1])?.lines).toEqual([before]);
    expect(offerFor([-1, 1])?.lines).toEqual([before, after]);
  }, 60000);

  it('counts in its sentence the trainings that its list names, also when a fixed length goes', async () => {
    await start('race', { race: 'half', goalDate: dayOf(28, SUNDAY) });
    const race = raceOn(dayOf(11, SATURDAY));
    await apply({ goals: [race] });
    const templates = await SessionTemplatesRepo.getAll();
    await SettingsRepo.set({ sessionDurationEstimates: Object.fromEntries(templates.filter((t) => t.type === 'strength' && !isLegHeavyTemplate(t)).map((t) => [t.id, 45])) });
    await open(3);
    const planned = await PlannedSessionsRepo.getAll();
    const now = (await ProgramsRepo.getAll())[0];
    const gone = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', goals: [{ ...race, status: 'archived' }] });
    const { moves } = withDurationScope(gone.registers, () => previewProposal(gone.proposal.changes, planned, templates, undefined, undefined, gone.programAfter));
    const listed = withOldLengths(moves, planned, templates, now);
    const named = listed.filter((m) => (m.action === 'move' && !m.newName) || m.action === 'length' || m.action === 'reset').length + otherLengthOnly(gone.proposal.changes, gone.lengthRows ?? []);
    expect(gone.unseen?.length).toBeGreaterThan(0);
    expect(listed.length).toBe(moves.length - gone.unseen!.length);
    expect(Number(/(\d+) train\w+ (?:verschui|krijg)/.exec(gone.proposal.consequences)?.[1])).toBe(named);
  }, 60000);

  it('is not asked again after Liever niet, nor without a goal ahead', async () => {
    await start('race', { race: 'half', goalDate: dayOf(28, SUNDAY) });
    await apply({ goals: [raceOn(day)] });
    const was = await asBefore();
    expect(await offers([GOAL_DAYS_ID])).toEqual([]);
    expect(await open(3)).toEqual([]);
    expect(await plan()).toEqual(was);
    await wipeAllData();
    await runBootMigrations({ build: 'test' });
    await start('fit');
    await asBefore();
    expect(await offers()).toEqual([]);
  }, 60000);

  it('gives the trainings back when the race moves, and is calm around the new day', async () => {
    await start('race', { race: 'half', goalDate: dayOf(28, SUNDAY) });
    await apply({ goals: [raceOn(day)] });
    const later = addDays(day, 31);
    await apply({ goals: [raceOn(later)] });
    expect(await tooHeavy(later)).toEqual([]);
    const eased = (await PlannedSessionsRepo.getAll()).filter((s) => s.raceEase && s.status !== 'skipped').map((s) => s.scheduledDate);
    expect(eased.length).toBeGreaterThan(0);
    // Only around the new day and the half marathon.
    expect(eased.filter((d) => d < addDays(later, -7) || (d > addDays(later, 10) && d < dayOf(27, SUNDAY)))).toEqual([]);
    expect(await open(3)).toEqual([]);
  }, 60000);
});

describe('the climb of a hike', () => {
  it('goes along when the hike is shorter than its step, and a run keeps its own', () => {
    expect(askedClimb('tpl_mountain_hike', 800, 60)).toBe(200);
    expect(askedClimb('tpl_mountain_hike', 800, 240)).toBe(800);
    expect(askedClimb('tpl_mountain_hike', undefined, 60)).toBeUndefined();
    expect(askedClimb('tpl_long_run', 300, 60)).toBe(300);
  });
});
