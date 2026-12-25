import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import type { RecentPlanChange } from '../../models/planChange';
import type { SessionLog } from '../../models/training';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { reshapeStrength } from '../../engine/goals/directionStrength';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { planUpdateAdvice, planUpdateChange, planUpdateProposal } from '../../engine/planning/planUpdateOffer';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { raceBlocks } from '../../engine/running/raceBlock';
import { raceLeadInAdvice } from '../../engine/running/raceLeadInOffer';
import { parseWeekShape } from '../../engine/history/sports';
import { threeRunCost } from '../../engine/week/weekShape';
import { plannerAdviceNow } from '../../state/plannerAdviceNow';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, daysBetween, isoWeekday, mondayOfWeek, todayISO, weekdayLongNL } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';

// A third run in a week of four trainings, for a race of 10 km or longer. Made-up profile and dates.

const TODAY = '2027-01-04';
const RACE = addDays(TODAY, 7 * 14 - 1);
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function open(times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}
async function apply(input: Partial<HorizonChangeInput>) {
  const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', ...input } as HorizonChangeInput);
  const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  expect(result.status).toBe('applied');
  await open(2);
  return { plan, result };
}
/** Without an answer to what you run, the plan is the one from before the third run. */
async function start(more: Partial<StartAnswers> = {}) {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, daysPerWeek: 4, beginner: false, ...more }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  await apply({
    program: setup.program, goals: setup.goals, settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  });
  return setup;
}
const facts = async () => ({
  settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), milestones: await GoalMilestonesRepo.getAll(), logs: await SessionLogsRepo.getAll(),
  templates: await SessionTemplatesRepo.getAll(), program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), strategies: await StrengthProgramStrategiesRepo.getAll(), today: todayISO(),
});
const offer = async (responded: (id: string) => boolean = () => false) => planUpdateAdvice({ ...(await facts()), responded }).find((a) => a.planUpdate === 'run');
const accept = async () => {
  const now = await facts();
  return apply({ ...planUpdateProposal('run', now), trigger: 'availability_changed', ...planUpdateChange('run', now) });
};
async function rows() {
  const { templates, program, planned: sessions } = await facts();
  const byId = new Map(templates.map((t) => [t.id, t]));
  return sessions.filter((s) => s.status !== 'skipped' && byId.get(s.templateId)?.type !== 'recovery')
    .map((s) => ({ date: s.scheduledDate, id: s.templateId, strength: byId.get(s.templateId)!.type === 'strength', minutes: plannedMinutesOf(s, byId.get(s.templateId)!, program), lock: !!s.lock }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
const inWeek = async (week: number) => (await rows()).filter((r) => mondayOfWeek(r.date) === addDays(TODAY, 7 * (week - 1)));
const count = (list: { strength: boolean }[]) => [list.filter((r) => !r.strength).length, list.filter((r) => r.strength).length];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('a new plan of four days', () => {
  for (const race of ['10k', 'half', 'full'] as const) {
    it(`${race}: three runs and strength once for the whole body, and nothing left to offer`, async () => {
      const setup = await start({ race, running: 'hour' });
      expect(setup.lines.some((l) => l.startsWith('Drie loopjes per week voor je wedstrijd'))).toBe(true);
      for (const week of [2, 3, 6, 9]) expect(count(await inWeek(week)), `week ${week}`).toEqual([3, 1]);
      expect((await inWeek(2)).find((r) => r.strength)?.id).toBe('tpl_full_body');
      expect(await offer()).toBeUndefined();
    }, 30_000);
  }

  it('5 km, the ladder and five days keep strength twice', async () => {
    const shape = async (more: Partial<StartAnswers>) => {
      const { settings } = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, daysPerWeek: 4, beginner: false, running: 'hour', ...more }, await SessionTemplatesRepo.getAll(), TODAY);
      return Object.keys(settings.weekShape.days).filter((id) => /upper|lower|full_body/.test(id)).length;
    };
    expect(await shape({})).toBe(1);
    expect(await shape({ race: '5k' })).toBe(2);
    expect(await shape({ running: 'none' })).toBe(2);
    expect(await shape({ beginner: true, running: undefined })).toBe(2);
    expect(await shape({ daysPerWeek: 5 })).toBe(2);
    expect(await shape({ daysPerWeek: 3 })).toBe(1);
    const { settings } = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: RACE, daysPerWeek: 3, beginner: false, running: 'hour' }, await SessionTemplatesRepo.getAll(), TODAY);
    expect(Object.keys(settings.weekShape.days)).toContain('tpl_lower_a');
  });
});

describe('a plan that runs', () => {
  it('stays as it is until Akkoord, then holds three runs, and undo brings it back', async () => {
    await start();
    await open(2);
    const was = await rows();
    expect(count(await inWeek(3))).toEqual([2, 2]);
    expect(await offer()).toMatchObject({ planUpdate: 'run' });

    const { plan, result } = await accept();
    // The sheet names what goes and what comes, and never a run on the day of the strength training.
    const names = plan.proposal.changes.map((c) => [c.action, c.newSessionDraft?.templateId]);
    // The leg day only becomes another training. It keeps its day, or gets it back where a tempo run no longer stands beside it.
    const turned = plan.proposal.changes.filter((c) => c.action === 'move' && c.templateId === 'tpl_full_body');
    expect(turned.length).toBe(names.filter(([a]) => a === 'add').length);
    expect(turned.every((c) => c.fromDate === c.toDate || isoWeekday(c.toDate!) === 3)).toBe(true);
    expect(names.filter(([a]) => a === 'remove').length).toBe(names.filter(([a]) => a === 'add').length);
    expect(plan.notes).toContain('Vanaf de week van 11 januari loop je ook op vrijdag: een stevige loop met heuvels.');
    expect(plan.notes).toContain('Welk loopje het is en op welke dag kan per week verschillen.');
    // Week 5 has a test and week 6 a tempo run: no hills there, but an easy run with strides.
    for (const week of [5, 6]) {
      const ids = (await inWeek(week)).map((r) => r.id);
      expect(ids, `week ${week}`).toContain('tpl_strides_run');
      expect(ids.some((id) => /hill/.test(id)), `week ${week}`).toBe(false);
    }
    expect(await inWeek(1)).toEqual(was.filter((r) => mondayOfWeek(r.date) === TODAY));
    for (const week of [2, 3, 6, 9]) expect(count(await inWeek(week)), `week ${week}`).toEqual([3, 1]);
    // The new run is short at first and never fixed in place, so the build-up still shapes it.
    const second = (await inWeek(2)).find((r) => isoWeekday(r.date) === 5)!;
    expect(second.minutes).toBeLessThanOrEqual(30);
    expect((await rows()).every((r) => !r.lock)).toBe(true);
    expect((await StrengthProgramStrategiesRepo.getAll())[0]).toMatchObject({ sessionsPerWeek: 1, sessionTemplateIds: ['tpl_full_body'], splitType: 'full_body' });
    const now = await rows();
    await open(3);
    expect(await rows()).toEqual(now);
    expect(await offer()).toBeUndefined();

    if (!('before' in result)) throw new Error(result.status);
    await undoPlanChangeNow({
      id: 'u', trigger: 'availability_changed', title: 'Test', lines: [], why: '', before: result.before, addedIds: result.addedIds,
      settingsBefore: result.restore.settings, strategiesBefore: result.restore.strategies, createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    await open(3);
    expect(await rows()).toEqual(was);
    expect((await StrengthProgramStrategiesRepo.getAll())[0]).toMatchObject({ sessionsPerWeek: 2, sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'] });
  }, 30_000);

  it('keeps the strength training you fixed yourself, and one you did', async () => {
    await start();
    const upper = (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === 'tpl_upper_a').sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    const mine = upper.find((s) => mondayOfWeek(s.scheduledDate) === addDays(TODAY, 14))!;
    await PlannedSessionsRepo.put({ ...mine, lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    await accept();
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === mine.id)).toMatchObject({ templateId: 'tpl_upper_a', scheduledDate: mine.scheduledDate });
    expect(count(await inWeek(4))).toEqual([3, 1]);
  }, 30_000);

  it('a leg day you fixed yourself keeps its whole week as it is', async () => {
    await start();
    const legs = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_lower_a' && mondayOfWeek(s.scheduledDate) === addDays(TODAY, 14))!;
    await PlannedSessionsRepo.put({ ...legs, lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    const was = await inWeek(3);
    const { plan } = await accept();
    expect(await inWeek(3)).toEqual(was);
    expect(plan.notes).toContain('Tot je wedstrijd blijft één week zoals hij is.');
  }, 30_000);

  it('leaves the week of another race alone, and the one after it', async () => {
    await start();
    const goal = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...goal, id: 'other', targetDate: addDays(TODAY, 7 * 5 - 1) } as TrainingGoal);
    await open(3);
    const was = [await inWeek(5), await inWeek(6)];
    await accept();
    expect([await inWeek(5), await inWeek(6)]).toEqual(was);
    expect(count(await inWeek(8))).toEqual([3, 1]);
  }, 30_000);

  it('names the first week that really changes, and starts short there', async () => {
    await start();
    await SettingsRepo.set({ leavePeriods: [{ id: 'l', kind: 'no_training', startDate: addDays(TODAY, 7), endDate: addDays(TODAY, 13), createdAt: TODAY, updatedAt: TODAY } as never] });
    await open(2);
    const change = planUpdateChange('run', await facts());
    const runs = (change.startItems ?? []).filter((i) => i.action === 'add');
    // The week after the holiday took over its runs and has three already.
    expect(runs.at(0)?.newSessionDraft?.scheduledDate).toBe(addDays(TODAY, 21 + 4));
    expect(runs.slice(0, 3).map((i) => i.plannedMinutes)).toEqual([30, 30, undefined]);
    expect((await accept()).plan.notes).toContain('Vanaf de week van 25 januari loop je ook op vrijdag: een stevige loop met heuvels.');
  }, 30_000);

  it('leaves a week with three runs already alone', async () => {
    await start();
    await PlannedSessionsRepo.put({ id: 'extra', templateId: 'tpl_recovery_run', scheduledDate: addDays(TODAY, 14 + 4), weekStartDate: addDays(TODAY, 14), status: 'planned', order: 9, lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    const was = await inWeek(3);
    const { plan } = await accept();
    expect(await inWeek(3)).toEqual(was);
    expect(plan.notes.some((n) => n.startsWith('Tot je wedstrijd'))).toBe(false);
  }, 30_000);

  it('a period without a gym is no reason not to run', async () => {
    await start();
    const base = await facts();
    const items = (settings: object) => { const c = planUpdateChange('run', { ...base, settings: { ...base.settings, ...settings } }); return 'startItems' in c ? c.startItems?.length : 0; };
    expect(items({ leavePeriods: [{ id: 'l', kind: 'no_gym', startDate: addDays(TODAY, 7), endDate: addDays(TODAY, 27), createdAt: TODAY, updatedAt: TODAY }] })).toBe(items({}));
  }, 30_000);

  it('asks once per race, and says nothing where it does not fit', async () => {
    await start();
    const id = (await offer())!.id;
    expect(await offer((x) => x === id)).toBeUndefined();
    const goal = (await TrainingGoalsRepo.getAll())[0];
    const base = await facts();
    const asks = (over: Partial<typeof base>) => planUpdateAdvice({ ...base, ...over, responded: () => false }).some((a) => a.planUpdate === 'run');
    expect(asks({})).toBe(true);
    // Too close to the race.
    expect(asks({ goals: [{ ...goal, targetDate: addDays(TODAY, 41) }] })).toBe(false);
    // Somebody who also wants to get stronger.
    expect(asks({ goals: [goal, { ...goal, id: 's', kind: 'stronger', requirements: [], targetDate: undefined } as TrainingGoal] })).toBe(false);
    // 5 km.
    expect(asks({ goals: [{ ...goal, details: { ...goal.details, distanceKm: 5, variant: '5k' }, requirements: goal.requirements.map((r) => ({ ...r, target: { amount: 5, unit: 'km' as const } })) }] })).toBe(false);
    // A number of runs you fixed yourself, a strength block of your own, and an illness.
    expect(asks({ settings: { ...base.settings, sportFrequency: { running: 2 } } })).toBe(false);
    expect(asks({ strategies: base.strategies.map((s) => ({ ...s, sessionTemplateIds: ['tpl_own'] })) })).toBe(false);
    expect(asks({ settings: { ...base.settings, illnessEpisodes: [{ id: 'i', kind: 'below_neck', startDate: TODAY } as never] } })).toBe(false);
  }, 30_000);

  it('says nothing on the ladder of walking and jogging', async () => {
    await start({ beginner: true });
    expect(await offer()).toBeUndefined();
  }, 30_000);

  it('moves the easy run where only its day fits the new one', async () => {
    await start({ allowedDays: [1, 3, 5, 7] });
    const { plan } = await accept();
    expect(plan.notes).toEqual(expect.arrayContaining(['Vanaf de week van 11 januari loop je ook op vrijdag: een stevige loop met heuvels.', 'Je rustige loop gaat naar maandag.']));
    expect((await inWeek(2)).map((r) => [isoWeekday(r.date), r.id])).toEqual([[1, 'tpl_easy_run'], [3, 'tpl_full_body'], [5, expect.stringMatching(/hill/)], [7, 'tpl_long_run']]);
    const now = await rows();
    await open(3);
    expect(await rows()).toEqual(now);
  }, 30_000);

  // With four days a week with a test run has no room for the new run, and the proposal says so.
  it.each([[[1, 2, 3, 4, 5, 6, 7], 0], [[1, 3, 5, 7], 2]])('lived day by day up to the race on days %j: legs and a hard run never share a day, and no new question', async (allowedDays, same) => {
    await start({ allowedDays });
    const { notes } = (await accept()).plan;
    expect(notes.filter((n) => n.startsWith('Tot je wedstrijd'))).toEqual(same > 0 ? [`Tot je wedstrijd blijven ${same} weken zoals ze zijn.`] : []);
    let asBefore = 0;
    for (let day = TODAY; day < RACE; day = addDays(day, 1)) {
      at(day);
      await open();
      if (isoWeekday(day) === 1) expect(await offer(), day).toBeUndefined();
      for (const s of (await PlannedSessionsRepo.getAll()).filter((x) => x.scheduledDate === day && x.status !== 'skipped')) {
        const t = (await SessionTemplatesRepo.getAll()).find((x) => x.id === s.templateId)!;
        if (t.type === 'recovery') continue;
        await SessionLogsRepo.put({ id: `l${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: t.type, completedDate: day, completedAt: `${day}T10:00:00.000Z`, variant: 'full', durationMinutes: plannedMinutesOf(s, t, (await ProgramsRepo.getAll())[0]), rpe: 4 } as unknown as SessionLog);
      }
    }
    const logs = await SessionLogsRepo.getAll();
    for (let week = 2; week < 14; week++) {
      const done = logs.filter((l) => mondayOfWeek(l.completedDate) === addDays(TODAY, 7 * (week - 1)));
      expect(done, `week ${week}`).toHaveLength(4);
      if (done.filter((l) => l.type === 'strength').length === 2) asBefore++;
      const legs = done.find((l) => l.templateId === 'tpl_lower_a' || l.templateId === 'tpl_full_body')!.completedDate;
      const hard = done.filter((l) => /hill|interval|tempo|test/.test(l.templateId)).map((l) => l.completedDate);
      expect(hard, `week ${week}`).not.toContain(legs);
    }
    expect(asBefore).toBe(same);
  }, 60_000);
});

/** Every day opened, with what stands on it logged. Gives the days on which `on` said something. */
async function live(from: string, until: string, on: (day: string) => Promise<unknown>) {
  for (let day = from; day <= until; day = addDays(day, 1)) {
    at(day);
    await open();
    await on(day);
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    for (const s of (await PlannedSessionsRepo.getAll()).filter((x) => x.scheduledDate === day && x.status !== 'skipped')) {
      const t = templates.get(s.templateId)!;
      if (t.type !== 'recovery') await SessionLogsRepo.put({ id: `l${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: t.type, completedDate: day, completedAt: `${day}T10:00:00.000Z`, variant: 'full', durationMinutes: 45, rpe: 5, source: 'manual' } as SessionLog);
    }
  }
}
const days = async (responded: Set<string>) => planUpdateAdvice({ ...(await facts()), responded: (id) => responded.has(id) }).filter((a) => a.planUpdate === 'run' || a.planUpdate === 'strength');

describe('Liever niet', () => {
  it('keeps two strength trainings and two runs up to the race and after it, and never asks again', async () => {
    await start();
    await open(2);
    const no = new Set([(await days(new Set()))[0].id]);
    await live(TODAY, addDays(RACE, 28), async (day) => expect(await days(no), day).toEqual([]));
    const logs = await SessionLogsRepo.getAll();
    for (const week of [2, 3, 4, 6, 7, 9, 10]) expect(count(logs.filter((l) => mondayOfWeek(l.completedDate) === addDays(TODAY, 7 * (week - 1))).map((l) => ({ strength: l.type === 'strength' }))), `week ${week}`).toEqual([2, 2]);
    expect(logs.some((l) => l.templateId === 'tpl_full_body' || l.templateId === 'tpl_hill_intervals')).toBe(false);
  }, 90_000);
});

describe('after the race', () => {
  const back = async () => {
    const now = await facts();
    return apply({ ...planUpdateProposal('strength', now), trigger: 'availability_changed', ...planUpdateChange('strength', now) });
  };

  it.each([['a new plan', true], ['a plan that got the third run later', false]])('%s: asks once the week after the race is over, and gives both strength trainings back', async (_name, fresh) => {
    await start(fresh ? { running: 'hour' } : {});
    if (!fresh) await accept();
    const asked: string[] = [];
    await live(TODAY, addDays(RACE, 8), async (day) => { if ((await days(new Set())).length > 0) asked.push(day); });
    expect(asked[0]).toBe(addDays(RACE, 7));
    const was = await rows();
    const [card] = await days(new Set());
    expect(card).toMatchObject({ planUpdate: 'strength' });
    expect(await days(new Set([card.id]))).toEqual([]);

    const { plan, result } = await back();
    expect(plan.notes).toEqual(expect.arrayContaining(['Full body wordt weer Benen A (zwaar).', 'Je derde loopje, op vrijdag, vervalt.']));
    const monday = addDays(mondayOfWeek(todayISO()), 7);
    const later = (await rows()).filter((r) => r.date >= monday);
    const mondays = [...new Set(later.map((r) => mondayOfWeek(r.date)))].slice(0, 3);
    expect(mondays.length).toBeGreaterThan(0);
    for (const m of mondays) {
      const week = later.filter((r) => mondayOfWeek(r.date) === m);
      expect(count(week), m).toEqual([2, 2]);
      expect(week.filter((r) => r.strength).map((r) => r.id).sort(), m).toEqual(['tpl_lower_a', 'tpl_upper_a']);
    }
    expect((await StrengthProgramStrategiesRepo.getAll())[0]).toMatchObject({ sessionsPerWeek: 2, sessionTemplateIds: ['tpl_lower_a', 'tpl_upper_a'], splitType: 'upper_lower' });
    expect(await days(new Set())).toEqual([]);
    const now = await rows();
    await open(3);
    expect(await rows()).toEqual(now);

    if (!('before' in result)) throw new Error(result.status);
    await undoPlanChangeNow({
      id: 'u', trigger: 'availability_changed', title: 'Test', lines: [], why: '', before: result.before, addedIds: result.addedIds,
      settingsBefore: result.restore.settings, strategiesBefore: result.restore.strategies, createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    await open(3);
    expect(await rows()).toEqual(was);
  }, 90_000);

  it('asks at once when the race goes, and not while another long race is ahead', async () => {
    await start({ running: 'hour' });
    expect(await days(new Set())).toEqual([]);
    const goal = (await TrainingGoalsRepo.getAll())[0];
    const base = await facts();
    const asks = (goals: TrainingGoal[]) => planUpdateAdvice({ ...base, goals, responded: () => false }).some((a) => a.planUpdate === 'strength');
    expect(asks([])).toBe(true);
    expect(asks([{ ...goal, status: 'archived' }])).toBe(true);
    expect(asks([{ ...goal, status: 'archived' }, { ...goal, id: 'next', targetDate: addDays(RACE, 60) }])).toBe(false);
    // A shorter race of somebody who runs a lot asks for three runs too.
    expect(asks([{ ...goal, details: { ...goal.details, distanceKm: 5, variant: '5k' }, requirements: goal.requirements.map((r) => ({ ...r, target: { amount: 5, unit: 'km' as const } })) } as TrainingGoal])).toBe(false);
    // Close to the race there is no third run to offer any more, and no way back yet either.
    expect(asks([{ ...goal, targetDate: addDays(TODAY, 20) }])).toBe(false);
  }, 30_000);
});

describe('the days of the week, up to the race', () => {
  // The easy run becomes a tempo or test run in the weeks before the race, so weeks 2 and 3 alone say too little.
  const faults = (list: Awaited<ReturnType<typeof rows>>) => [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].filter((week) => {
    const own = list.filter((r) => mondayOfWeek(r.date) === addDays(TODAY, 7 * (week - 1)));
    const hard = own.filter((r) => /hill|tempo|interval|test/.test(r.id));
    const near = (id: string, bad: (days: number) => boolean) => own.some((o) => o.id === id && hard.some((h) => bad(daysBetween(o.date, h.date))));
    return new Set(own.map((r) => r.date)).size < own.length || near('tpl_full_body', (d) => d === 0 || d === 1) || near('tpl_long_run', (d) => Math.abs(d) === 1);
  });
  const EVERY = [1, 2, 3, 4, 5, 6, 7];
  it.each([
    ['a new plan', true, '10k', EVERY], ['a new plan', true, 'half', EVERY], ['a new plan', true, '10k', [1, 3, 5, 7]], ['a new plan', true, '10k', [2, 4, 5, 7]],
    ['a third run you accepted', false, '10k', EVERY], ['a third run you accepted', false, 'half', EVERY], ['a third run you accepted', false, '10k', [2, 3, 5, 7]], ['a third run you accepted', false, '10k', [1, 2, 4, 6, 7]],
  ] as const)('%s (%s, %s, days %j): one training a day, and no hard run right after the strength or beside the long run', async (_name, fresh, race, allowed) => {
    await start({ race, allowedDays: [...allowed], ...(fresh ? { running: 'hour' } : {}) });
    if (!fresh) await accept();
    expect(faults(await rows())).toEqual([]);
  }, 30_000);
});

describe('with a trek after the race', () => {
  it.each([['a new plan', true], ['a third run you accepted', false]])('%s: the question about added trainings never takes the only strength training', async (_name, fresh) => {
    await start({ allowedDays: [1, 3, 5, 7], ...(fresh ? { running: 'hour' } : {}) });
    if (!fresh) await accept();
    const trek = buildGoalDraft({ id: 'trek', now: `${TODAY}T08:00:00.000Z`, tile: 'trek', details: { shelter: 'hut', days: 5, distanceKm: 80, gainM: 4000, lossM: 4000 }, date: addDays(RACE, 84), name: '', priority: 'top', order: 1 });
    await apply({ goals: [trek] });
    const { planned } = await facts();
    const names = new Map(planned.map((s) => [s.id, s.templateId]));
    const card = await plannerAdviceNow();
    expect(card?.proposal?.changes.some((c) => c.action === 'add')).toBe(true);
    expect(card?.proposal?.changes.filter((c) => c.action === 'remove' && names.get(c.plannedSessionId ?? '') === 'tpl_full_body')).toEqual([]);
  }, 30_000);
});

describe('few days to choose from', () => {
  const crowded = (list: Awaited<ReturnType<typeof rows>>, allowed: readonly number[]) => [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((week) => {
    const own = list.filter((r) => mondayOfWeek(r.date) === addDays(TODAY, 7 * (week - 1)));
    return own.length - new Set(own.map((r) => r.date)).size + own.filter((r) => !allowed.includes(isoWeekday(r.date))).length;
  });
  it.each([[[1, 2, 3, 4]], [[2, 3, 4, 5]], [[1, 4, 5, 7]], [[1, 3, 4, 7]], [[3, 4, 5, 6]], [[2, 3, 4, 7]]])('days %j: the offer brings no double day and no training on a day you did not choose, or it does not come', async (allowedDays) => {
    await start({ allowedDays });
    const was = crowded(await rows(), allowedDays);
    if (!(await offer())) return;
    await accept();
    crowded(await rows(), allowedDays).forEach((n, i) => expect(n, `week ${i + 2}`).toBeLessThanOrEqual(was[i]));
  }, 30_000);

  it.each([[[1, 2, 3, 4]], [[2, 3, 4, 5]], [[2, 3, 4, 6]]])('days %j: an ordinary week of a new plan stays on the days you chose', async (allowedDays) => {
    await start({ running: 'hour', allowedDays });
    expect(crowded(await rows(), allowedDays).slice(0, 3)).toEqual([0, 0, 0]);
  }, 30_000);
});

describe('the way back asks at the right moment', () => {
  const asks = async (more: Partial<Awaited<ReturnType<typeof facts>>> = {}) => planUpdateAdvice({ ...(await facts()), ...more, responded: () => false }).find((a) => a.planUpdate === 'strength')?.id;

  it('not for a race that has no date yet', async () => {
    const setup = await start({ running: 'hour', goalDate: undefined });
    expect(setup.goals[0]).toMatchObject({ status: 'paused' });
    expect(count(await inWeek(2))).toEqual([3, 1]);
    expect(await asks()).toBeUndefined();
  }, 30_000);

  it.each([['a new plan', true], ['a third run you accepted', false]])('%s: one question, also when you archive the race or remove it afterwards', async (_name, fresh) => {
    await start(fresh ? { running: 'hour' } : {});
    if (!fresh) await accept();
    const [goal] = await TrainingGoalsRepo.getAll();
    at(addDays(RACE, 8));
    await open(2);
    const id = await asks();
    expect(id).toBe(`more-strength:${goal.id}`);
    const { targetDate: _date, ...undated } = goal;
    void _date;
    for (const goals of [[{ ...undated, status: 'archived' }], [{ ...goal, status: 'completed' }], []] as TrainingGoal[][]) expect(await asks({ goals })).toBe(id);
  }, 30_000);

  it.each([['a new plan', true], ['a third run you accepted', false]])('%s: with the race withdrawn early every week goes back, and the line names the day the run stood on', async (_name, fresh) => {
    await start(fresh ? { running: 'hour' } : {});
    if (!fresh) await accept();
    const [{ targetDate: _date, ...goal }] = await TrainingGoalsRepo.getAll();
    void _date;
    await TrainingGoalsRepo.put({ ...goal, status: 'archived' });
    await open(3);
    const was = await rows();
    const now = await facts();
    const { plan } = await apply({ ...planUpdateProposal('strength', now), trigger: 'availability_changed', ...planUpdateChange('strength', now) });
    const mondays = [...new Set(was.map((r) => mondayOfWeek(r.date)))].filter((m) => m > TODAY).slice(0, 8);
    for (const m of mondays) expect(count((await rows()).filter((r) => mondayOfWeek(r.date) === m)), m).toEqual([2, 2]);
    const first = was.find((r) => mondayOfWeek(r.date) === mondays[0] && /hill/.test(r.id))!;
    expect(plan.notes).toContain(`Je derde loopje, op ${weekdayLongNL(first.date)}, vervalt.`);
  }, 30_000);

  it('another run you only wish for does not hold it back', async () => {
    await start({ running: 'hour' });
    const [goal] = await TrainingGoalsRepo.getAll();
    const wish = { ...goal, id: 'wish', status: 'paused', targetDate: undefined } as TrainingGoal;
    expect(await asks({ goals: [wish] })).toBe(`more-strength:${goal.id}`);
    expect(await asks({ goals: [{ ...wish, id: goal.id }] })).toBeUndefined();
  }, 30_000);

  it.each([1, 2, 3, 4, 5] as const)('both questions come with rest day %i too, on days that are free', async (restDay) => {
    const free = async () => {
      const list = (await rows()).filter((r) => r.date >= addDays(TODAY, 7) && r.date < addDays(TODAY, 28));
      expect(new Set(list.map((r) => r.date)).size).toBe(list.length);
      expect(list.some((r) => isoWeekday(r.date) === restDay)).toBe(false);
    };
    await start();
    await SettingsRepo.set({ restDay });
    await open(3);
    expect(await offer()).toBeDefined();
    await accept();
    expect(count(await inWeek(3))).toEqual([3, 1]);
    await free();
    for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'completed' });
    const now = await facts();
    expect(await asks()).toBeDefined();
    await apply({ ...planUpdateProposal('strength', now), trigger: 'availability_changed', ...planUpdateChange('strength', now) });
    expect(count(await inWeek(3))).toEqual([2, 2]);
    await free();
  }, 30_000);

  it.each([['a new plan', true], ['a third run you accepted', false]])('%s: the hills never stand right beside the long run in an ordinary week', async (_name, fresh) => {
    await start(fresh ? { running: 'hour' } : {});
    if (!fresh) await accept();
    for (const week of [2, 3]) {
      const list = await inWeek(week);
      const hills = list.find((r) => /hill/.test(r.id))!;
      expect(daysBetween(hills.date, list.find((r) => r.id === 'tpl_long_run')!.date), `week ${week}`).toBeGreaterThan(1);
    }
    const { settings } = await facts();
    expect(threeRunCost(await SessionTemplatesRepo.getAll(), settings.weekShape!.days)).toBe(0);
    expect(parseWeekShape(settings.weekShape)?.thirdRunFor).toBe((await TrainingGoalsRepo.getAll())[0].id);
  }, 30_000);

  it('after the race too when you also want to get stronger, and never in Rustig aan', async () => {
    await start({ running: 'hour' });
    const [goal] = await TrainingGoalsRepo.getAll();
    const stronger = { ...goal, id: 'stronger', kind: 'stronger', details: undefined, targetDate: addDays(RACE, 90) } as TrainingGoal;
    expect(await asks({ goals: [goal, stronger] })).toBeUndefined();
    expect(await asks({ goals: [stronger] })).toBeDefined();
    const { settings } = await facts();
    expect(await asks({ goals: [], settings: { ...settings, direction: 'easy' } })).toBeUndefined();
  }, 30_000);

  it('in calm weeks the recovery run in place of the hills goes', async () => {
    await start({ running: 'hour' });
    const { planned } = await facts();
    const calm = planned.map((s) => (s.templateId === 'tpl_hill_intervals' ? { ...s, templateId: 'tpl_recovery_run' } : s));
    expect(await asks({ goals: [], planned: calm })).toBeDefined();
  }, 30_000);

  it('neither question touches a strength program of your own', async () => {
    const own = { program: { days: [{ name: 'A', templateId: 'tpl_lower_a', exercises: [] }] } };
    await start();
    const now = await facts();
    const run = (settings: typeof now.settings) => planUpdateAdvice({ ...now, settings, responded: () => false }).some((a) => a.planUpdate === 'run');
    expect(run(now.settings)).toBe(true);
    expect(run({ ...now.settings, strengthModel: own as never })).toBe(false);
    await accept();
    const { settings } = await facts();
    expect(await asks({ goals: [] })).toBeDefined();
    expect(await asks({ goals: [], settings: { ...settings, strengthModel: own as never } })).toBeUndefined();
  }, 30_000);

  it('a direction that adds strength beside the whole body puts it in the block too', async () => {
    await start({ running: 'hour' });
    const { settings, templates } = await facts();
    const more = reshapeStrength({ templates, weekShape: settings.weekShape, target: 2, restDay: settings.restDay })!;
    expect(more.added).toEqual(['tpl_upper_a']);
    expect(more.shape.thirdRunFor).toBe(settings.weekShape?.thirdRunFor);
    const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'direction_changed', settings: { weekShape: more.shape }, strengthBlock: more.strategy });
    await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    expect((await StrengthProgramStrategiesRepo.getAll())[0]).toMatchObject({ sessionsPerWeek: 2, sessionTemplateIds: ['tpl_full_body', 'tpl_upper_a'], splitType: 'auto' });
  }, 30_000);
});

describe('with a preparation you accepted before', () => {
  const HARD = /hill|interval|tempo|test/;
  const withTime = async () => {
    const [g] = await TrainingGoalsRepo.getAll();
    if (!g.requirements.some((r) => r.kind === 'targetTime')) await TrainingGoalsRepo.put({ ...g, requirements: [...g.requirements, { id: 'tt', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 50, unit: 'min' }, discipline: 'running' } as never] });
    await open(2);
  };
  const leadIn = async () => {
    const [offered] = raceLeadInAdvice({ blocks: raceBlocks(await TrainingGoalsRepo.getAll(), undefined, undefined, TODAY), today: TODAY, mode: 'drempel', register: undefined, planned: await PlannedSessionsRepo.getAll(), templates: await SessionTemplatesRepo.getAll() });
    expect(offered?.raceLeadIn).toBeDefined();
    return apply({ trigger: 'availability_changed', settings: { raceLeadIn: offered.raceLeadIn }, leadIn: offered.raceLeadIn });
  };

  it.each([['the preparation first', true], ['the third run first', false]])('%s: one hard run a week, away from the whole body training, up to the race', async (_name, first) => {
    await start();
    await withTime();
    if (first) await leadIn();
    const was = await rows();
    const { result } = await accept();
    if (!first) await leadIn();
    const now = await rows();
    for (let week = 2; week < 13; week++) {
      const rowsOf = now.filter((r) => mondayOfWeek(r.date) === addDays(TODAY, 7 * (week - 1)));
      const hard = rowsOf.filter((r) => HARD.test(r.id));
      const strong = rowsOf.filter((r) => /full_body|lower/.test(r.id));
      expect(rowsOf, `week ${week}`).toHaveLength(4);
      expect(hard.length, `week ${week} ${rowsOf.map((r) => r.id).join()}`).toBeLessThanOrEqual(1);
      // Never on the two days before a hard run. The day after a test run is where a leg day goes anyway.
      for (const h of hard) for (const s of strong) expect(s.date > h.date ? /test/.test(h.id) : daysBetween(s.date, h.date) >= 2, `week ${week}`).toBe(true);
      // The new run really starts short, also when the preparation comes right after it.
      if (week < 4) expect(hard[0]).toMatchObject({ id: expect.stringMatching(/hill/), minutes: 30 });
    }
    await open(3);
    expect(await rows()).toEqual(now);
    if (!first) return;
    if (!('before' in result)) throw new Error(result.status);
    await undoPlanChangeNow({
      id: 'u', trigger: 'availability_changed', title: 'Test', lines: [], why: '', before: result.before, addedIds: result.addedIds,
      settingsBefore: result.restore.settings, strategiesBefore: result.restore.strategies, createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    await open(3);
    expect(await rows()).toEqual(was);
  }, 60_000);
});
