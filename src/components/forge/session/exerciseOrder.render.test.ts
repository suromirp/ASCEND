// @vitest-environment happy-dom
// The order of the exercises on the real training screen of a strength block. Made-up trainings.

import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { SessionTemplate } from '../../../models/training';

const { templates, program } = buildDefaultProgramData();
const template: SessionTemplate = {
  ...templates.find((t) => t.type === 'strength')!,
  id: 'tpl_kb_blok_1_1', name: 'Boven',
  exercises: [
    { id: 'kb_machine-chest-press', exerciseName: 'Pin-Loaded Machine Chest Press', sets: 2, reps: '6-10', priority: 'core' },
    { id: 'kb_dumbbell-bench-press', exerciseName: 'Dumbbell Bench Press', sets: 2, reps: '6-10', priority: 'accessory' },
    { id: 'kb_lat-pulldown', exerciseName: 'Underhand Grip Cable Lat Pulldown', sets: 2, reps: '6-10', priority: 'accessory' },
  ],
};

interface Model { quickRir: boolean; learnStands: boolean }
let settings: { strengthModel: Model; forgeLayout: string };
let show: () => void = () => undefined;
const updateSettings = async (patch: Partial<typeof settings>) => { settings = { ...settings, ...patch }; show(); };
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings, updateSettings, strengthExternal: false, program, templates: [template], plannedSessions: [], sessionLogs: [], injuryNotes: [], trainingGoals: [], goalMilestones: [],
    strengthProgramStrategies: [], templateById: new Map([[template.id, template]]), refresh: async () => undefined,
    leftOut: { putBack: async () => undefined, takeOff: async () => undefined },
  }),
}));
vi.mock('./useWakeLock', () => ({ useWakeLock: () => undefined }));

const { ForgeWorkout } = await import('./forgeWorkout/ForgeWorkout');
const page = () => createElement(MemoryRouter, null, createElement(ForgeWorkout, { template, program, onClose: () => undefined }));
const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

function open() {
  const view = render(page());
  show = () => view.rerender(page());
  return view;
}

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-10-13T18:00:00Z') });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('geen netwerk')));
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel: () => undefined } as Animation);
  localStorage.clear();
  settings = { strengthModel: { quickRir: false, learnStands: false }, forgeLayout: 'lijst' };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const names = () => [...document.querySelectorAll('section[data-slot]')].map((s) => s.getAttribute('aria-label'));
const PRESS = 'Pin-Loaded Machine Chest Press';
const BENCH = 'Dumbbell Bench Press';
const PULL = 'Underhand Grip Cable Lat Pulldown';
const tickFirst = async () => {
  fireEvent.click(within(document.querySelector<HTMLElement>(`section[aria-label="${PRESS}"]`)!).getByRole('checkbox', { name: 'Set 1 gedaan' }));
  await wait(400);
};
const draftKey = () => Object.keys(localStorage).find((k) => (localStorage.getItem(k) ?? '').includes('"exercises"'))!;

describe('the order on the training screen', () => {
  it('has the pulldown between two presses, also in a block that already runs, and after a reload', async () => {
    const view = open();
    expect(names()).toEqual([PRESS, PULL, BENCH]);
    await tickFirst();
    view.unmount();
    open();
    expect(names()).toEqual([PRESS, PULL, BENCH]);
    // The training itself keeps its own list.
    expect(template.exercises!.map((e) => e.exerciseName)).toEqual([PRESS, BENCH, PULL]);
  });
  it('leaves a training that was already under way before the app knew this order', async () => {
    const view = open();
    await tickFirst();
    view.unmount();
    const { order, ...old } = JSON.parse(localStorage.getItem(draftKey())!) as { order?: string[] };
    expect(order).toEqual(['kb_machine-chest-press', 'kb_lat-pulldown', 'kb_dumbbell-bench-press']);
    localStorage.setItem(draftKey(), JSON.stringify(old));
    open();
    expect(names()).toEqual([PRESS, BENCH, PULL]);
  });
});
