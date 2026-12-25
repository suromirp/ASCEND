import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { trekDemandOf } from '../../engine/goals/trekDay';
import { beginnerStart, withBeginnerStart } from '../../engine/planning/beginnerQuestion';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { planUpdateAdvice, planUpdateChange, planUpdateProposal } from '../../engine/planning/planUpdateOffer';
import { hikePeak, hikesAhead, routeTrek, type PlannedHike } from '../../engine/planning/trekRoute';
import { startSettingsPatch } from '../../engine/settings/startPlanSettings';
import { horizonKey, primePlanningRegisters } from '../../state/planningSync';
import { addDays } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalMilestonesRepo, MetaRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { cleanPlanningSettings } from '../integrations/backupClean/cleanPlanningSettings';
import { applyHorizonPlanNow, computeHorizonPlan, horizonLogWorthy, type HorizonChangeInput } from './horizonPlan';

// A trek whose answers decide the hikes: one answer changes at a time. Made-up people and routes.

const START = '2027-01-04';
const NOW = `${START}T08:00:00.000Z`;
const TREK = addDays(START, 7 * 20 - 2);
type Details = NonNullable<TrainingGoal['details']>;
const ROUTE: Details = { days: 5, distanceKm: 75, gainM: 3000, lossM: 3000, packKg: 10 };

async function open() {
  await primePlanningRegisters();
  await syncProgramHorizon();
  await primePlanningRegisters();
}

async function accept(input: HorizonChangeInput) {
  const plan = await computeHorizonPlan(input, { prime: primePlanningRegisters });
  const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  if (result.status === 'stale' || result.status === 'failed') throw new Error(result.status);
  return { plan, result };
}

async function start(answers: Partial<StartAnswers> = {}) {
  const setup = buildFirstPlan({ ...defaultAnswers('improve'), beginner: false, daysPerWeek: 6, allowedDays: [1, 2, 3, 4, 5, 6, 7], ...answers }, await SessionTemplatesRepo.getAll(), START, NOW, undefined, { logs: [] });
  await accept({
    title: 'T', why: 'T', explanation: 'T', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: startSettingsPatch(setup),
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  for (let i = 0; i < 3; i++) await open();
}

const trek = (details: Details = ROUTE, date = TREK, tile: 'trek' | 'day_hike' = 'trek'): TrainingGoal => buildGoalDraft({
  id: 'goal-trek', tile, name: 'Tocht', date, details: tile === 'trek' ? { shelter: 'hut', ...details } : details, priority: 'top', now: NOW, order: 1,
} as Parameters<typeof buildGoalDraft>[0]);
const change = (goal: TrainingGoal, trigger: 'goal_created' | 'goal_changed' = 'goal_changed'): HorizonChangeInput => ({ title: 'D', why: 'D', explanation: 'D', trigger, goals: [goal] });

async function hikes(): Promise<PlannedHike[]> {
  return hikesAhead({ program: (await ProgramsRepo.getAll())[0], templates: await SessionTemplatesRepo.getAll(), sessions: await PlannedSessionsRepo.getAll() }, START);
}
const facts = async () => ({
  settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(),
  milestones: await GoalMilestonesRepo.getAll(), program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), today: START,
});
const offers = async (no: string[] = []) => planUpdateAdvice({ ...(await facts()), responded: (id) => no.includes(id) });

/** A plan from before this rule: the trek counts, its route does not. */
async function older(goal = trek(), weekendStep = false) {
  await start();
  await accept(change(goal, 'goal_created'));
  await SettingsRepo.set({ trekRoute: undefined });
  const { trekDay: _day, weekendStep: _step, ...program } = (await ProgramsRepo.getAll())[0];
  await ProgramsRepo.put(weekendStep ? { ...program, weekendStep: _step } : program);
  for (let i = 0; i < 3; i++) await open();
  expect((await ProgramsRepo.getAll())[0].trekDay).toBeUndefined();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${START}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test-route' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('one answer at a time', () => {
  const peaks = async (goal: TrainingGoal, answers: Partial<StartAnswers> = {}) => {
    await start(answers);
    await accept(change(goal, 'goal_created'));
    for (let i = 0; i < 3; i++) await open();
    const all = await hikes();
    return { all, peak: hikePeak(all)!, weekends: all.filter((h) => h.first) };
  };

  it('three easy days ask less than twenty hard ones', async () => {
    const easy = await peaks(trek({ ...ROUTE, days: 3, distanceKm: 30, gainM: 900, lossM: 900 }));
    await wipeAllData();
    await runBootMigrations({ build: 'test-route' });
    const hard = await peaks(trek({ ...ROUTE, days: 20, distanceKm: 400, gainM: 20000, lossM: 20000 }));
    expect(easy.peak).toEqual({ minutes: 200, metres: 300, kg: 11 });
    expect(hard.peak.minutes).toBeGreaterThan(easy.peak.minutes);
    expect(hard.peak.metres).toBeGreaterThan(2 * easy.peak.metres);
    // The longer trek asks more of the first of two days.
    const share = ({ all, weekends }: typeof hard) => Math.max(...weekends.map((w) => w.minutes / all.find((h) => h.date === addDays(w.date, 1))!.minutes));
    expect(share(easy)).toBeLessThanOrEqual(0.5);
    expect(share(hard)).toBeGreaterThan(0.5);
  });

  for (const [name, details, of] of [
    ['a shorter distance', { distanceKm: 40, gainM: 1500, lossM: 1500 }, 'minutes'],
    ['less climbing and descending', { gainM: 1500, lossM: 1500 }, 'metres'],
    ['more descending', { lossM: 5000 }, 'metres'],
    ['a lighter pack', { packKg: 6 }, 'kg'],
  ] as const) {
    it(`${name} gives other hikes`, async () => {
      const usual = await peaks(trek());
      await wipeAllData();
      await runBootMigrations({ build: 'test-route' });
      const other = await peaks(trek({ ...ROUTE, ...details }));
      expect(other.peak[of]).not.toBe(usual.peak[of]);
    });
  }

  it('never takes a bigger step for a harder route, and never raises climb and pack in one week', async () => {
    const { all } = await peaks(trek({ ...ROUTE, days: 20, distanceKm: 500, gainM: 26000, lossM: 26000, packKg: 14 }), {});
    const long = all.filter((h) => !h.first);
    let top = { minutes: 0, metres: 0, kg: 0 };
    for (const h of long) {
      if (top.minutes > 0) {
        expect(h.minutes).toBeLessThanOrEqual(Math.max(top.minutes * 1.25, 150));
        expect(h.metres).toBeLessThanOrEqual(top.metres * 1.25);
        expect(h.metres > top.metres && h.kg > top.kg).toBe(false);
      }
      expect(h.metres).toBeLessThanOrEqual((h.minutes * 10) / 3 + 50);
      top = { minutes: Math.max(top.minutes, h.minutes), metres: Math.max(top.metres, h.metres), kg: Math.max(top.kg, h.kg) };
    }
  });

  it('has no weekend of two hiking days for one day in the mountains, and a day pack', async () => {
    const { peak, weekends } = await peaks(trek({ distanceKm: 18, gainM: 900, lossM: 900 }, TREK, 'day_hike'));
    expect(weekends).toEqual([]);
    expect(peak.kg).toBe(6);
    expect(peak.metres).toBe(600);
  });
});

describe('the Akkoord', () => {
  it('rides along with a new trek, says what a day asks and what the hikes become, and is stable', async () => {
    await start();
    const { plan } = await accept(change(trek(), 'goal_created'));
    expect((await SettingsRepo.get()).trekRoute).toBe('agreed');
    const line = plan.notes.find((n) => n.startsWith('Een dag van Tocht'))!;
    expect(line).toContain('5 uur 20 min lopen, met 600 m omhoog en 600 m omlaag');
    await open();
    const { minutes, metres } = hikePeak(await hikes())!;
    expect(plan.notes.find((n) => n.startsWith('Je bergtochten worden hoogstens'))).toContain(`${Math.floor(minutes / 60)} uur ${minutes % 60} min, ${metres} m omhoog`);
    const [before, key] = [await PlannedSessionsRepo.getAll(), await horizonKey()];
    // The road a screen can draw before you agree is the one you get.
    const plain = (list: readonly PlannedHike[]) => list.map(({ id: _id, ...h }) => { void _id; return h; });
    expect(plain(plan.road ?? [])).toEqual(plain(await hikes()));
    for (let i = 0; i < 3; i++) await open();
    expect(await PlannedSessionsRepo.getAll()).toEqual(before);
    expect(await horizonKey()).toBe(key);
  });

  it('names a change of the climb alone and does it at once', async () => {
    await start();
    await accept(change(trek({ ...ROUTE, gainM: 3000, lossM: 3000 }), 'goal_created'));
    for (let i = 0; i < 3; i++) await open();
    const was = hikePeak(await hikes())!;
    // Less climbing with more distance: the same hours, other metres.
    const { plan, result } = await accept(change(trek({ ...ROUTE, distanceKm: 85, gainM: 1500, lossM: 1500 })));
    expect(plan.alwaysAsk).toBe(true);
    expect(plan.notes.join(' ')).toContain('andere hoogtemeters');
    expect(horizonLogWorthy(plan, result)).toBe(true);
    const now = hikePeak(await hikes())!;
    expect(now.metres).toBeLessThan(was.metres);
    const rows = await hikes();
    for (let i = 0; i < 3; i++) await open();
    expect(await hikes()).toEqual(rows);
  });

  it('says nothing for another name, and does not bring the rule to an older plan by it', async () => {
    await older();
    const plan = await computeHorizonPlan(change({ ...trek(), name: 'Andere naam' }), { prime: primePlanningRegisters });
    expect(plan.input.settings?.trekRoute).toBeUndefined();
    expect(plan.notes.join(' ')).not.toContain('Je tochten groeien');
  });

  it('after a no only another route brings it, not another day', async () => {
    await older();
    await MetaRepo.set('adviceResponses', { 'trek-route:goal-trek': { response: 'declined' } });
    const later = await computeHorizonPlan(change(trek(ROUTE, addDays(TREK, 7))), { prime: primePlanningRegisters });
    expect(later.input.settings?.trekRoute).toBeUndefined();
    for (const details of [{ ...ROUTE, packKg: 13 }, { ...ROUTE, shelter: 'tent' as const }]) {
      expect((await computeHorizonPlan(change(trek(details)), { prime: primePlanningRegisters })).input.settings?.trekRoute).toBeUndefined();
    }
    const other = await computeHorizonPlan(change(trek({ ...ROUTE, gainM: 1500 })), { prime: primePlanningRegisters });
    expect(other.input.settings?.trekRoute).toBe('agreed');
  });
});

describe('a plan that already runs', () => {
  it('keeps its hikes until you agree, and is offered it once', async () => {
    await older(trek({ ...ROUTE, days: 3, distanceKm: 30, gainM: 900, lossM: 900 }));
    expect(hikePeak(await hikes())).toEqual({ minutes: 300, metres: 1000, kg: 11 });
    const [offer] = await offers();
    expect(offer).toMatchObject({ id: 'trek-route:goal-trek', planUpdate: 'route' });
    expect((await offers(['trek-route:goal-trek']))[0]?.planUpdate).not.toBe('route');

    const f = await facts();
    const { plan } = await accept({ ...planUpdateProposal('route', f), trigger: 'availability_changed', ...planUpdateChange('route', f) });
    expect(plan.notes).toContain('In je plan van nu is dat 5 uur, 1.000 m omhoog en 11 kg in je rugzak.');
    // The pack ladder peaks above what you filled in, and the sheet says so.
    expect(plan.notes).toContain('In de zwaarste weken draag je 1 kg meer dan de 10 kg van je tocht.');
    expect(plan.alwaysAsk).toBe(true);
    for (let i = 0; i < 3; i++) await open();
    expect(hikePeak(await hikes())).toEqual({ minutes: 200, metres: 300, kg: 11 });
    expect(await offers()).toEqual([]);
  });

  it('is not asked while the climb or the descent is empty', async () => {
    await older(trek({ days: 5, distanceKm: 60 }));
    expect((await offers()).filter((o) => o.planUpdate === 'route')).toEqual([]);
  });

  it('is not asked when the route changes nothing', async () => {
    const goal = trek({ ...ROUTE, days: 5, distanceKm: 100, gainM: 5000, lossM: 5000 });
    expect(trekDemandOf(goal)!.hike).toEqual({ minutes: 360, metres: 1000, days: 5 });
    await older(goal);
    // With a no to the smaller weekends nothing can grow above the written plan.
    expect((await offers(['weekend-step:goal-trek'])).filter((o) => o.planUpdate === 'route')).toEqual([]);
  });

  it('comes with the offer to count back from a trek, in one question', async () => {
    await older();
    await SettingsRepo.set({ trekPhases: undefined });
    for (let i = 0; i < 3; i++) await open();
    const [offer] = await offers();
    expect(offer.planUpdate).toBe('trek');
    const f = await facts();
    const { plan } = await accept({ ...planUpdateProposal('trek', f), trigger: 'availability_changed', ...planUpdateChange('trek', f) });
    expect(plan.notes.some((n) => n.startsWith('Een dag van Tocht'))).toBe(true);
    for (let i = 0; i < 3; i++) await open();
    expect((await offers()).filter((o) => o.planUpdate === 'route' || o.planUpdate === 'weekend')).toEqual([]);
  });

  it('gives a beginner the same small steps, to a lower end', async () => {
    const end = async (details: Details) => {
      await wipeAllData();
      await runBootMigrations({ build: 'test-route' });
      await start({ beginner: true });
      await accept({ ...change(trek(details), 'goal_created'), settings: { calmStart: START, calmLadder: 'gentle' } });
      for (let i = 0; i < 3; i++) await open();
      return hikes();
    };
    const hard = await end({ ...ROUTE, days: 20, distanceKm: 400, gainM: 20000, lossM: 20000 });
    const easy = await end({ ...ROUTE, days: 3, distanceKm: 18, gainM: 450, lossM: 450 });
    expect(hikePeak(easy)!.metres).toBe(150);
    expect(hikePeak(easy)!.minutes).toBeLessThan(hikePeak(hard)!.minutes);
    easy.forEach((h, i) => expect(h.minutes).toBeLessThanOrEqual(hard[i].minutes));
  });

  it('starts from a long hike in your log', async () => {
    const goal = trek({ ...ROUTE, days: 10, distanceKm: 200, gainM: 10000, lossM: 10000 }, addDays(START, 7 * 5 - 2));
    const log = { id: 'log-1', templateId: 'tpl_mountain_hike', type: 'hiking', sport: 'hiking', completedDate: addDays(START, -5), durationMinutes: 270, completionStatus: 'full', createdAt: NOW, updatedAt: NOW } as unknown as SessionLog;
    await SessionLogsRepo.put(log);
    await start();
    await accept(change(goal, 'goal_created'));
    for (let i = 0; i < 3; i++) await open();
    expect(hikePeak(await hikes())!.minutes).toBeGreaterThan(300);
  });
});

describe('two treks', () => {
  const hard = trek({ ...ROUTE, days: 10, distanceKm: 200, gainM: 10000, lossM: 10000, packKg: 14 }, addDays(START, 7 * 14 - 2));
  const small = (weeks: number, more: Partial<TrainingGoal> = {}): TrainingGoal => ({
    ...trek({ days: 1, distanceKm: 10, gainM: 300, lossM: 300 }, addDays(START, 7 * weeks - 2), 'day_hike'), id: 'goal-small', name: 'Dagje', order: 2, ...more,
  } as TrainingGoal);
  const agreed = { trekPhases: 'agreed' } as const;

  it('the hikes before the first one still fit the first one', () => {
    const voortop = [{ ...hard, priority: 'voortop' } as TrainingGoal, small(20, { priority: 'voortop' })];
    const both = routeTrek(voortop, [], agreed)!;
    expect(both).toMatchObject({ goal: { id: 'goal-trek' }, hike: trekDemandOf(hard)!.hike, packKg: 14 });
    expect(both.ids.sort()).toEqual(['goal-small', 'goal-trek']);
    // A later trek asks nothing of the hikes before the one the phases count back from.
    expect(routeTrek([voortop[0], small(10, { priority: 'top' })], [], agreed)).toMatchObject({ ids: ['goal-small'], hike: { days: 1 } });
    expect(routeTrek([{ ...voortop[0], priority: 'verkenning', priorityChosen: true } as TrainingGoal, voortop[1]], [], agreed)!.ids).toEqual(['goal-small']);
  });

  it('an empty field of one of them is not zero', () => {
    const voortop = { ...hard, priority: 'voortop' } as TrainingGoal;
    const bare = { ...trek({ days: 10 }, hard.targetDate), priority: 'voortop' } as TrainingGoal;
    expect(routeTrek([bare, small(20, { priority: 'voortop' })], [], agreed)).toBeUndefined();
    const timed = { ...trek({ days: 1, distanceKm: 20, expectedMinutes: 480 }, addDays(START, 7 * 10 - 2), 'day_hike'), id: 'goal-timed', priority: 'voortop' } as TrainingGoal;
    expect(routeTrek([voortop, timed], [], agreed)!.hike.metres).toBeUndefined();
    // On the same day the order of adding does not matter.
    const same = small(14, { priority: 'voortop' });
    for (const goals of [[voortop, same], [same, voortop]]) expect(routeTrek(goals, [], agreed)!.hike).toEqual(trekDemandOf(hard)!.hike);
  });

  for (const [name, trigger, patch] of [
    ['closed', 'goal_closed', { status: 'completed' }], ['archived', 'goal_removed', { status: 'archived', targetDate: undefined }], ['paused', 'goal_paused', { status: 'paused', targetDate: undefined }],
  ] as const) {
    it(`says what the hikes toward the next one become when the first is ${name}`, async () => {
      const label = { priority: 'voortop', priorityChosen: true } as const;
      const first = { ...trek({ ...ROUTE, days: 3, distanceKm: 27, gainM: 1500, lossM: 1500, packKg: 14 }, addDays(START, 7 * 6 - 2)), id: 'goal-first', name: 'Eerste', ...label } as TrainingGoal;
      const next = { ...trek({ ...ROUTE, days: 3, distanceKm: 30, gainM: 900, lossM: 900, packKg: 8 }, addDays(START, 7 * 15 - 2)), ...label } as TrainingGoal;
      await start();
      for (const goal of [first, next]) {
        await accept(change(goal, 'goal_created'));
        for (let i = 0; i < 3; i++) await open();
      }
      vi.setSystemTime(new Date(`${addDays(START, 47)}T08:00:00`));
      for (let i = 0; i < 3; i++) await open();
      const ahead = async () => (await hikes()).filter((h) => h.date >= addDays(START, 47)).map(({ id: _id, ...h }) => h);
      const was = await ahead();
      const { plan } = await accept({ title: 'D', why: 'D', explanation: 'D', trigger, goals: [{ ...first, ...patch } as TrainingGoal] });
      for (let i = 0; i < 3; i++) await open();
      const now = await ahead();
      expect(now).not.toEqual(was);
      const peak = hikePeak(now as PlannedHike[])!;
      expect(plan.notes.join(' ')).toContain(`${peak.metres} m omhoog en ${peak.kg} kg in je rugzak`);
      expect([plan.alwaysAsk, plan.hikesChange]).toEqual([true, true]);
    });
  }

  for (const [name, next] of [
    ['no other goal', undefined], ['a race', 'race'], ['a trek without a route', 'bare'],
  ] as const) {
    it(`asks before the written hikes come back when the trek is closed with ${name} ahead`, async () => {
      const label = { priority: 'voortop', priorityChosen: true } as const;
      const other = next === 'race'
        ? { ...buildGoalDraft({ id: 'goal-next', tile: 'run_race', name: 'Loop', date: addDays(START, 7 * 15 - 1), details: { variant: '10k' }, priority: 'voortop', now: NOW, order: 2 } as Parameters<typeof buildGoalDraft>[0]), ...label }
        : { ...trek({ days: 5 }, addDays(START, 7 * 15 - 2)), id: 'goal-next', name: 'Later', order: 2, ...label };
      await start({ goal: 'trek', goalDate: addDays(START, 40) });
      // The trek of the start is the main goal; its route is filled in later.
      const [own] = await TrainingGoalsRepo.getAll();
      const { details, requirements } = trek({ ...ROUTE, days: 3, distanceKm: 30, gainM: 900, lossM: 900, packKg: 8 });
      const first = { ...own, details, requirements } as TrainingGoal;
      await SettingsRepo.set({ afterMainGoal: 'maintain' });
      for (const goal of [first, ...(next ? [other as TrainingGoal] : [])]) {
        await accept(change(goal));
        for (let i = 0; i < 3; i++) await open();
      }
      vi.setSystemTime(new Date(`${addDays(START, 47)}T08:00:00`));
      for (let i = 0; i < 3; i++) await open();
      const ahead = async () => (await hikes()).filter((h) => h.date >= addDays(START, 47)).map(({ id: _id, ...h }) => h);
      const was = await ahead();
      const { plan } = await accept({ title: 'D', why: 'D', explanation: 'D', trigger: 'goal_closed', goals: [{ ...first, status: 'completed' } as TrainingGoal] });
      for (let i = 0; i < 3; i++) await open();
      const now = await ahead();
      expect(now).not.toEqual(was);
      const peak = hikePeak(now as PlannedHike[])!;
      expect(plan.hikesChange).toBe(true);
      expect(plan.notes.join(' ')).toContain(`${peak.metres.toLocaleString('nl-NL')} m omhoog en ${peak.kg} kg in je rugzak`);
    });
  }

  it('says what the hikes become when you agree to the next trek while the first is over but open', async () => {
    const label = { priority: 'voortop', priorityChosen: true } as const;
    const first = { ...trek({ ...ROUTE, days: 3, distanceKm: 60, gainM: 3000, lossM: 3000, packKg: 14 }, addDays(START, 7 * 6 - 2)), id: 'goal-first', name: 'Eerste', priority: 'top', priorityChosen: true } as TrainingGoal;
    const next = { ...trek({ ...ROUTE, days: 3, distanceKm: 30, gainM: 900, lossM: 900, packKg: 8 }, addDays(START, 7 * 16 - 2)), ...label } as TrainingGoal;
    await start();
    for (const goal of [first, next]) {
      await accept(change(goal, 'goal_created'));
      for (let i = 0; i < 3; i++) await open();
    }
    const today = addDays(START, 50);
    vi.setSystemTime(new Date(`${today}T08:00:00`));
    for (let i = 0; i < 3; i++) await open();
    const f = { ...(await facts()), today };
    const { plan } = await accept({ ...planUpdateProposal('nextTrek', f), trigger: 'availability_changed', ...planUpdateChange('nextTrek', f) });
    for (let i = 0; i < 3; i++) await open();
    expect((await ProgramsRepo.getAll())[0].trekDay).toEqual(trekDemandOf(next)!.hike);
    const peak = hikePeak((await hikes()).filter((h) => h.date >= today))!;
    expect(plan.hikesChange).toBe(true);
    expect(plan.notes.join(' ')).toContain(`${peak.metres} m omhoog en ${peak.kg} kg in je rugzak`);
  });

  it('says so when a later trek without a route takes over', async () => {
    const label = { priority: 'voortop', priorityChosen: true } as const;
    await start();
    await accept(change({ ...trek({ ...ROUTE, days: 3, distanceKm: 30, gainM: 900, lossM: 900, packKg: 8 }, hard.targetDate), ...label } as TrainingGoal, 'goal_created'));
    for (let i = 0; i < 3; i++) await open();
    const { plan } = await accept(change({ ...trek({ days: 5 }, TREK), id: 'goal-bare', name: 'Later', ...label } as TrainingGoal, 'goal_created'));
    for (let i = 0; i < 3; i++) await open();
    const peak = hikePeak(await hikes())!;
    expect(peak.metres).toBeGreaterThan(300);
    expect(plan.notes.join(' ')).toContain(`${peak.metres} m omhoog en ${peak.kg} kg in je rugzak`);
  });

  it('a no stands when the trek it was given to is closed', async () => {
    const easy = { ...ROUTE, days: 3, distanceKm: 30, gainM: 900, lossM: 900 };
    await older(trek(easy));
    expect((await offers())[0]?.planUpdate).toBe('route');
    const closed = { ...trek(easy, addDays(START, -30)), id: 'goal-old', status: 'completed' } as TrainingGoal;
    await TrainingGoalsRepo.put(closed);
    expect((await offers(['trek-route:goal-old'])).filter((o) => o.planUpdate === 'route')).toEqual([]);
  });

  it('keep the weekends of two days, and name the hard one', async () => {
    await start();
    await accept(change({ ...hard, priority: 'voortop', priorityChosen: true } as TrainingGoal, 'goal_created'));
    for (let i = 0; i < 3; i++) await open();
    const { plan } = await accept(change(small(20, { priority: 'voortop', priorityChosen: true }), 'goal_created'));
    for (let i = 0; i < 3; i++) await open();
    expect((await hikes()).some((h) => h.first)).toBe(true);
    expect(hikePeak(await hikes())!.kg).toBeGreaterThan(5);
    expect(plan.notes.join(' ')).not.toContain('geen weekenden met twee wandeldagen');
    expect((await ProgramsRepo.getAll())[0].trekDay).toEqual(trekDemandOf(hard)!.hike);
    const plain = (all: PlannedHike[] = []) => all.map(({ id: _id, ...h }) => h);
    expect(plain(plan.road)).toEqual(plain(await hikes()));
  });
});

describe('a beginner start with a short trek and a far race', () => {
  // The route asks 95 minutes; without your Akkoord on it the hikes grow on, and so does the longest training.
  const flat: Details = { days: 3, distanceKm: 18, gainM: 100, lossM: 100 };
  const WEEKS = 26;
  const tocht = (days = 5) => trek(flat, addDays(START, 7 * (WEEKS + 2) + days));
  const race = buildGoalDraft({ id: 'goal-race', tile: 'run_race', name: 'Loop', date: addDays(START, 7 * WEEKS - 1), details: { distanceKm: 42.2 }, priority: 'top', now: NOW, order: 2 } as Parameters<typeof buildGoalDraft>[0]);
  const SAYS_95 = 'Je langste training voor je wedstrijd is ongeveer 95 minuten';

  /** What the lines say, against the plan that stands after Akkoord. */
  async function holds(said: string[], agreed: boolean) {
    for (let i = 0; i < 3; i++) await open();
    expect((await SettingsRepo.get()).trekRoute).toBe(agreed ? 'agreed' : undefined);
    const longest = Math.max(...(await hikes()).map((h) => h.minutes));
    if (agreed) expect(longest).toBe(95);
    else expect(longest).toBeGreaterThan(180);
    expect(said.join(' ').includes(SAYS_95)).toBe(agreed);
  }
  const decline = () => MetaRepo.set('adviceResponses', { 'trek-route:goal-trek': { response: 'declined', respondedAt: NOW } });
  /** As Ascend asks it, for a goal that is new or changed. */
  async function goalWithStart(goal: TrainingGoal, no: string[] = []) {
    const f = await facts();
    const calm = beginnerStart({ ...f, goals: [...f.goals.filter((g) => g.id !== goal.id), goal], route: { changed: [goal], stored: f.goals, declined: (id) => no.includes(id) } });
    await accept({ ...change(goal, f.goals.some((g) => g.id === goal.id) ? 'goal_changed' : 'goal_created'), settings: calm.settings });
    return calm.lines;
  }

  for (const agreed of [false, true]) it(`the offer on Vandaag names the plan it makes, route ${agreed ? 'agreed' : 'not agreed'}`, async () => {
    await older(tocht());
    await accept(change(race, 'goal_created'));
    await SettingsRepo.set({ trekRoute: agreed ? 'agreed' : undefined });
    for (let i = 0; i < 3; i++) await open();
    const said = planUpdateProposal('start', await facts()).notes;
    await accept({ title: 'S', why: 'S', explanation: 'S', trigger: 'availability_changed', ...planUpdateChange('start', await facts()) });
    await holds(said, agreed);
  });

  it('a new race beside a trek does not bring the route', async () => {
    await older(tocht());
    await holds(await goalWithStart(race), false);
  });

  it('a new trek beside a race brings it', async () => {
    await start();
    await accept(change(race, 'goal_created'));
    await holds(await goalWithStart(tocht()), true);
  });

  it('after "Liever niet" another day of the trek does not bring it', async () => {
    await older(tocht());
    await accept(change(race, 'goal_created'));
    await decline();
    await holds(await goalWithStart(tocht(6), ['trek-route:goal-trek']), false);
  });

  it('nor does a first plan toward goals that were already there', async () => {
    await start();
    await accept(change(tocht(), 'goal_created'));
    await accept(change(race, 'goal_created'));
    await SettingsRepo.set({ trekRoute: undefined });
    await Promise.all((await PlannedSessionsRepo.getAll()).map((s) => PlannedSessionsRepo.delete(s.id)));
    await Promise.all((await ProgramsRepo.getAll()).map((p) => ProgramsRepo.delete(p.id)));
    const { program: _none, ...f } = await facts();
    const first = buildFirstPlan({ ...defaultAnswers('race'), beginner: true, daysPerWeek: 6, allowedDays: [1, 2, 3, 4, 5, 6, 7] }, f.templates, START, NOW, { kind: 'race' }, { logs: [] });
    const setup = withBeginnerStart(first, f);
    await accept({
      title: 'T', why: 'T', explanation: 'T', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings: startSettingsPatch(setup),
      firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
    });
    await holds(setup.lines, false);
  });
});

it('drops a damaged Akkoord from a back-up', () => {
  const skipped = { n: 0 };
  const [bad, good]: Record<string, unknown>[] = [{ trekRoute: 'yes' }, { trekRoute: 'agreed' }];
  cleanPlanningSettings(bad, skipped);
  cleanPlanningSettings(good, skipped);
  expect([bad, good, skipped.n]).toEqual([{}, { trekRoute: 'agreed' }, 1]);
});
