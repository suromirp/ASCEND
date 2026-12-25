import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import {
  wipeAllData, seedIfEmpty, syncProgramHorizon, GoalEngineConfigRepo, ProgramsRepo, SessionLogsRepo, PlannedSessionsRepo, SessionTemplatesRepo, TrainingGoalsRepo, SettingsRepo, StrengthProgramStrategiesRepo,
} from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { weekConcerns } from '../../engine/week/weekConcerns';
import { planWeekFix } from '../../engine/week/weekFixProposal';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import type { RecentPlanChange } from '../../models/planChange';
import { reshapeStrength, strengthNotes, strengthPlanItems } from '../../engine/goals/directionStrength';
import { isStrengthTemplateId } from '../../engine/week/weekShape';
import { mondayOfWeek, addDays } from '../../utils/dates';
import type { TrainingGoal } from '../../models/goals';

// A direction that changes how often you do strength goes through the ordinary planning pass: the weeks after it
// follow, and what you fixed yourself and the past stay. The data is made up.

const TODAY = '2026-10-26';
const FROM = mondayOfWeek(TODAY);

const strengthPerWeek = async (): Promise<number[]> => {
  const rows = (await PlannedSessionsRepo.getAll()).filter((s) => s.scheduledDate >= addDays(FROM, 7) && s.scheduledDate < addDays(FROM, 7 * 9) && s.status !== 'skipped' && isStrengthTemplateId(s.templateId));
  return Array.from({ length: 8 }, (_, i) => rows.filter((s) => s.scheduledDate >= addDays(FROM, 7 * (i + 1)) && s.scheduledDate < addDays(FROM, 7 * (i + 2))).length);
};

describe('a direction changes the number of times strength', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-kracht', seedProgram: true });
    for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'archived' } as TrainingGoal);
    await SettingsRepo.set({ restDay: 1, noGoalWaves: 'agreed' });
    await syncProgramHorizon();
    await syncProgramHorizon();
  });
  afterEach(() => vi.useRealTimers());

  const build = async (target: number, extra: Partial<Parameters<typeof strengthPlanItems>[1]> = {}) => {
    const [templates, settings, config, planned, logs, programs] = await Promise.all([
      SessionTemplatesRepo.getAll(), SettingsRepo.get(), GoalEngineConfigRepo.get(), PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), ProgramsRepo.getAll(),
    ]);
    const reshape = reshapeStrength({ templates, weekShape: settings.weekShape, restDay: settings.restDay, target })!;
    const plan = strengthPlanItems(reshape, {
      templates, plannedSessions: planned, logs, program: programs[0], today: TODAY, restDay: settings.restDay,
      leave: settings.leavePeriods, illnessEpisodes: settings.illnessEpisodes,
      dailyTimeBudget: config.availability.dailyTimeBudget, pairing: config.strategy.sameDayPairingPreference, ...extra,
    });
    const items = plan.items;
    const input: HorizonChangeInput = {
      title: 'Richting', why: 'Test.', explanation: 'Test.', trigger: 'direction_changed',
      settings: { direction: 'easy', directionStart: FROM, weekShape: reshape.shape },
      strengthBlock: reshape.strategy,
      ...(items.length > 0 ? { startItems: items } : {}),
    };
    return { reshape, input, plan };
  };

  it('Rustig aan removes strength from all coming weeks, the proposal shows it, and undo puts everything back', async () => {
    expect((await strengthPerWeek()).every((n) => n === 3)).toBe(true);
    const wasStrategies = JSON.stringify(await StrengthProgramStrategiesRepo.getAll());
    const wasSettings = (await SettingsRepo.get()).weekShape;

    const { input } = await build(1);
    const plan = await computeHorizonPlan(input);
    expect(plan.proposal.changes.filter((c) => c.action === 'remove').length).toBeGreaterThan(8);
    const result = await applyHorizonPlanNow(plan);
    expect(result.status).toMatch(/applied|partial/);
    await syncProgramHorizon();

    expect((await strengthPerWeek()).every((n) => n === 1)).toBe(true);
    for (const st of (await StrengthProgramStrategiesRepo.getAll()).filter((x) => x.status === 'active')) expect(st.sessionsPerWeek).toBe(1);
    expect((await SettingsRepo.get()).weekShape).not.toEqual(wasSettings);

    if (result.status !== 'applied') throw new Error('verwacht applied');
    await undoPlanChangeNow({
      id: 'u', trigger: 'direction_changed', title: 'Richting', lines: [], why: '', before: result.before, addedIds: result.addedIds,
      settingsBefore: result.restore.settings, strategiesBefore: result.restore.strategies, createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    expect(JSON.stringify(await StrengthProgramStrategiesRepo.getAll())).toBe(wasStrategies);
    expect((await strengthPerWeek()).every((n) => n === 3)).toBe(true);
  });

  it('what you fixed yourself stays, also when that training lapses in the direction', async () => {
    const upperB = (await PlannedSessionsRepo.getAll()).filter((x) => x.templateId === 'tpl_upper_b' && x.scheduledDate > FROM).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[2];
    await PlannedSessionsRepo.put({ ...upperB, lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    const { input } = await build(1);
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toMatch(/applied|partial/);
    await syncProgramHorizon();
    const left = (await PlannedSessionsRepo.getAll()).find((x) => x.id === upperB.id);
    expect(left && left.status !== 'skipped').toBe(true);
  });

  it('Sterker worden adds strength on a free day, also in the weeks already planned', async () => {
    const down = await build(1);
    await applyHorizonPlanNow(await computeHorizonPlan(down.input));
    await syncProgramHorizon();
    expect((await strengthPerWeek()).every((n) => n === 1)).toBe(true);
    const up = await build(3);
    expect(up.reshape.added).toEqual(['tpl_lower_a', 'tpl_upper_b']);
    await applyHorizonPlanNow(await computeHorizonPlan(up.input));
    await syncProgramHorizon();
    expect((await strengthPerWeek()).every((n) => n === 3)).toBe(true);
  });

  const down = async () => {
    const d = await build(1);
    await applyHorizonPlanNow(await computeHorizonPlan(d.input));
    await syncProgramHorizon();
  };

  it('never puts strength in a vacation and says it did not fit that week', async () => {
    await down();
    const start = addDays(FROM, 14);
    await SettingsRepo.set({ leavePeriods: [{ id: 'v1', kind: 'free_days', startDate: start, endDate: addDays(start, 6) }] });
    const up = await build(3);
    const adds = up.plan.items.filter((i) => i.action === 'add').map((i) => i.newSessionDraft!.scheduledDate);
    expect(adds.length).toBeGreaterThan(0);
    expect(adds.every((d) => d < start || d > addDays(start, 6))).toBe(true);
    expect(up.plan.noRoomWeeks).toBeGreaterThanOrEqual(1);
    expect(strengthNotes(up.reshape, up.plan, true).join(' ')).toMatch(/In \d+ week(en)? paste het niet, daar blijft het bij 1 keer\./);
  });

  it('puts no strength in an illness period', async () => {
    await down();
    await SettingsRepo.set({ illnessEpisodes: [{ id: 'z1', kind: 'cold_above_neck', startDate: TODAY } as never] });
    const up = await build(3);
    const first = addDays(TODAY, 7);
    expect(up.plan.items.filter((i) => i.action === 'add').every((i) => i.newSessionDraft!.scheduledDate > first)).toBe(true);
  });

  it('leaves out strength in a week where a moved long endurance run or a heavy leg day makes it too close', async () => {
    // A long run in week 4 needs the beginner start off, because that one plans walk and jog there.
    await SettingsRepo.set({ beginnerStart: 'nee' });
    await down();
    const up0 = await build(3);
    const lowerDay = up0.reshape.shape.days.tpl_lower_a;
    const week = addDays(FROM, 21);
    const date = addDays(week, lowerDay - 1);
    const rows = await PlannedSessionsRepo.getAll();
    const heavy = rows.find((x) => x.templateId === 'tpl_long_run' && x.weekStartDate === week)!;
    await PlannedSessionsRepo.put({ ...heavy, scheduledDate: date, lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    const up = await build(3);
    const adds = up.plan.items.filter((i) => i.action === 'add').map((i) => i.newSessionDraft!);
    expect(adds.some((a) => a.weekStartDate === week && a.templateId === 'tpl_lower_a')).toBe(false);
    expect(up.plan.noRoomWeeks + up.plan.partialWeeks).toBeGreaterThanOrEqual(1);
  });

  it('without any addition the proposal says no extra time fits', async () => {
    await down();
    await SettingsRepo.set({ leavePeriods: [{ id: 'v2', kind: 'free_days', startDate: addDays(FROM, 1), endDate: addDays(FROM, 7 * 60) }] });
    const up = await build(3);
    expect(up.plan.addedWeeks).toBe(0);
    expect(strengthNotes(up.reshape, up.plan, false)).toEqual(['Je richting vraagt 3 keer kracht; op je dagen past er nu geen extra keer bij.']);
  });

  it('leaves today\'s strength and an open Forge training and touches only the number of the strength block', async () => {
    const rows = await PlannedSessionsRepo.getAll();
    const todays = rows.find((x) => x.templateId === 'tpl_upper_b' && x.scheduledDate >= TODAY)!;
    const open = rows.filter((x) => x.templateId === 'tpl_upper_b' && x.scheduledDate > TODAY).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
    const { plan } = await build(1, { openPlannedId: open.id });
    const gone = new Set(plan.items.filter((i) => i.action === 'remove').map((i) => i.plannedSessionId));
    expect(gone.has(open.id)).toBe(false);
    expect(rows.filter((x) => x.scheduledDate <= TODAY && gone.has(x.id))).toEqual([]);
    void todays;
    const before = (await StrengthProgramStrategiesRepo.getAll()).filter((x) => x.status === 'active' || x.status === 'ending');
    const { input } = await build(1);
    await applyHorizonPlanNow(await computeHorizonPlan(input));
    const after = (await StrengthProgramStrategiesRepo.getAll()).filter((x) => x.status === 'active' || x.status === 'ending');
    for (const a of after) {
      const b = before.find((x) => x.id === a.id)!;
      expect(a.splitType).toBe(b.splitType);
      expect([...a.sessionTemplateIds].sort()).toEqual([...b.sessionTemplateIds].sort());
      expect(a.sessionsPerWeek).toBe(1);
    }
  });

  it('does not put Benen A the day after a long endurance run, also when Monday is free', async () => {
    // A long run in week 4 needs the beginner start off, because that one plans walk and jog there.
    await SettingsRepo.set({ beginnerStart: 'nee' });
    await down();
    const up0 = await build(3);
    const lowerDay = up0.reshape.shape.days.tpl_lower_a;
    const week = addDays(FROM, 21);
    const rows = await PlannedSessionsRepo.getAll();
    const run = rows.find((x) => x.templateId === 'tpl_long_run' && x.weekStartDate === week)!;
    await PlannedSessionsRepo.put({ ...run, scheduledDate: addDays(week, lowerDay - 2), lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    const up = await build(3);
    expect(up.plan.items.some((i) => i.action === 'add' && i.newSessionDraft!.templateId === 'tpl_lower_a' && i.newSessionDraft!.weekStartDate === week)).toBe(false);
    expect(up.plan.noRoomWeeks + up.plan.partialWeeks).toBeGreaterThanOrEqual(1);
  });

  it('a logged leg-heavy training yesterday counts for the distance', async () => {
    await down();
    const up0 = await build(3);
    const week = addDays(FROM, 14);
    const date = addDays(week, up0.reshape.shape.days.tpl_lower_a - 1);
    const log = { id: 'gelogd-zwaar', templateId: 'tpl_long_run', type: 'hiking' as const, completedDate: addDays(date, -1), completedAt: `${addDays(date, -1)}T10:00:00.000Z`, variant: 'full' as const, durationMinutes: 120, source: 'manual' as const };
    const up = await build(3, { logs: [log] });
    expect(up.plan.items.some((i) => i.action === 'add' && i.newSessionDraft!.templateId === 'tpl_lower_a' && i.newSessionDraft!.weekStartDate === week)).toBe(false);
  });

  it('strength added with Akkoord that later gets a vacation: nothing shifts silently, Week reports it with a proposal', async () => {
    await down();
    const up = await build(3);
    expect((await applyHorizonPlanNow(await computeHorizonPlan(up.input))).status).toMatch(/applied|partial/);
    await syncProgramHorizon();
    const week = addDays(FROM, 14);
    const added = (await PlannedSessionsRepo.getAll()).find((x) => x.templateId === 'tpl_lower_a' && x.weekStartDate === week && x.status !== 'skipped')!;
    expect(added.lock?.by).toBe('proposal');
    const leave = [{ id: 'v3', kind: 'no_training' as const, startDate: added.scheduledDate, endDate: added.scheduledDate }];
    await SettingsRepo.set({ leavePeriods: leave });
    await syncProgramHorizon();
    await syncProgramHorizon();
    const [templates, planned, logs, settings, config] = await Promise.all([SessionTemplatesRepo.getAll(), PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), SettingsRepo.get(), GoalEngineConfigRepo.get()]);
    // Not moved silently.
    expect(planned.find((x) => x.id === added.id)).toEqual(added);
    const check = { sessions: planned, logs, templates, today: TODAY, restDay: settings.restDay, leave, reportYours: true, dailyTimeBudget: config.availability.dailyTimeBudget };
    const concern = weekConcerns(check, week).find((c) => c.rule === 'LEAVE-OFF' && c.finding.subjectId === added.id);
    expect(concern).toBeDefined();
    expect(planWeekFix(check, concern!, week)).not.toBeNull();
  });
});
