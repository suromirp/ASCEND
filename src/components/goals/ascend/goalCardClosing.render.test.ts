// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { TrainingGoal } from '../../../models/goals';
import type { GoalView } from './useGoalViews';

vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {} }) }));
const { GoalCard } = await import('./GoalCard');

const WAIT = 'Tot je afsluit blijft je plan zoals het is.';
const goal = {
  id: 'g_race', name: 'Stadsloop', status: 'active', targetDate: '2026-11-29', kind: 'run_race', details: { distanceKm: 10, variant: '10k' },
  requirements: [], createdAt: '2026-06-01', updatedAt: '2026-06-01',
} as unknown as TrainingGoal;

function card(first: boolean, state: 'past' | 'ahead', onClosing?: () => void) {
  const view = { item: { goal, isMain: false, priority: 'voortop' }, timing: state === 'past' ? { state } : { state, weeksLeft: 4 } } as unknown as GoalView;
  const { container } = render(createElement(MemoryRouter, null, createElement(GoalCard, {
    view, first, dragging: false, handle: { onPointerDown: () => undefined, onKeyDown: () => undefined, active: false },
    onDetails: () => undefined, onLabel: () => undefined, onClosing,
  })));
  return container.textContent ?? '';
}

describe('the card of a goal that waits for closing', () => {
  afterEach(cleanup);

  it.each([['the first card', true], ['a row further down', false]])('%s says what happens while you wait', (_name, first) => {
    const text = card(first, 'past', () => undefined);
    expect(text).toContain('Afsluiten');
    expect(text.split(WAIT)).toHaveLength(2);
  });

  it.each([['the first card', true], ['a row further down', false]])('%s stays silent for a goal ahead', (_name, first) => {
    expect(card(first, 'ahead', () => undefined)).not.toContain(WAIT);
  });
});
