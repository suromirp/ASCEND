// @vitest-environment happy-dom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The screen on the real planning and storage: what it says must be what is stored after Akkoord. Made-up dates.
let app: Record<string, unknown> = {};
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app }));

import { buildGoalDraft, detailsFromGoal } from '../../../engine/goals/goalDraft';
import { buildFirstPlan, defaultAnswers } from '../../../engine/planning/firstPlan';
import { plannedMinutesOf } from '../../../engine/planning/substitutions';
import { templateSport } from '../../../engine/history/sports';
import type { TrainingGoal } from '../../../models/goals';
import { primePlanningRegisters } from '../../../state/planningSync';
import { runBootMigrations } from '../../../storage/core/bootMigrations';
import { GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../../../storage/core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput, type HorizonPlan } from '../../../storage/planning/horizonPlan';
import { ladderText } from '../../../text/ladder';
import { runGoalText } from '../../../text/runGoal';
import { trekGoalText } from '../../../text/trekGoal';
import { addDays } from '../../../utils/dates';
import { useGoalInputs } from '../ascend/useGoalInputs';
import { TrekGoalScreen } from './TrekGoalScreen';

const onDone = vi.fn();
const TODAY = '2027-01-04';
const deps = { prime: primePlanningRegisters };

async function load(): Promise<void> {
  const [trainingGoals, goalMilestones, plannedSessions, templates, settings, programs] = await Promise.all([TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(), PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), SettingsRepo.get(), ProgramsRepo.getAll()]);
  app = {
    trainingGoals, goalMilestones, plannedSessions, templates, settings, program: programs[0], sessionLogs: [], leavePeriods: [], declinedAdviceIds: new Set(),
    planHorizonChange: (input: HorizonChangeInput, draw?: { roadTo: string }) => computeHorizonPlan(input, { ...deps, ...draw }),
    applyHorizonPlan: async (plan: HorizonPlan) => (await applyHorizonPlanNow(plan, deps)).status,
  };
}
function Host({ goal, asks = false }: { goal?: TrainingGoal; asks?: boolean }) {
  const { newGoalInput, changedGoalInput } = useGoalInputs(TODAY);
  return createElement(TrekGoalScreen, { goal, asksBeginner: () => asks, inputFor: (next: TrainingGoal, b: boolean | undefined) => (goal ? changedGoalInput(goal, next, b) : newGoalInput(next, b)), onDone, onClose: () => undefined, declined: '' });
}
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.querySelector('[data-choice]') ?? b).textContent?.trim() === label) as HTMLButtonElement;
const row = (label: string) => [...document.querySelectorAll('button[aria-expanded]')].find((b) => b.textContent?.startsWith(label))!;
const ready = () => waitFor(() => { expect(button('Akkoord').disabled).toBe(false); expect(document.querySelector('[aria-busy=true]')).toBeNull(); }, { timeout: 20000 });
const text = () => (document.body.textContent ?? '').replace(/\u00a0/g, ' ');
async function agree(): Promise<void> {
  await act(async () => { fireEvent.click(button('Akkoord')); });
  await waitFor(() => expect(button('Akkoord')).toBeTruthy(), { timeout: 20000 });
  await primePlanningRegisters();
}
/** The longest hike before you leave, read as Week does. */
async function longestHike(leave: string): Promise<string> {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  const minutes = Math.max(...(await PlannedSessionsRepo.getAll())
    .filter((s) => s.status !== 'skipped' && s.scheduledDate >= TODAY && s.scheduledDate < addDays(leave, -5) && templateSport(templates.get(s.templateId)!) === 'hiking')
    .map((s) => plannedMinutesOf(s, templates.get(s.templateId)!, program)));
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}
const openAll = () => fireEvent.click(row(trekGoalText.all));
const pick = async (title: string, choice: string) => { fireEvent.click(row(title)); fireEvent.click(button(choice)); await ready(); };

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
  const setup = buildFirstPlan({ ...defaultAnswers('improve'), daysPerWeek: 4, beginner: false }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
  void _type; void _date;
  const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } } as HorizonChangeInput, deps);
  await applyHorizonPlanNow(plan, deps);
  for (let i = 0; i < 2; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
  await load();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the trek screen and what is stored', () => {
  it('a beginner who starts with walking and jogging never reads that it is running', async () => {
    render(createElement(Host, { asks: true }));
    expect(button('Akkoord').disabled).toBe(true);
    fireEvent.click(button(ladderText.ask.fresh));
    await ready();
    openAll();
    expect(text()).toMatch(/wandel je en jog je rustig|van wandelen en rustig joggen naar hardlopen|weken beginnen je bergtochten/);
    expect(text()).not.toMatch(/weken loop je hard/);
  }, 60000);

  it('another pack on a trek without a route is said above Akkoord and in the list', async () => {
    const goal = buildGoalDraft({ id: 'old', now: '', tile: 'trek', details: { shelter: 'tent', packKg: 14 }, date: addDays(TODAY, 138), name: 'Tocht', priority: 'top', order: 0 });
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [goal] } as HorizonChangeInput, deps), deps);
    await primePlanningRegisters();
    await load();
    render(createElement(Host, { goal }));
    await waitFor(() => expect(text()).toContain(runGoalText.bar.same), { timeout: 20000 });
    await pick(trekGoalText.pack, '16 kg');
    openAll();
    expect(text()).toContain(runGoalText.bar.hikes);
    expect(text()).toContain('Je zwaarste rugzak op een bergtocht gaat van 15 kg naar 17 kg.');
    await agree();
    expect(onDone).toHaveBeenCalledWith(runGoalText.bar.hikesStored);
  }, 60000);

  it('a new trek: the same longest hike and goal; then it opens unchanged, and more days change only what follows from them', async () => {
    render(createElement(Host, {}));
    await ready();
    // As Top the plan itself runs up to the day you leave.
    openAll();
    await pick(runGoalText.importance, 'Top');
    const shown = text();
    await agree();
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.kind === 'trek_tent')!;
    expect(detailsFromGoal(goal)).toMatchObject({ days: 5, distanceKm: 75, gainM: 3500, lossM: 3500, packKg: 14, shelter: 'tent' });
    expect(shown).toContain(`${await longestHike(goal.targetDate!)}${trekGoalText.facts.hour}`);

    cleanup();
    await load();
    render(createElement(Host, { goal }));
    await waitFor(() => expect(text()).toContain(runGoalText.bar.same), { timeout: 20000 });
    await pick(trekGoalText.days, '7');
    openAll();
    const longer = text();
    await agree();
    const after = (await TrainingGoalsRepo.getAll()).find((g) => g.id === goal.id)!;
    expect(after).toMatchObject({ targetDate: goal.targetDate, name: goal.name, priority: goal.priority, details: { days: 7, distanceKm: 105, gainM: 4900 } });
    expect(after.requirements.find((r) => r.kind === 'consecutiveDays')?.target?.amount).toBe(7);
    expect(longer).toContain(`${await longestHike(after.targetDate!)}${trekGoalText.facts.hour}`);
  }, 60000);
});
