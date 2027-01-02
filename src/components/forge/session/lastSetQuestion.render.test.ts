// @vitest-environment happy-dom
// After the last set of an exercise the question "Hoeveel over?" holds the screen. Made-up trainings.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { SessionTemplate } from '../../../models/training';

const { templates, program } = buildDefaultProgramData();
const template: SessionTemplate = {
  ...templates.find((t) => t.type === 'strength')!,
  id: 'tpl_last_set', name: 'Boven',
  exercises: [
    { id: 'ex1', exerciseName: 'Dumbbell Bench Press', sets: 1, reps: '8-10', priority: 'core' },
    { id: 'ex2', exerciseName: 'Seated Cable Row', sets: 1, reps: '8-10', priority: 'core' },
  ],
};

const settings = { strengthModel: { quickRir: true, quickRirMode: 'vaker', learnStands: false }, forgeLayout: 'lijst' };
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings, updateSettings: async () => undefined, strengthExternal: false, program, templates: [template], plannedSessions: [], sessionLogs: [], injuryNotes: [], trainingGoals: [], goalMilestones: [],
    strengthProgramStrategies: [], templateById: new Map([[template.id, template]]), refresh: async () => undefined,
    leftOut: { putBack: async () => undefined, takeOff: async () => undefined },
  }),
}));
vi.mock('./useWakeLock', () => ({ useWakeLock: () => undefined }));

const { ForgeWorkout } = await import('./forgeWorkout/ForgeWorkout');
const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = () => render(createElement(MemoryRouter, null, createElement(ForgeWorkout, { template, program, onClose: () => undefined })));

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-10-13T18:00:00Z') });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('geen netwerk')));
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel: () => undefined } as Animation);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const block = (name: string) => within(document.querySelector<HTMLElement>(`section[aria-label="${name}"]`)!);
const BENCH = 'Dumbbell Bench Press';
const checkbox = () => block(BENCH).getByRole('checkbox', { name: 'Set 1 gedaan' });
const expanded = () => block(BENCH).getByRole('button', { name: /(uit|in)klappen$/ }).getAttribute('aria-expanded');
const question = () => screen.queryByRole('group', { name: /Hoeveel had je over/ });
const answer = () => fireEvent.click(block(BENCH).getByRole('button', { name: /^2 over/ }));

describe('the question after the last set', () => {
  it('keeps the exercise open until it is answered, then folds it', async () => {
    settings.forgeLayout = 'lijst';
    open();
    fireEvent.click(checkbox());
    await wait(3000);
    expect(question()).toBeTruthy();
    expect(expanded()).toBe('true');
    answer();
    await wait(3000);
    expect(question()).toBeNull();
    expect(expanded()).toBe('false');
  });

  it('does not slide to the next page before the answer', async () => {
    settings.forgeLayout = 'scherm';
    // Only the pager slides sideways.
    const slides: number[] = [];
    Element.prototype.scrollTo = function (o?: ScrollToOptions | number) {
      if (typeof o === 'object' && o.left !== undefined && (this as Element).querySelector('[data-forge-page]')) slides.push(o.left);
    };
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 390 });
    open();
    fireEvent.click(checkbox());
    await wait(3000);
    expect(slides).toEqual([]);
    answer();
    await wait(3000);
    expect(slides).toEqual([390]);
  });
});
