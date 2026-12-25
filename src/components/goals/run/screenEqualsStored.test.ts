// @vitest-environment happy-dom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The screen on the real planning and storage: what it says must be what is stored after Akkoord. Made-up dates.
let app: Record<string, unknown> = {};
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app }));

import { buildFirstPlan, defaultAnswers } from '../../../engine/planning/firstPlan';
import { plannedMinutesOf } from '../../../engine/planning/substitutions';
import { buildGoalDraft } from '../../../engine/goals/goalDraft';
import { templateSport } from '../../../engine/history/sports';
import type { TrainingGoal } from '../../../models/goals';
import { primePlanningRegisters } from '../../../state/planningSync';
import { runBootMigrations } from '../../../storage/core/bootMigrations';
import { GoalMilestonesRepo, PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SettingsRepo, syncProgramHorizon, TrainingGoalsRepo, wipeAllData } from '../../../storage/core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput, type HorizonPlan } from '../../../storage/planning/horizonPlan';
import { runGoalText } from '../../../text/runGoal';
import { addDays, formatWeekdayDayMonthNL } from '../../../utils/dates';
import { useGoalInputs } from '../ascend/useGoalInputs';
import { BOTH_NOTE } from '../horizonOutcome';
import { RunGoalScreen } from './RunGoalScreen';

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
async function start(): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('improve'), daysPerWeek: 4, beginner: false }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
  void _type; void _date;
  const plan = await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } } as HorizonChangeInput, deps);
  await applyHorizonPlanNow(plan, deps);
  for (let i = 0; i < 2; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
}
function Host({ goal }: { goal?: TrainingGoal }) {
  const { newGoalInput, changedGoalInput } = useGoalInputs(TODAY);
  return createElement(RunGoalScreen, { goal, asksBeginner: () => false, inputFor: (next: TrainingGoal, b: boolean | undefined) => (goal ? changedGoalInput(goal, next, b) : newGoalInput(next, b)), onDone: () => undefined, onClose: () => undefined, declined: '' });
}
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement;
const row = (label: string) => [...document.querySelectorAll('button[aria-expanded]')].find((b) => b.textContent?.startsWith(label))!;
const ready = () => waitFor(() => { expect(button('Akkoord').disabled).toBe(false); expect(document.querySelector('[aria-busy=true]')).toBeNull(); }, { timeout: 20000 });
const text = () => (document.body.textContent ?? '').replace(/\u00a0/g, ' ');
async function agree(): Promise<void> {
  await act(async () => { fireEvent.click(button('Akkoord')); });
  await waitFor(() => expect(button('Akkoord')).toBeTruthy(), { timeout: 20000 });
  await primePlanningRegisters();
}
// The longest run before the race week, read as Week does.
async function longestStored(raceDate: string) {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return (await PlannedSessionsRepo.getAll())
    .filter((s) => s.status !== 'skipped' && s.templateId !== 'tpl_race' && s.scheduledDate >= TODAY && s.scheduledDate < addDays(raceDate, -6) && templateSport(templates.get(s.templateId)!) === 'running')
    .map((s) => ({ minutes: plannedMinutesOf(s, templates.get(s.templateId)!, program), date: s.scheduledDate }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .reduce((a, b) => (b.minutes > a.minutes ? b : a));
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
  await start();
  await load();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the screen and what is stored', () => {
  it('a new 10 km: the same longest training, day and goal; then the same goal opens and changes', async () => {
    render(createElement(Host, {}));
    await ready();
    const shown = text();
    await agree();
    const goal = (await TrainingGoalsRepo.getAll()).find((g) => g.kind === 'run_race')!;
    const longest = await longestStored(goal.targetDate!);
    expect(shown).toContain(`${runGoalText.longest}${longest.minutes}min${formatWeekdayDayMonthNL(longest.date)}`);
    expect(goal.details).toEqual({ variant: '10k', distanceKm: 10 });

    cleanup();
    await load();
    render(createElement(Host, { goal }));
    await waitFor(() => expect(text()).toContain(runGoalText.bar.same), { timeout: 20000 });
    expect(text()).toContain(`${runGoalText.longest}${longest.minutes}min${formatWeekdayDayMonthNL(longest.date)}`);
    fireEvent.click(row(runGoalText.when));
    fireEvent.change(document.querySelector('input[type=date]')!, { target: { value: addDays(goal.targetDate!, 14) } });
    await ready();
    const moved = text();
    await agree();
    const after = (await TrainingGoalsRepo.getAll()).find((g) => g.id === goal.id)!;
    const { updatedAt: _a, targetDate, ...rest } = after;
    const { updatedAt: _b, targetDate: _c, ...was } = goal;
    expect(targetDate).toBe(addDays(goal.targetDate!, 14));
    expect(rest).toEqual(was);
    const next = await longestStored(targetDate!);
    expect(moved).toContain(`${runGoalText.longest}${next.minutes}min${formatWeekdayDayMonthNL(next.date)}`);
  }, 60000);

  it('two halves close together: the label and the calmer days are those of the plan', async () => {
    const first = buildGoalDraft({ id: 'first', now: '', tile: 'run_race', details: { variant: 'half' }, date: addDays(TODAY, 7 * 14 - 1), name: 'Eerste', priority: 'top', order: 0 });
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', goals: [first] } as HorizonChangeInput, deps), deps);
    await primePlanningRegisters();
    await load();
    render(createElement(Host, {}));
    // A new goal opens on a day that fits; one you pick close to the other race asks.
    await ready();
    expect(text()).not.toContain(runGoalText.clash.title);
    fireEvent.click(row(runGoalText.when));
    fireEvent.change(document.querySelector('input[type=date]')!, { target: { value: addDays(TODAY, 7 * 12 - 1) } });
    await waitFor(() => expect(text()).toContain(runGoalText.bar.clash), { timeout: 20000 });
    fireEvent.click(row(runGoalText.distance));
    fireEvent.click(button('Halve marathon'));
    fireEvent.click(row(runGoalText.when));
    fireEvent.change(document.querySelector('input[type=date]')!, { target: { value: addDays(TODAY, 7 * 17 - 1) } });
    fireEvent.click(row(runGoalText.importance));
    fireEvent.click(button('Top'));
    await waitFor(() => expect(text()).toContain(runGoalText.bar.clash), { timeout: 20000 });
    expect(text()).toContain(runGoalText.clash.title);
    expect(button('Akkoord').disabled).toBe(true);
    // Keeping both says what that means, and following the proposal again takes it back.
    fireEvent.click(button(runGoalText.clash.both));
    await waitFor(() => expect(text()).toContain(BOTH_NOTE), { timeout: 20000 });
    fireEvent.click(button(runGoalText.clash.advice));
    await waitFor(() => expect(text()).not.toContain(BOTH_NOTE), { timeout: 20000 });
    await ready();
    const label = row(runGoalText.importance).textContent;
    expect(text()).toContain(runGoalText.clash.lowered('Voortop'));
    await agree();
    const stored = (await TrainingGoalsRepo.getAll()).find((g) => g.id !== 'first' && g.kind === 'run_race')!;
    expect(stored.priority).toBe('voortop');
    expect(label).toContain('Voortop');
  }, 60000);
});
