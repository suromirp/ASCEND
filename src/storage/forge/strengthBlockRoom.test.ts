// A strength block beside a full running week, from the start of the app to the plan after Akkoord: the block promises
// only what the planner places, and the heavy leg work does not drop out in silence. All people here are made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeavePeriod } from '../../models/leave';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { TrainingAvailability } from '../../models/goalEngineConfig';
import { draftPreview, draftStrategy, draftTemplates, type StrengthBlockDraft } from '../../engine/forge/program/strengthBlockDraft';
import { blockEffect } from '../../engine/forge/program/strengthBlockChange';
import { computeStrengthPlacementPlan } from '../../engine/forge/program/strengthScheduling';
import { resolveStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';
import { fittedConcept, planHoldsBlock, roomForMore, roomWithMemory } from '../../engine/forge/program/strengthBlockWizard/blockRoom';
import { initialConcept } from '../../engine/forge/program/strengthBlockWizard/wizardConcept';
import { busyDaysOfWeek, runDaysOfWeek, wizardContext } from '../../engine/forge/program/strengthBlockWizard/wizardContext';
import { computeActiveGoalOverviews } from '../../engine/goals/goalOverview';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { nextDraft } from '../../engine/planning/blockNext';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { effectiveTimeBudget, planningAvailability } from '../../engine/week/timeBudget';
import { primePlanningRegisters } from '../../state/planningSync';
import { runBootMigrations } from '../core/bootMigrations';
import {
  GoalEngineConfigRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, TrainingGoalsRepo, syncProgramHorizon, wipeAllData,
} from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from '../planning/horizonPlan';

const TODAY = '2026-12-08';
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => { vi.useRealTimers(); });

/** The app after the start wizard, with everything the page of the block reads. */
async function started(answers: Partial<StartAnswers>, change?: (a: TrainingAvailability) => TrainingAvailability) {
  const setup = buildFirstPlan({ ...defaultAnswers('race'), beginner: false, race: '10k', goalDate: '2027-03-06', running: 'short', ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await computeHorizonPlan({
    title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType && marathonTargetDate ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
  await syncProgramHorizon();
  await primePlanningRegisters();
  const [planned, templates, settings, config, programs, goals, strategies] = await Promise.all([
    PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SettingsRepo.get(), GoalEngineConfigRepo.get(), ProgramsRepo.getAll(), TrainingGoalsRepo.getAll(), StrengthProgramStrategiesRepo.getAll(),
  ]);
  const own = change ? change(config.availability) : config.availability;
  const pairing = config.strategy.sameDayPairingPreference;
  const program = programs[0];
  const busyDays = busyDaysOfWeek({ planned, templates, today: TODAY, dailyTimeBudget: effectiveTimeBudget(own, settings.restDay), sameDayPairingPreference: pairing });
  const ctx = wizardContext({ model: settings.strengthModel, runs: runDaysOfWeek({ planned, templates, today: TODAY, program }), busyDays, program, today: TODAY });
  const goalOverviews = computeActiveGoalOverviews(goals, [], own, config.guardrails, TODAY);
  const current = strategies[0];
  const availability = planningAvailability(own, settings.restDay);
  const hasRoom = roomWithMemory({ ctx, current, asNew: false, templates, planned, availability, today: TODAY, goalOverviews, program, sameDayPairingPreference: pairing });
  const { draft } = initialConcept({ strategy: current, over: false, aim: resolveStrengthSettings(settings.strengthModel).strengthAim, templates, model: settings.strengthModel, ctx });

  /** What Akkoord plans, week by week, over all weeks of the block. */
  const accept = (d: StrengthBlockDraft) => {
    const { week } = draftPreview(d, ctx);
    const made = draftTemplates({ draft: d, week, blockId: 'b', existingIds: [] });
    const strategy = draftStrategy({ draft: d, current, over: false, templateIds: made.map((t) => t.id), today: TODAY, id: 'b', now: TODAY, weekdays: week.days.map((x) => x.weekday) });
    const all = [...templates, ...made];
    const { changes } = computeStrengthPlacementPlan(strategy, planned, all, availability, TODAY, goalOverviews, program, pairing);
    const after = applyPlanChangeItems([...changes], planned).sessions.filter((s) => s.status !== 'skipped');
    const heavyLegIds = made.filter(isLegHeavyTemplate).map((t) => t.id);
    const mondays = [...new Set(after.map((s) => s.weekStartDate))].filter((w) => w >= '2026-12-21' && w < (strategy.plannedEndDate ?? '9')).sort();
    const weeks = mondays.map((w) => {
      const strength = after.filter((s) => s.weekStartDate === w && made.some((t) => t.id === s.templateId));
      return { count: strength.length, dates: new Set(strength.map((s) => s.scheduledDate)).size, heavyLegs: strength.some((s) => heavyLegIds.includes(s.templateId)) };
    });
    const effect = blockEffect({ changes, sessions: planned, templates: all, pickedIds: made.map((t) => t.id), addedIds: [], removedIds: [], heavyLegIds, asOf: TODAY, ...(strategy.plannedEndDate ? { end: strategy.plannedEndDate } : {}) });
    return { weeks, warning: effect.warning, kinds: week.days.map((x) => x.kind) };
  };
  const hasRoomWith = (leave: readonly LeavePeriod[]) => roomWithMemory({ ctx, current, asNew: false, templates, planned, availability, today: TODAY, goalOverviews, program, sameDayPairingPreference: pairing, leave });
  const wish = (days: number) => ({ draft: { ...draft, layout: 'auto' as const, days }, notes: [] });
  return { ctx, current, planned, templates, hasRoom, hasRoomWith, accept, wish };
}
const most = (weeks: readonly { count: number }[], n: number) => weeks.filter((w) => w.count >= n).length * 2 >= weeks.length;
const FOUR_DAYS = { daysPerWeek: 4, allowedDays: [2, 4, 6, 7] };

describe('a 10 km race with four training days', () => {
  it('offers one training a week, and that one holds the whole body with heavy legs', async () => {
    const app = await started(FOUR_DAYS);
    const { draft } = fittedConcept(app.wish(2), app.hasRoom, app.ctx);
    expect(draft.days).toBe(1);
    expect(roomForMore(draft, app.hasRoom, app.ctx)).toBe(false);
    const { weeks, kinds } = app.accept(draft);
    expect(kinds).toEqual(['heel_zwaar']);
    expect(most(weeks, 1)).toBe(true);
    expect(weeks.filter((w) => w.count > 0).every((w) => w.heavyLegs)).toBe(true);
  });

  it('gives the only free day to the training with the heavy legs when two are asked anyway', async () => {
    const app = await started(FOUR_DAYS);
    const { weeks, warning } = app.accept(app.wish(2).draft);
    expect(weeks.every((w) => w.count < 2)).toBe(true);
    expect(weeks.filter((w) => w.heavyLegs).length * 2).toBeGreaterThan(weeks.length);
    expect(warning).toContain('past niet alles');
  });

  it('offers two as soon as a running day has time for two trainings', async () => {
    const app = await started(FOUR_DAYS, (a) => ({ ...a, dailyTimeBudget: { ...a.dailyTimeBudget, thu: { preferredMinutes: 150, softFlexMinutes: 15 } } }));
    const { draft } = fittedConcept(app.wish(2), app.hasRoom, app.ctx);
    expect(draft.days).toBe(2);
    expect(most(app.accept(draft).weeks, 2)).toBe(true);
  });

  it('at the end of a block once a week stays once a week, also with another emphasis', async () => {
    const app = await started(FOUR_DAYS);
    const once: StrengthProgramStrategy = { ...(app.current as StrengthProgramStrategy), generated: true, sessionsPerWeek: 1 };
    expect(planHoldsBlock(once, app.planned, TODAY, undefined)).toBe(true);
    expect(nextDraft({ old: once, templates: app.templates, model: undefined, ctx: app.ctx, hasRoom: app.hasRoom }).days).toBe(1);
  });

  it('keeps the block of the start as it is, because the plan holds it', async () => {
    const app = await started(FOUR_DAYS);
    expect(app.current?.sessionsPerWeek).toBe(1);
    expect(app.current && planHoldsBlock(app.current, app.planned, TODAY, undefined)).toBe(true);
  });
});

describe('a 10 km race with every day allowed', () => {
  it('weeks away from the gym do not lower the block', async () => {
    const app = await started({ daysPerWeek: 7 });
    const away = app.hasRoomWith([{ id: 'p', kind: 'no_gym', startDate: '2026-12-21', endDate: '2027-01-17' }]);
    const wish = { ...app.wish(3), draft: { ...app.wish(3).draft, weeks: 8 } };
    expect(fittedConcept(wish, app.hasRoom, app.ctx).draft.days).toBe(3);
    expect(fittedConcept(wish, away, app.ctx).draft.days).toBe(3);
  });

  it.each([4, 7])('%i training days: what is offered stands in most weeks, and no week with strength lacks heavy legs in silence', async (daysPerWeek) => {
    const app = await started({ daysPerWeek });
    const { draft } = fittedConcept(app.wish(3), app.hasRoom, app.ctx);
    const { weeks, warning } = app.accept(draft);
    expect(most(weeks, draft.days)).toBe(true);
    if (draft.days > 1 && weeks.some((w) => !w.heavyLegs)) expect(warning).toContain('benen niet zwaar');
  });
});

it('never puts two strength trainings on one day, however much time the days have', async () => {
  const app = await started(FOUR_DAYS, (a) => ({ ...a, dailyTimeBudgetEnabled: false }));
  const { weeks } = app.accept(app.wish(2).draft);
  expect(most(weeks, 2)).toBe(true);
  expect(weeks.every((w) => w.dates === w.count)).toBe(true);
});
