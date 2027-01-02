// @vitest-environment happy-dom
import { createElement, useCallback, useState } from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The screen on the real planning and storage: one Akkoord stores the goal and the block, the screen says what is
// stored, and one "Ongedaan maken" takes both back. Made-up dates and weights.
const app: Record<string, unknown> = {};
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app }));

const block = vi.hoisted(() => ({ fails: false as false | 'clean' | 'half', steals: false }));
vi.mock('../../../storage/forge/strengthBlockAccept', async (original) => {
  const real = await original<typeof import('../../../storage/forge/strengthBlockAccept')>();
  return { ...real, acceptStrengthBlock: async (...args: Parameters<typeof real.acceptStrengthBlock>) => (block.steals && (app.steal as () => void)(), block.fails ? { saved: false, undone: block.fails === 'clean', note: block.fails === 'clean' ? real.ACCEPT_FAILED : real.ACCEPT_FAILED_HALF } : real.acceptStrengthBlock(...args)) };
});

import { buildGoalDraft } from '../../../engine/goals/goalDraft';
import { buildFirstPlan, defaultAnswers } from '../../../engine/planning/firstPlan';
import { activeStrengthStrategy } from '../../../engine/forge/program/strengthProgram';
import type { RecentPlanChange } from '../../../models/planChange';
import type { TrainingGoal } from '../../../models/goals';
import type { SessionLog } from '../../../models/training';
import { DEFAULT_GOAL_ENGINE_CONFIG } from '../../../models/goalEngineConfig';
import { useHorizonActions } from '../../../state/horizonActions';
import { usePlanChangeActions } from '../../../state/planChangeActions';
import { primePlanningRegisters } from '../../../state/planningSync';
import { useStrengthAndReplan } from '../../../state/strengthAndReplan';
import { runBootMigrations } from '../../../storage/core/bootMigrations';
import {
  GoalEngineConfigRepo, GoalMilestonesRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo,
  syncProgramHorizon, TrainingGoalsRepo, wipeAllData,
} from '../../../storage/core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../../../storage/planning/horizonPlan';
import { ACCEPT_FAILED_HALF } from '../../../storage/forge/strengthBlockAccept';
import { strongerGoalText } from '../../../text/strongerGoal';
import { addDays } from '../../../utils/dates';
import { useGoalInputs } from '../ascend/useGoalInputs';
import { StrongerGoalScreen } from './StrongerGoalScreen';

const TODAY = '2027-01-04';
const deps = { prime: primePlanningRegisters };
const none = () => undefined;
const told: { done: string[]; closed: number } = { done: [], closed: 0 };
const onDone = (note: string) => { told.done.push(note); };
const onClose = () => { told.closed += 1; };

async function stored() {
  const [trainingGoals, goalMilestones, plannedSessions, templates, settings, programs, sessionLogs, strengthProgramStrategies, goalEngineConfig] = await Promise.all([
    TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(), PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SettingsRepo.get(), ProgramsRepo.getAll(), SessionLogsRepo.getAll(),
    StrengthProgramStrategiesRepo.getAll(), GoalEngineConfigRepo.get(),
  ]);
  return { trainingGoals, goalMilestones, plannedSessions, templates, settings, program: programs[0], sessionLogs, strengthProgramStrategies, goalEngineConfig: goalEngineConfig ?? DEFAULT_GOAL_ENGINE_CONFIG };
}
type Stored = Awaited<ReturnType<typeof stored>>;

// The app's own actions on the real storage, with one notice as the app keeps it.
function App({ first, goal }: { first: Stored; goal?: TrainingGoal }) {
  const [data, setData] = useState(first);
  const [recentChange, setRecentChange] = useState<RecentPlanChange | null>(null);
  const refresh = useCallback(async () => { setData(await stored()); }, []);
  const horizon = useHorizonActions({ setRecentChange, setStorageNotice: none, refresh });
  const strength = useStrengthAndReplan({ setRecentChange, setPlannerAdvice: none, refresh });
  const changes = usePlanChangeActions({ setGoalEngineConfig: none, setSettings: none, setRecentChange, recentChange, setAdviceResponses: none, refresh });
  Object.assign(app, {
    ...data, leavePeriods: [], declinedAdviceIds: new Set(), goalOverviews: [], loading: false, bootError: null, refresh, recentChange,
    // Another notice takes the place of the goal's, as a second change in the app would.
    steal: () => setRecentChange({ id: 'change_other', title: 'Iets anders', lines: [], why: '', before: [], addedIds: [], createdAt: `${TODAY}T08:00:00.000Z` } as unknown as RecentPlanChange),
    planHorizonChange: horizon.planHorizonChangeImpl, applyHorizonPlan: horizon.applyHorizonPlanImpl, activateStrengthProgram: strength.activateStrengthProgram, undoRecentChange: changes.undoRecentChange,
    updateSettings: async (patch: Parameters<typeof SettingsRepo.set>[0], write?: Parameters<typeof SettingsRepo.set>[1]) => { const next = await SettingsRepo.set(patch, write); await refresh(); return next; },
  });
  // A new element every time, as a context would render its readers again.
  return createElement(Host, { goal });
}
function Host({ goal }: { goal?: TrainingGoal }) {
  const { newGoalInput, changedGoalInput } = useGoalInputs(TODAY);
  return createElement(StrongerGoalScreen, { goal, asksBeginner: () => false, inputFor: (next: TrainingGoal, b: boolean | undefined) => (goal ? changedGoalInput(goal, next, b) : newGoalInput(next, b)), onDone, declined: 'Niets toegevoegd.', onClose });
}
const open = async (goal?: TrainingGoal) => render(createElement(App, { first: await stored(), goal }));

// Two weeks of squats and presses, with list ids as Forge stores them.
const sets = (kg: number, reps: number) => Array.from({ length: 3 }, () => ({ reps, weightKg: kg, rir: 2 }));
const log = (i: number, date: string, squat: number): SessionLog => ({
  id: `log_${i}`, templateId: 'tpl_x', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00Z`, variant: 'full', durationMinutes: 60, source: 'manual',
  strengthData: [{ exerciseId: 'back-squat', exerciseName: 'Barbell Back Squat', sets: sets(squat, 5) }, { exerciseId: 'bench-press', exerciseName: 'Barbell Bench Press', sets: sets(60, 8) }],
} as unknown as SessionLog);

async function start(): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('improve'), daysPerWeek: 4, beginner: false }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
  void _type; void _date;
  const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } } as HorizonChangeInput, deps);
  await applyHorizonPlanNow(plan, deps);
  for (let i = 0; i < 2; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
  await SessionLogsRepo.put(log(0, addDays(TODAY, -10), 77.5));
  await SessionLogsRepo.put(log(1, addDays(TODAY, -3), 80));
}

const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement;
const ready = () => waitFor(() => { expect(button('Akkoord').disabled).toBe(false); expect(document.querySelector('[aria-busy=true]')).toBeNull(); }, { timeout: 30000 });
const text = () => (document.body.textContent ?? '').replace(/\u00a0/g, ' ');
const rows = async () => JSON.stringify((await PlannedSessionsRepo.getAll()).sort((a, b) => a.id.localeCompare(b.id)));

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  sessionStorage.clear();
  block.fails = false;
  block.steals = false;
  told.done = [];
  told.closed = 0;
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
  await start();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Sterker worden: one Akkoord, one undo', () => {
  it('stores the goal with the steps you kept and a block for maximal strength, and takes both back', async () => {
    const before = { rows: await rows(), goals: await TrainingGoalsRepo.getAll(), strategies: await StrengthProgramStrategiesRepo.getAll(), model: (await SettingsRepo.get()).strengthModel };
    await open();
    await ready();
    const shown = text();
    // The steps come from the logs: the heaviest set, and the first weight above it the meter does not call reached
    // (the sets had two reps left, so one step up is already within reach).
    expect(shown).toContain('Barbell Back Squat');
    expect(shown).toContain(strongerGoalText.steps.now('80 kg'));
    expect(shown).toContain('85 kg');
    // The bar says what Akkoord does, in two sentences at most.
    expect(shown).toContain(strongerGoalText.bar.runsLength);
    expect(shown).not.toContain(strongerGoalText.bar.runsStay);
    // Leave the bench press out.
    fireEvent.click([...document.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent?.includes('Barbell Bench Press'))!);
    await ready();
    await act(async () => { fireEvent.click(button('Akkoord')); });
    await waitFor(async () => expect((await SettingsRepo.get()).strengthModel?.strengthAim).toBe('kracht'), { timeout: 30000 });

    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.kind === 'stronger')!;
    expect(goal.details?.strengthTargets).toEqual([{ exercise: 'Barbell Back Squat', kg: 85, reps: 5 }]);
    const block = activeStrengthStrategy(await StrengthProgramStrategiesRepo.getAll())!;
    // The screen promised this many times a week.
    expect(shown).toContain(`${block.sessionsPerWeek}${strongerGoalText.perWeek}`);

    // One notice for both, and its undo puts the goal, the block, the settings and the rows back.
    await waitFor(() => expect((app.recentChange as RecentPlanChange | null)?.blockUndo).toBeTruthy(), { timeout: 30000 });
    const notice = app.recentChange as RecentPlanChange;
    await waitFor(() => expect(told.closed).toBe(1), { timeout: 30000 });
    expect(told.done).toHaveLength(1);
    expect(notice.goalsAdded).toEqual([goal.id]);
    expect(notice.title).toBe(strongerGoalText.notice.title);
    // The goal shortened runs, so the folded notice may not say the planning stays the same.
    expect(notice.lines.length).toBeGreaterThan(1);
    expect(notice.summary ?? '').not.toMatch(/verandert niet|hoefde niet/);
    const blockRecord = notice.blockUndo!.joined!.id;
    await act(async () => { await (app.undoRecentChange as () => Promise<void>)(); });
    expect(app.recentChange).toBeNull();
    // Both records of this Akkoord are reverted in the change log.
    const reverted = (await PlanChangeProposalsRepo.getAll()).map((p) => p.revertsProposalId).filter(Boolean);
    expect(reverted).toEqual(expect.arrayContaining([notice.id, blockRecord]));
    expect(await TrainingGoalsRepo.getAll()).toEqual(before.goals);
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual(before.strategies);
    expect((await SettingsRepo.get()).strengthModel).toEqual(before.model);
    expect(await rows()).toBe(before.rows);
  }, 120000);

  it('a block that cannot be stored takes the goal back and says so', async () => {
    const before = { rows: await rows(), goals: await TrainingGoalsRepo.getAll(), strategies: await StrengthProgramStrategiesRepo.getAll(), settings: await SettingsRepo.get() };
    block.fails = 'clean';
    await open();
    await ready();
    await act(async () => { fireEvent.click(button('Akkoord')); });
    await waitFor(() => expect(text()).toContain(strongerGoalText.blockFailed), { timeout: 30000 });
    expect(app.recentChange).toBeNull();
    expect(await TrainingGoalsRepo.getAll()).toEqual(before.goals);
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual(before.strategies);
    expect(await SettingsRepo.get()).toEqual(before.settings);
    expect(await rows()).toBe(before.rows);
  }, 120000);

  it('the stored goal opens on its own steps, and another step alone leaves the block and the trainings alone', async () => {
    await open();
    await ready();
    await act(async () => { fireEvent.click(button('Akkoord')); });
    await waitFor(() => expect((app.recentChange as RecentPlanChange | null)?.blockUndo).toBeTruthy(), { timeout: 30000 });
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.kind === 'stronger')!;
    const before = { rows: await rows(), strategies: await StrengthProgramStrategiesRepo.getAll(), model: (await SettingsRepo.get()).strengthModel };
    cleanup();
    await open(goal);
    await waitFor(() => expect(document.querySelectorAll('button[aria-pressed=true]')).toHaveLength(2), { timeout: 30000 });
    fireEvent.click([...document.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent?.includes('Barbell Bench Press'))!);
    await ready();
    expect(text()).toContain(strongerGoalText.bar.stepsOnly);
    await act(async () => { fireEvent.click(button('Akkoord')); });
    await waitFor(async () => expect((await TrainingGoalsRepo.getAll()).find((g) => g.id === goal.id)!.details?.strengthTargets).toEqual([{ exercise: 'Barbell Back Squat', kg: 85, reps: 5 }]), { timeout: 30000 });
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual(before.strategies);
    expect((await SettingsRepo.get()).strengthModel).toEqual(before.model);
    expect(await rows()).toBe(before.rows);
    // The screen tells the page and closes; wait for it, so nothing of this Akkoord runs into the next test.
    await waitFor(() => expect(told.closed).toBe(2), { timeout: 30000 });
  }, 120000);

  it('a block that is half stored closes the screen on a sentence that the goal stands, so it cannot be added twice', async () => {
    block.fails = 'half';
    await open();
    await ready();
    await act(async () => { fireEvent.click(button('Akkoord')); });
    await waitFor(() => expect(told.done).toEqual([strongerGoalText.blockHalf]), { timeout: 30000 });
    await waitFor(() => expect(told.closed).toBe(1), { timeout: 30000 });
    expect(ACCEPT_FAILED_HALF).not.toBe(strongerGoalText.blockHalf);
    expect((await TrainingGoalsRepo.getAll()).filter((g) => g.kind === 'stronger')).toHaveLength(1);
    // The goal's own notice still takes the goal back.
    expect((app.recentChange as RecentPlanChange).goalsAdded).toHaveLength(1);
  }, 120000);

  it('a changed goal whose notice is gone closes on a sentence that the change stands', async () => {
    await open();
    await ready();
    await act(async () => { fireEvent.click(button('Akkoord')); });
    await waitFor(() => expect((app.recentChange as RecentPlanChange | null)?.blockUndo).toBeTruthy(), { timeout: 30000 });
    await waitFor(() => expect(told.closed).toBe(1), { timeout: 30000 });
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.kind === 'stronger')!;
    cleanup();
    await open(goal);
    await waitFor(() => expect(document.querySelectorAll('button[aria-pressed=true]')).toHaveLength(2), { timeout: 30000 });
    fireEvent.click([...document.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent?.includes('Barbell Bench Press'))!);
    // Another number of trainings brings the block along.
    fireEvent.click(button(strongerGoalText.week.adjust) ?? [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(strongerGoalText.week.adjust))!);
    const steppers = [strongerGoalText.week.lessTimes, strongerGoalText.week.moreTimes].map((l) => document.querySelector(`button[aria-label="${l}"]`) as HTMLButtonElement);
    fireEvent.click(steppers.find((b) => b && !b.disabled)!);
    await ready();
    block.fails = 'clean';
    block.steals = true;
    await act(async () => { fireEvent.click(button('Akkoord')); });
    await waitFor(() => expect(told.done.at(-1)).toBe(strongerGoalText.changeStays), { timeout: 30000 });
    expect((await TrainingGoalsRepo.getAll()).find((g) => g.id === goal.id)!.details?.strengthTargets).toHaveLength(1);
    await waitFor(() => expect(told.closed).toBe(2), { timeout: 30000 });
  }, 120000);

  it('a goal with a date can lose it', async () => {
    const dated = buildGoalDraft({ id: 'dated', now: `${TODAY}T08:00:00.000Z`, tile: 'stronger', details: {}, date: addDays(TODAY, 70), name: 'Sterker', priority: 'verkenning', order: 5 });
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [dated] } as HorizonChangeInput, deps), deps);
    await primePlanningRegisters();
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.id === 'dated')!;
    expect(goal.targetDate).toBe(addDays(TODAY, 70));
    await open(goal);
    await waitFor(() => expect([...document.querySelectorAll('button[aria-expanded]')].some((b) => b.textContent?.startsWith(strongerGoalText.when))).toBe(true), { timeout: 30000 });
    fireEvent.click([...document.querySelectorAll('button[aria-expanded]')].find((b) => b.textContent?.startsWith(strongerGoalText.when))!);
    fireEvent.click(button(strongerGoalText.noDate));
    await ready();
    await act(async () => { fireEvent.click(button('Akkoord')); });
    await waitFor(async () => expect((await TrainingGoalsRepo.getAll()).find((g) => g.id === 'dated')!.targetDate).toBeUndefined(), { timeout: 30000 });
  }, 120000);
});
