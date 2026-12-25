// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { nl } from '../../../text/goals/nl';
import { defaultAnswers, type StartAnswers } from '../../../engine/planning/firstPlan';
import type { TrainingGoal } from '../../../models/goals';
import type { GoalView } from './useGoalViews';

vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ settings: {}, templates: [], sessionLogs: [], trainingGoals: [], goalMilestones: [], goalMilestoneProgress: [] }),
}));
vi.mock('../../goals/useHorizonChange', () => ({ useHorizonChange: () => ({ busy: false, propose: async () => undefined }) }));
vi.mock('../../planning/useRaceRoad', () => ({ useRaceRoad: () => undefined }));
vi.mock('../useRaceDay', () => ({ useRaceDay: () => undefined }));
vi.mock('./JourneyRows', () => ({ JourneyRows: () => null }));
vi.mock('../OnCourseCard', () => ({ OnCourseCard: () => null }));
const { GoalFormSheet } = await import('./GoalFormSheet');
const { GoalSheet } = await import('./GoalSheet');
const { StartWizard } = await import('../../planning/start/StartWizard');

const TENT = nl.caution.trek_tent!;
const HIGH = nl.caution.mountaineering!;
const BIKE = nl.caution.bike!;
const noop = () => undefined;
const text = () => document.body.textContent ?? '';
const show = (node: ReturnType<typeof createElement>) => render(createElement(MemoryRouter, null, node));
const goalOf = (patch: Partial<TrainingGoal>): TrainingGoal => ({
  id: 'g', name: 'Test', status: 'active', requirements: [], createdAt: '2026-06-01', updatedAt: '2026-06-01', ...patch,
}) as TrainingGoal;

afterEach(cleanup);

describe('the caution in the goal form', () => {
  const form = (props: Record<string, unknown>) => show(createElement(GoalFormSheet, { existing: [], logs: [], onSubmit: noop, onClose: noop, ...props }));

  it('follows where you sleep on a trek', () => {
    const view = form({ initialTile: 'trek' });
    expect(text()).toContain(TENT);
    fireEvent.click(view.getByText('In hutten'));
    expect(text()).not.toContain(TENT);
    fireEvent.click(view.getByText('Hutten en tent'));
    expect(text()).toContain(TENT);
  });

  it('shows at the top for the other kinds, when editing too', () => {
    form({ initialTile: 'mountaineering' });
    expect(text()).toContain(HIGH);
    expect(text()).toContain('Let op');
    cleanup();
    form({ goal: goalOf({ kind: 'bike' }) });
    expect(text()).toContain(BIKE);
    expect(text()).not.toContain('Let op');
  });

  it('shows nothing for a kind without a caution', () => {
    form({ initialTile: 'run_race' });
    expect(document.querySelector('[data-goal-caution]')).toBeNull();
  });
});

describe('the caution on the goal page', () => {
  const page = (goal: TrainingGoal, state = 'ahead', isMain = false) => show(createElement(GoalSheet, {
    view: { item: { goal, isMain, priority: 'voortop' }, timing: { state } } as unknown as GoalView,
    index: 0, onLabel: noop, onMenu: noop, onClose: noop,
  }));
  const high = goalOf({ kind: 'mountaineering' });

  it.each(['ahead', 'underway', 'undated'])('shows while the goal is %s', (state) => {
    page(high, state);
    expect(text()).toContain(HIGH);
  });

  it('shows for a paused wish', () => {
    page({ ...high, status: 'paused' }, 'undated');
    expect(text()).toContain(HIGH);
  });

  it.each([['past', high, 'past'], ['completed', { ...high, status: 'completed' }, 'ahead'], ['archived', { ...high, status: 'archived' }, 'ahead']] as const)(
    'is gone once the goal is %s', (_name, goal, state) => {
      page(goal as TrainingGoal, state);
      expect(text()).not.toContain(HIGH);
    });

  it('follows the shelter of a main goal without a kind', () => {
    page(goalOf({ details: { shelter: 'tent' } }), 'ahead', true);
    expect(text()).toContain(TENT);
    cleanup();
    page(goalOf({ kind: 'trek_tent', details: { shelter: 'hut' } }));
    expect(text()).not.toContain(TENT);
  });
});

describe('the caution in the start wizard', () => {
  const wizard = (answers: StartAnswers) => show(createElement(StartWizard, { answers, onAnswers: noop, onClose: noop }));
  // To the shelter question: each tap waits out the double tap guard.
  const toShelter = (answers: StartAnswers) => {
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const view = wizard({ ...answers, tapped: { goal: true, target: true } });
    for (let i = 0; i < 2; i++) { now += 1000; fireEvent.click(view.getAllByRole('radio').find((r) => r.getAttribute('aria-checked') === 'true')!); }
    now += 1000;
    clock.mockRestore();
    expect(text()).toContain('Waar slaap je onderweg?');
  };

  it.each([undefined, 'tent', 'both'] as const)('shows the tent caution with %s', (shelter) => {
    toShelter({ ...defaultAnswers('trek'), shelter });
    expect(text()).toContain(TENT);
  });

  it('shows nothing with huts', () => {
    toShelter({ ...defaultAnswers('trek'), shelter: 'hut' });
    expect(text()).not.toContain(TENT);
  });
});
