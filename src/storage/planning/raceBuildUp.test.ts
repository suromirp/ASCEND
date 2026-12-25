import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import type { RecentPlanChange } from '../../models/planChange';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import { planUpdateAdvice, planUpdateConsent } from '../../engine/planning/planUpdateOffer';
import { plannedMinutesOf, withDurationScope } from '../../engine/planning/substitutions';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { cleanPlanningSettings } from '../integrations/backupClean/cleanPlanningSettings';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';

// Two races in one build-up. Made-up profile and dates.

const TODAY = '2027-01-04';
const sunday = (week: number) => addDays(TODAY, 7 * week - 1);
const TENK = sunday(12);
const HALF = sunday(16);

const tenK = (over: Partial<TrainingGoal> = {}): TrainingGoal => ({
  id: 'ten', name: 'Tien', kind: 'run_race', status: 'active', targetDate: TENK, createdAt: TODAY, updatedAt: TODAY,
  requirements: [{ id: 'ten-r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }], ...over,
}) as TrainingGoal;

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
  expect(result.status).toMatch(/^(applied|unchanged)$/);
  await open(2);
  return { ...plan, result };
}
async function startHalf(goalDate = HALF, more: object = {}): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), race: 'half', goalDate, daysPerWeek: 4, beginner: false, running: 'long', ...more }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  await apply({
    program: setup.program, goals: setup.goals, settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  });
}
async function plan(): Promise<string[]> {
  const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped')
    .map((s) => `${s.scheduledDate} ${s.templateId} ${plannedMinutesOf(s, byId.get(s.templateId)!, program)}`).sort();
}
const facts = async () => ({ settings: await SettingsRepo.get(), goals: await TrainingGoalsRepo.getAll(), milestones: await GoalMilestonesRepo.getAll(), logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(), program: (await ProgramsRepo.getAll())[0], planned: await PlannedSessionsRepo.getAll(), today: todayISO() });
const testsIn = (rows: string[], day: string) => rows.filter((r) => r.includes('tpl_test_run') && mondayOfWeek(r.slice(0, 10)) === mondayOfWeek(day));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

describe('two races in one build-up', () => {
  it('a new race carries the approval in its own proposal and says what it changes', async () => {
    await startHalf();
    const change = await apply({ goals: [tenK()] });
    expect(change.notes).toContain('Testlopen staan niet meer vlak na elkaar of rond een andere wedstrijd.');
    expect((await SettingsRepo.get()).raceBuildUp).toBe('agreed');
    const rows = await plan();
    expect(rows.some((r) => r.startsWith(`${TENK} tpl_race`))).toBe(true);
    expect(testsIn(rows, TENK)).toEqual([]);
  }, 30000);

  it('a new race and a new trek in one proposal carry both approvals, and both say what they change', async () => {
    await startHalf();
    await SettingsRepo.set({ raceBuildUp: undefined });
    const trek = { id: 'trek', name: 'Huttentocht', kind: 'trek_hut', priority: 'top', status: 'active', targetDate: addDays(sunday(26), 1), createdAt: TODAY, updatedAt: TODAY, details: { days: 4 }, requirements: [] } as unknown as TrainingGoal;
    const change = await apply({ goals: [tenK(), trek] });
    expect(change.notes).toContain('Testlopen staan niet meer vlak na elkaar of rond een andere wedstrijd.');
    expect(change.notes.some((line) => line.includes('Huttentocht'))).toBe(true);
    expect(await SettingsRepo.get()).toMatchObject({ raceBuildUp: 'agreed', trekPhases: 'agreed', trekPhasesFrom: TODAY });
    const rows = await plan();
    await open(3);
    expect(await plan()).toEqual(rows);
  }, 30000);

  it('a plan from before it stays as it is until Akkoord, then settles at once, and undo brings it back', async () => {
    await startHalf();
    // The state of a plan from before the rules: both races, no consent.
    await SettingsRepo.set({ raceBuildUp: undefined, calmGoalDays: undefined });
    await TrainingGoalsRepo.put(tenK());
    await open(2);
    const was = await plan();
    expect(testsIn(was, TENK)).not.toEqual([]);
    expect((await ProgramsRepo.getAll())[0].runBuild?.races).toBeUndefined();
    await open(3);
    expect(await plan()).toEqual(was);
    expect(planUpdateAdvice({ ...(await facts()), responded: () => false }).map((a) => a.id)).toEqual(['race-build-up']);

    const { result } = await apply({ trigger: 'availability_changed', settings: planUpdateConsent('races', TODAY) });
    const now = await plan();
    expect(now).not.toEqual(was);
    expect(testsIn(now, TENK)).toEqual([]);
    await open(3);
    expect(await plan()).toEqual(now);
    expect(planUpdateAdvice({ ...(await facts()), responded: () => false })).toEqual([]);

    if (!('before' in result)) throw new Error(result.status);
    await undoPlanChangeNow({
      id: 'u', trigger: 'availability_changed', title: 'Test', lines: [], why: '', before: result.before, addedIds: result.addedIds,
      settingsBefore: result.restore.settings, createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    expect((await SettingsRepo.get()).raceBuildUp).toBeUndefined();
    expect((await SettingsRepo.get()).calmGoalDays).toBeUndefined();
    await open(3);
    expect(await plan()).toEqual(was);
  }, 30000);

  for (const weeks of [8, 9, 10, 16]) {
    it(`another goal beside a race in week ${weeks} leaves the consent and every length alone`, async () => {
      await startHalf(sunday(weeks));
      await SettingsRepo.set({ raceBuildUp: undefined });
      await open(3);
      const longRuns = async () => (await plan()).filter((r) => r.includes('tpl_long_run'));
      const was = await longRuns();
      await apply({ goals: [{ id: 'strong', name: 'Sterker', kind: 'stronger', status: 'active', requirements: [], createdAt: TODAY, updatedAt: TODAY } as unknown as TrainingGoal] });
      await open(3);
      expect((await SettingsRepo.get()).raceBuildUp).toBeUndefined();
      expect(await longRuns()).toEqual(was);
      // What the consent would change in the long runs is in the offer.
      const offered = planUpdateAdvice({ ...(await facts()), responded: () => false }).some((a) => a.id === 'race-build-up');
      const lines = (await apply({ trigger: 'availability_changed', settings: planUpdateConsent('races', TODAY) })).notes;
      const now = await longRuns();
      const minutes = (r: string) => Number(r.split(' ')[2]);
      // The week after the race gets that length anyway once the race is logged.
      const differs = now.some((r, i) => Math.abs(minutes(r) - minutes(was[i])) >= 5 && r.slice(0, 10) !== addDays(sunday(weeks), 7));
      expect({ differs, offered }, lines.join(' ')).toEqual({ differs: weeks === 8, offered: weeks === 8 });
    }, 30000);
  }

  const offered = async () => planUpdateAdvice({ ...(await facts()), responded: () => false }).some((a) => a.id === 'race-build-up');
  const log = (completedDate: string, durationMinutes: number, templateId = 'tpl_long_run') => SessionLogsRepo.put({
    id: `${completedDate}-${templateId}`, templateId, type: 'run', completedDate, completedAt: `${completedDate}T12:00:00`, variant: 'full', durationMinutes, rpe: 5, source: 'manual',
  } as never);

  it('a beginner on the ladder never gets an offer that changes nothing', async () => {
    await startHalf(sunday(30), { beginner: true, running: 'none' });
    await TrainingGoalsRepo.put(tenK({ targetDate: sunday(14) }));
    await SettingsRepo.set({ raceBuildUp: undefined });
    await open(3);
    const was = await plan();
    const asked = await offered();
    const lines = (await apply({ trigger: 'availability_changed', settings: planUpdateConsent('races', TODAY) })).notes;
    const changed = JSON.stringify(await plan()) !== JSON.stringify(was);
    expect({ asked, changed }, lines.join(' ')).toEqual({ asked: changed, changed });
  }, 30000);

  it('a beginner with one marathon gets no offer when no training would change', async () => {
    await startHalf(sunday(16), { race: 'full', beginner: true, running: 'none' });
    await SettingsRepo.set({ raceBuildUp: undefined });
    vi.setSystemTime(new Date(`${addDays(TODAY, 63)}T08:00:00`));
    await open(3);
    const was = await plan();
    const asked = await offered();
    const { notes } = await apply({ trigger: 'availability_changed', settings: planUpdateConsent('races', todayISO()) });
    const changed = JSON.stringify(await plan()) !== JSON.stringify(was);
    expect({ asked, changed, lines: notes.length > 0 }, notes.join(' ')).toEqual({ asked: changed, changed, lines: changed });
  }, 30000);

  it('a second race inside the longer recovery is no training that falls away', async () => {
    await startHalf(sunday(14), { race: 'full', beginner: true, running: 'none' });
    await TrainingGoalsRepo.put(tenK({ targetDate: sunday(16) }));
    await SettingsRepo.set({ raceBuildUp: undefined });
    vi.setSystemTime(new Date(`${addDays(TODAY, 49)}T08:00:00`));
    await open(3);
    const was = await plan();
    const asked = await offered();
    await apply({ trigger: 'availability_changed', settings: planUpdateConsent('races', todayISO()) });
    expect(asked).toBe(JSON.stringify(await plan()) !== JSON.stringify(was));
  }, 30000);

  it('names what the same Akkoord brings to a race past the planned weeks', async () => {
    await startHalf(sunday(20));
    await TrainingGoalsRepo.put(tenK({ id: 'far', name: 'Ver', targetDate: sunday(32), priority: 'top', requirements: [{ id: 'v', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 42.2, unit: 'km' }, discipline: 'running' }] as never }));
    await SettingsRepo.set({ raceBuildUp: undefined });
    await open(3);
    expect(await offered()).toBe(true);
    const { notes } = await apply({ trigger: 'availability_changed', settings: planUpdateConsent('races', TODAY) });
    expect(notes.join(' ')).toMatch(/bouw je af naar Ver, met een kortere lange loop en korte beentraining\./);
    expect(notes.join(' ')).toMatch(/Na Ver herstel je 14 dagen in plaats van 10/);
  }, 30000);

  it('speaks of no shorter race when the only race moves later', async () => {
    await startHalf(sunday(16));
    await SettingsRepo.set({ raceBuildUp: undefined });
    await open(2);
    const [half] = (await TrainingGoalsRepo.getAll()).filter((g) => g.targetDate === sunday(16));
    const { notes } = await apply({ trigger: 'goal_changed', goals: [{ ...half, targetDate: sunday(19) }] });
    expect(notes.join(' ')).not.toContain('kortere wedstrijd');
  }, 30000);

  it('names the growing long run when the shorter of two races moves', async () => {
    await startHalf(sunday(20), { race: 'full' });
    const half = tenK({ targetDate: sunday(14) });
    await TrainingGoalsRepo.put(half);
    await SettingsRepo.set({ raceBuildUp: undefined });
    await open(3);
    const { notes } = await apply({ trigger: 'goal_changed', goals: [{ ...half, targetDate: sunday(15) }] });
    expect(notes.join(' ')).toContain('groeit door naar');
  }, 30000);

  it('names growth after a race that moves earlier without calling it the way to that race', async () => {
    await startHalf(sunday(20));
    const [half] = (await TrainingGoalsRepo.getAll()).filter((g) => g.targetDate === sunday(20));
    const { notes } = await apply({ trigger: 'goal_changed', goals: [{ ...half, targetDate: sunday(17) }] });
    expect(notes.join(' ')).not.toMatch(/groeit door|op weg naar/);
  }, 30000);

  it('a longer race added right after one you ran names the steps back and the growth', async () => {
    await startHalf(sunday(10));
    await SettingsRepo.set({ raceBuildUp: undefined });
    for (const [week, minutes] of [[7, 90], [8, 99], [9, 84]]) await log(sunday(week), minutes);
    await log(sunday(10), 120, 'tpl_race');
    vi.setSystemTime(new Date(`${addDays(sunday(10), 1)}T08:00:00`));
    await open(3);
    const { notes } = await apply({ goals: [tenK({ id: 'next', name: 'Later', targetDate: sunday(24), requirements: [{ id: 'l', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 42.2, unit: 'km' }, discipline: 'running' }] as never })] });
    expect(notes.join(' ')).toContain('in stappen terug');
    expect(notes).toContain('Je lange loop wordt in een deel van de weken langer.');
  }, 30000);

  it('promises no short leg training in a plan without strength', async () => {
    await startHalf(sunday(20), { strength: false });
    const far = tenK({ id: 'far', name: 'Ver', targetDate: sunday(32), priority: 'top', requirements: [{ id: 'v', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 42.2, unit: 'km' }, discipline: 'running' }] as never });
    const { notes } = await apply({ goals: [far] });
    expect(notes.join(' ')).toMatch(/bouw je af naar Ver, met een kortere lange loop\./);
  }, 30000);

  it('the minutes in the proposal for a new race are those of the plan before and after', async () => {
    await startHalf(sunday(28), { race: '10k' });
    const race = sunday(12);
    const last = async () => Number((await plan()).filter((r) => r.includes('tpl_long_run') && r < mondayOfWeek(race)).at(-1)!.split(' ')[2]);
    const was = await last();
    const { notes } = await apply({ goals: [tenK({ name: 'Nieuw', targetDate: race, requirements: [{ id: 'n', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 42.2, unit: 'km' }, discipline: 'running' }] as never })] });
    expect(notes).toContain(`Je laatste lange loop voor de wedstrijdweek van Nieuw wordt ${await last()} minuten in plaats van ${was}.`);
  }, 30000);

  it('a long run on Saturday before a race on Sunday gets shorter, as the line says', async () => {
    await startHalf(sunday(16));
    await SettingsRepo.set({ raceBuildUp: undefined });
    const saturday = addDays(HALF, -8);
    await open(2);
    const rows = (await PlannedSessionsRepo.getAll()).filter((s) => s.templateId === 'tpl_long_run');
    for (const s of rows) await PlannedSessionsRepo.put({ ...s, scheduledDate: addDays(mondayOfWeek(s.scheduledDate), 5), locked: true } as never);
    const length = async () => {
      const t = (await SessionTemplatesRepo.getAll()).find((x) => x.id === 'tpl_long_run')!;
      return plannedMinutesOf({ scheduledDate: saturday }, t, (await ProgramsRepo.getAll())[0]);
    };
    await primePlanningRegisters();
    const was = await length();
    await apply({ trigger: 'availability_changed', settings: planUpdateConsent('races', TODAY) });
    expect(await length()).toBeLessThan(was);
  }, 30000);

  it('the consent after a race names the steps back, and the preview shows the minutes of after Akkoord', async () => {
    const [race, next] = [sunday(10), sunday(34)];
    await startHalf(next);
    await TrainingGoalsRepo.put(tenK({ id: 'first', name: 'Eerste', targetDate: race, requirements: [{ id: 'f', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 42.2, unit: 'km' }, discipline: 'running' }] as never }));
    await SettingsRepo.set({ raceBuildUp: undefined });
    await log(addDays(race, -21), 180);
    await log(addDays(race, -7), 60);
    await log(race, 250, 'tpl_race');
    vi.setSystemTime(new Date(`${addDays(race, 15)}T08:00:00`));
    await open(3);
    expect(await offered()).toBe(true);
    const change = await computeHorizonPlan({ title: 'T', why: 'T.', explanation: 'T.', trigger: 'availability_changed', settings: planUpdateConsent('races', todayISO()) } as HorizonChangeInput);
    expect(change.notes).toContain('Na Eerste komt je lange loop in stappen terug naar zijn oude lengte.');
    const t = (await SessionTemplatesRepo.getAll()).find((x) => x.id === 'tpl_long_run')!;
    const program = (await ProgramsRepo.getAll())[0];
    const days = [21, 28, 35].map((d) => addDays(race, d));
    const shown = withDurationScope(change.registers, () => days.map((d) => plannedMinutesOf({ scheduledDate: d }, t, program)));
    await applyHorizonPlanNow(change, { prime: primePlanningRegisters });
    await open(2);
    const after = (await ProgramsRepo.getAll())[0];
    expect(days.map((d) => plannedMinutesOf({ scheduledDate: d }, t, after))).toEqual(shown);
    expect(shown[0]).toBe(90);
    expect(await offered()).toBe(false);
  }, 30000);

  it('drops a damaged consent from a backup and keeps a good one', () => {
    const settings: Record<string, unknown> = { raceBuildUp: 'yes' };
    cleanPlanningSettings(settings, { n: 0 } as never);
    expect(settings).toEqual({});
    const good: Record<string, unknown> = { raceBuildUp: 'agreed' };
    cleanPlanningSettings(good, { n: 0 } as never);
    expect(good).toEqual({ raceBuildUp: 'agreed' });
  });
});
