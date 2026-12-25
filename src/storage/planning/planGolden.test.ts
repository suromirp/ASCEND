import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import {
  wipeAllData, seedIfEmpty, syncProgramHorizon, MetaRepo, ProgramsRepo, PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo, TrainingGoalsRepo, SettingsRepo,
} from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { buildClosing, closingView, directionStartAfter, GOAL_CLOSING_TEXT } from '../../engine/goals/goalClosing';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { wavesConsentPatch } from '../../engine/goals/noGoalWaves';
import type { GoalClosingNext, TrainingGoal } from '../../models/goals';
import { progressionTarget } from '../../engine/planning/programProgression';
import { resolveEffectiveFullDuration, withDurationScope } from '../../engine/planning/substitutions';
import { resolveStartBuild } from '../../engine/planning/beginnerStart';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { SessionLog } from '../../models/training';

// Guards that the plan of 52 weeks and its phases stay exactly the same in a few fixed situations. Update the
// snapshot only for a deliberate change of the planning, and explain in the commit why the plan differs. Made-up
// data.

const TODAY = '2026-10-26';
const WEEKS = 52;

// Ids are random, so the key is the date plus the session.
async function capture(day = TODAY): Promise<string> {
  const program = (await ProgramsRepo.getAll())[0];
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const from = mondayOfWeek(day);
  const until = addDays(from, WEEKS * 7 - 1);
  const rows = (await PlannedSessionsRepo.getAll())
    .filter((s) => s.scheduledDate >= from && s.scheduledDate <= until)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order || a.templateId.localeCompare(b.templateId));
  // The build of the start as it is stored; the other registers stay empty.
  const build = resolveStartBuild(await SettingsRepo.get());
  const lines = rows.map((s) => {
    const t = templates.get(s.templateId);
    const live = s.status !== 'skipped' && t;
    const eff = live ? withDurationScope({ startBuild: build }, () => resolveEffectiveFullDuration(t, s.scheduledDate, program)) : '-';
    const kg = live ? progressionTarget(t, program, s.scheduledDate)?.step.backpackKg ?? '-' : '-';
    return [s.scheduledDate, s.templateId, s.status, s.lock?.by ?? '-', s.plannedMinutes ?? '-', `eff=${eff}`, `kg=${kg}`, s.raceBlock ? 'race' : '', s.leave ? 'leave' : ''].join(' ').trim();
  });
  const phases = program ? program.phases.map((p) => `${p.order} ${p.id} ${p.name} weken=${p.weekCount}`) : ['geen programma'];
  return [`programma start=${program?.startDate} packTargetKg=${program?.packTargetKg ?? '-'}`, ...phases, `sessies=${rows.length}`, ...lines].join('\n');
}

async function firstPlan(answers: StartAnswers): Promise<void> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const input: HorizonChangeInput = {
    title: setup.title, why: 'Golden.', explanation: 'Golden.', trigger: 'goal_created',
    program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  };
  expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
}

function log(id: string, daysAgo: number, over: Partial<SessionLog>): SessionLog {
  const d = addDays(TODAY, -daysAgo);
  return { id, templateId: 'tpl_easy_run', type: 'cardio', completedDate: d, completedAt: `${d}T10:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual', ...over };
}

describe('golden: the planning of fixed situations', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
  });
  afterEach(() => vi.useRealTimers());

  it('A: existing user, multi-day trek with interim goal 10 km and rest day', async () => {
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-golden', seedProgram: true });
    const main = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...main, status: 'active', targetDate: '2027-07-25' } as TrainingGoal);
    const race = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13' }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`).goals[0];
    await TrainingGoalsRepo.put({ ...race, id: 'goal-golden-10k' });
    await SettingsRepo.set({ restDay: 1 });
    await SessionLogsRepo.put(log('golden-strength', 3, { templateId: 'tpl_upper_a', type: 'strength', durationMinutes: 55 }));
    await SessionLogsRepo.put(log('golden-longrun', 9, { templateId: 'tpl_long_run', type: 'hiking', sport: 'running', durationMinutes: 80, outdoorData: { source: 'manual' as const, durationMinutes: 80, distanceKm: 12, elevationGainM: 250 } }));
    await SessionLogsRepo.put(log('golden-hike', 16, { templateId: 'tpl_mountain_hike', type: 'hiking', sport: 'hiking', durationMinutes: 150, outdoorData: { source: 'manual' as const, durationMinutes: 150, distanceKm: 11, elevationGainM: 600, elevationLossM: 600 } }));
    await syncProgramHorizon();
    await syncProgramHorizon();
    expect(await MetaRepo.get('seeded')).toBe(true);
    expect(await capture()).toMatchSnapshot();
  });

  it('B: new user, fit without a goal, 4 days, strength on', async () => {
    await runBootMigrations({ build: 'test-golden' });
    await firstPlan({ ...defaultAnswers('fit'), daysPerWeek: 4 });
    await syncProgramHorizon();
    const out = await capture();
    expect(out).toMatchSnapshot();
    // Which mountain hikes the direction of staying fit gives.
    expect(out.split('\n').filter((l) => /tpl_mountain_hike|tpl_hike_day_one|tpl_ruck_walk/.test(l))).toMatchSnapshot('B: bergtochten en rugzak');
  });

  it('C: new user, running race 10 km, 4 days, strength on', async () => {
    await runBootMigrations({ build: 'test-golden' });
    await firstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 4 });
    await syncProgramHorizon();
    expect(await capture()).toMatchSnapshot();
  });

  it('D: existing user with the full programme, all goals archived (without a goal)', async () => {
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-golden', seedProgram: true });
    for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'archived' } as TrainingGoal);
    await SettingsRepo.set({ restDay: 1 });
    await SessionLogsRepo.put(log('golden-d-strength', 3, { templateId: 'tpl_upper_a', type: 'strength', durationMinutes: 55 }));
    await SessionLogsRepo.put(log('golden-d-run', 5, { durationMinutes: 40 }));
    await syncProgramHorizon();
    await syncProgramHorizon();
    const out = await capture();
    expect(out).toMatchSnapshot();
    // Whether a plan without a goal gets a mountain hike and a pack.
    expect(out.split('\n').filter((l) => /tpl_mountain_hike|tpl_hike_day_one|tpl_ruck_walk/.test(l))).toMatchSnapshot('D: bergtochten en rugzak');
  });

  it('E: like D, after Akkoord on neutral waves (engine/noGoalWaves.ts)', async () => {
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-golden', seedProgram: true });
    for (const g of await TrainingGoalsRepo.getAll()) await TrainingGoalsRepo.put({ ...g, status: 'archived' } as TrainingGoal);
    await SettingsRepo.set({ restDay: 1 });
    await SessionLogsRepo.put(log('golden-e-strength', 3, { templateId: 'tpl_upper_a', type: 'strength', durationMinutes: 55 }));
    await SessionLogsRepo.put(log('golden-e-run', 5, { durationMinutes: 40 }));
    await syncProgramHorizon();
    const input: HorizonChangeInput = { title: 'Golden.', why: 'Golden.', explanation: 'Golden.', trigger: 'direction_changed', settings: { noGoalWaves: 'agreed' } };
    expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
    await syncProgramHorizon();
    const out = await capture();
    expect(out).toMatchSnapshot();
    expect(out.split('\n').filter((l) => /tpl_mountain_hike|tpl_hike_day_one|tpl_ruck_walk/.test(l))).toMatchSnapshot('E: bergtochten en rugzak');
  });

  // The day after the goal, closed with "Akkoord" as `components/goals/ascend/useGoalClosing.tsx` asks it: with
  // staying fit, the direction from the Monday after the recovery and the consent for the waves come in the same
  // "Akkoord".
  async function closeOnDay(day: string, next: GoalClosingNext): Promise<void> {
    vi.setSystemTime(new Date(`${day}T08:00:00`));
    await syncProgramHorizon();
    const goal = (await TrainingGoalsRepo.getAll()).filter((g) => g.status === 'active' && g.targetDate && g.targetDate < day)
      .sort((a, b) => b.targetDate!.localeCompare(a.targetDate!))[0];
    const closing = buildClosing({ goal, outcome: 'done', next, today: day, now: `${day}T08:00:00.000Z` });
    const settings = next === 'direction' ? { direction: 'maintain' as const, directionStart: directionStartAfter(closing.recovery, day), ...wavesConsentPatch } : undefined;
    const input: HorizonChangeInput = {
      title: 'Golden.', why: GOAL_CLOSING_TEXT.proposalWhy, explanation: GOAL_CLOSING_TEXT.proposalExplanation, trigger: 'goal_closed',
      goals: [{ ...goal, status: 'completed', closing, updatedAt: `${day}T08:00:00.000Z` }], ...(settings ? { settings } : {}),
    };
    expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(await computeHorizonPlan(input))).status);
    await syncProgramHorizon();
  }

  it('F: like C, the day after the 10 km closed with Fit blijven', async () => {
    await runBootMigrations({ build: 'test-golden' });
    await firstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 4 });
    await syncProgramHorizon();
    // The proposal as the sheet shows it the day after the race, and the plan before it.
    const day = '2027-03-14';
    vi.setSystemTime(new Date(`${day}T08:00:00`));
    await syncProgramHorizon();
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active' && g.targetDate === '2027-03-13')!;
    const templates = await SessionTemplatesRepo.getAll();
    const byId = new Map(templates.map((t) => [t.id, t]));
    const before = await PlannedSessionsRepo.getAll();
    const until = buildClosing({ goal, outcome: 'done', next: 'direction', today: day, now: `${day}T08:00:00.000Z` }).recovery!.until;
    const view = closingView({ goal, goals: await TrainingGoalsRepo.getAll(), result: {}, outcome: 'done', next: 'direction', today: day, planned: before, templates });
    await closeOnDay(day, 'direction');
    expect((await SettingsRepo.get()).noGoalWaves).toBe('agreed');
    expect(await capture(day)).toMatchSnapshot();
    const after = await PlannedSessionsRepo.getAll();
    const inRecovery = (list: typeof before) => list.filter((s) => s.status === 'planned' && s.scheduledDate >= day && s.scheduledDate <= until);
    // The proposal and the card after "Akkoord" give the same count.
    const gone = inRecovery(before).length - inRecovery(after).length;
    expect(gone).toBeGreaterThan(0);
    expect(view.proposalLines[0]).toMatch(new RegExp(`^${gone} ${gone === 1 ? 'training vervalt' : 'trainingen vervallen'}\\.`));
    // No heavy leg strength during the recovery, not even a short one.
    expect(inRecovery(after).filter((s) => byId.get(s.templateId)!.type === 'strength' && isLegHeavyTemplate(byId.get(s.templateId)!))).toEqual([]);
    // The first week after the recovery is not heavier than without closing: up to its Sunday no long run lasts
    // longer than it did before "Akkoord".
    const program = (await ProgramsRepo.getAll())[0];
    const minutes = (s: (typeof before)[number]) => s.plannedMinutes ?? resolveEffectiveFullDuration(byId.get(s.templateId)!, s.scheduledDate, program);
    const longRuns = (list: typeof before) => new Map(list.filter((s) => s.templateId === 'tpl_long_run' && s.status === 'planned' && s.scheduledDate >= day && s.scheduledDate <= addDays(mondayOfWeek(until), 13)).map((s) => [s.scheduledDate, minutes(s)]));
    const was = longRuns(before);
    for (const [date, min] of longRuns(after)) expect(min, date).toBeLessThanOrEqual(was.get(date) ?? Infinity);
  });

  it('G: like A, the day after the trek closed with Niets plannen', async () => {
    await seedIfEmpty();
    await runBootMigrations({ build: 'test-golden', seedProgram: true });
    const main = (await TrainingGoalsRepo.getAll())[0];
    await TrainingGoalsRepo.put({ ...main, status: 'active', targetDate: '2027-07-25' } as TrainingGoal);
    const race = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13' }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`).goals[0];
    await TrainingGoalsRepo.put({ ...race, id: 'goal-golden-10k' });
    await SettingsRepo.set({ restDay: 1 });
    await syncProgramHorizon();
    await syncProgramHorizon();
    await TrainingGoalsRepo.put({ ...(await TrainingGoalsRepo.getAll()).find((g) => g.id === 'goal-golden-10k')!, status: 'completed' } as TrainingGoal);
    const day = addDays('2027-07-25', 1);
    vi.setSystemTime(new Date(`${day}T08:00:00`));
    await syncProgramHorizon();
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active' && g.targetDate === '2027-07-25')!;
    const until = buildClosing({ goal, outcome: 'done', next: 'stop', today: day, now: `${day}T08:00:00.000Z` }).recovery!.until;
    const before = await PlannedSessionsRepo.getAll();
    const view = closingView({ goal, goals: await TrainingGoalsRepo.getAll(), result: {}, outcome: 'done', next: 'stop', today: day, planned: before, templates: await SessionTemplatesRepo.getAll() });
    await closeOnDay(day, 'stop');
    // The same count in the proposal and on the card, also with trainings on the rest days.
    const inRecovery = (list: typeof before) => list.filter((s) => s.status === 'planned' && s.scheduledDate >= day && s.scheduledDate <= until);
    // Before "Akkoord" the plan ended on the day of the trek, so nothing drops and there is no line about it.
    const kept = new Set(inRecovery(await PlannedSessionsRepo.getAll()).map((s) => s.id));
    const gone = inRecovery(before).filter((s) => !kept.has(s.id)).length;
    expect(gone).toBe(0);
    expect(view.proposalLines.some((l) => /vervall?(t|en)\b/.test(l))).toBe(false);
    expect((await SettingsRepo.get()).noGoalWaves).toBeUndefined();
    expect((await ProgramsRepo.getAll())[0].phases.some((p) => p.id === 'phase_golf')).toBe(false);
    expect(await capture(day)).toMatchSnapshot();
  });
});
