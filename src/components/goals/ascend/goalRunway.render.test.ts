// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { defaultAnswers } from '../../../engine/planning/firstPlan';
import type { TrainingGoal } from '../../../models/goals';
import { ladderText } from '../../../text/ladder';
import { addDays, todayISO } from '../../../utils/dates';

vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ settings: {}, templates: [], sessionLogs: [], trainingGoals: [], goalMilestones: [], goalMilestoneProgress: [] }),
}));
vi.mock('../../goals/useHorizonChange', () => ({ useHorizonChange: () => ({ busy: false, propose: async () => undefined }) }));
vi.mock('../../planning/useRaceRoad', () => ({ useRaceRoad: () => undefined }));
const { GoalFormSheet } = await import('./GoalFormSheet');
const { StartWizard } = await import('../../planning/start/StartWizard');

const inWeeks = (weeks: number) => addDays(todayISO(), weeks * 7);
const note = () => document.querySelector('[data-goal-runway]')?.textContent ?? '';
const next = () => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Volgende') as HTMLButtonElement;
const setDate = (date: string) => fireEvent.change(document.querySelector('input[type=date]')!, { target: { value: date } });

afterEach(cleanup);

describe('too little time in the goal form', () => {
  const goalOf = (patch: Partial<TrainingGoal>) => ({ id: 'g', name: 'Test', status: 'active', requirements: [], createdAt: '2026-06-01', updatedAt: '2026-06-01', ...patch }) as TrainingGoal;
  const form = (goal: TrainingGoal, props = {}) => {
    const onSubmit = vi.fn();
    render(createElement(MemoryRouter, null, createElement(GoalFormSheet, { existing: [], logs: [], goal, onSubmit, onClose: () => undefined, ...props })));
    return onSubmit;
  };

  it('says it under the date, follows the date, and never stops you', () => {
    const onSubmit = form(goalOf({ kind: 'run_race', details: { variant: 'half', distanceKm: 21.1 }, targetDate: inWeeks(4) }));
    expect(note()).toContain('4 weken is te kort om rustig op te bouwen naar een halve marathon');
    expect(next().disabled).toBe(false);
    setDate(inWeeks(40));
    expect(note()).toBe('');
    setDate(inWeeks(3));
    expect(note()).toContain('3 weken is');
    fireEvent.click(next());
    expect(onSubmit.mock.calls[0][0].targetDate).toBe(inWeeks(3));
  });

  it('says that a trail run gets no build-up, and leaves the date alone', () => {
    form(goalOf({ kind: 'trail', details: { distanceKm: 30 }, targetDate: inWeeks(2) }));
    expect(document.querySelector('[data-no-build-up]')?.textContent).toContain('Je gewone trainingen lopen door');
    expect(note()).toBe('');
    cleanup();
    // "Ja" on the question about regular training promises no plan toward it either.
    form(goalOf({ kind: 'trail', details: { distanceKm: 30 }, targetDate: inWeeks(2) }), { asksBeginner: () => true });
    fireEvent.click([...document.querySelectorAll('button')].find((b) => b.textContent === ladderText.ask.regular)!);
    expect(document.body.textContent).toContain(ladderText.ask.noBuildUpLine);
    expect(document.body.textContent).not.toContain(ladderText.ask.normalLine);
    cleanup();
    form(goalOf({ kind: 'trail', details: { distanceKm: 30 }, targetDate: inWeeks(2) }), { ownDay: () => true });
    expect(document.querySelector('[data-no-build-up]')?.textContent).toBe('ASCEND maakt nog geen opbouw naar een trailrun.');
    cleanup();
    form(goalOf({ kind: 'run_race', details: { variant: '10k', distanceKm: 10 }, targetDate: inWeeks(30) }));
    expect(document.querySelector('[data-no-build-up]')).toBeNull();
  });
});

describe('too little time in the start', () => {
  it('says it on the step of the date, and you can go on', () => {
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const answers = { ...defaultAnswers('race' as const), race: 'full' as const, goalDate: inWeeks(5), tapped: { goal: true, target: true, race: true } as const };
    const view = render(createElement(MemoryRouter, null, createElement(StartWizard, { answers, onAnswers: () => undefined, onClose: () => undefined })));
    for (let i = 0; i < 5 && !document.querySelector('input[type=date]'); i++) {
      now += 1000;
      fireEvent.click(view.getAllByRole('radio').find((r) => r.getAttribute('aria-checked') === 'true')!);
    }
    clock.mockRestore();
    // It has not asked yet what you run, so it names no race that would fit.
    expect(note()).toContain('5 weken is te kort om rustig op te bouwen naar een hele marathon. Verderop vul je in');
    expect(note()).not.toContain('of nu eerst');
    expect(next().disabled).toBe(false);
  });
});
