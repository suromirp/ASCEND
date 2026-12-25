// @vitest-environment happy-dom
// A superset on the real training screen: link in the menu, tick in turns, and loose again. Made-up trainings.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { Supersets } from '../../../engine/forge/session/supersetStore';
import type { SessionTemplate } from '../../../models/training';

const { templates, program } = buildDefaultProgramData();
const template: SessionTemplate = {
  ...templates.find((t) => t.type === 'strength')!,
  id: 'tpl_superset', name: 'Boven',
  exercises: [
    { id: 'ex1', exerciseName: 'Dumbbell Bench Press', sets: 2, reps: '8-10', priority: 'core' },
    { id: 'ex2', exerciseName: 'Dumbbell Curl', sets: 2, reps: '8-10', priority: 'core' },
    { id: 'ex3', exerciseName: 'Seated Cable Row', sets: 2, reps: '8-10', priority: 'core' },
  ],
};

interface Model { quickRir: boolean; learnStands: boolean; supersets?: Supersets }
let settings: { strengthModel: Model; forgeLayout: string };
let external = false;
let show: () => void = () => undefined;
const updateSettings = async (patch: Partial<typeof settings>) => { settings = { ...settings, ...patch }; show(); };
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings, updateSettings, strengthExternal: external, program, templates: [template], plannedSessions: [], sessionLogs: [], injuryNotes: [], trainingGoals: [], goalMilestones: [],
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
  external = false;
  settings = { strengthModel: { quickRir: false, learnStands: false }, forgeLayout: 'lijst' };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const names = () => [...document.querySelectorAll('section[data-slot]')].map((s) => s.getAttribute('aria-label'));
const block = (name: string) => within(document.querySelector<HTMLElement>(`section[aria-label="${name}"]`)!);
const tick = async (name: string, n: number) => { fireEvent.click(block(name).getByRole('checkbox', { name: `Set ${n} gedaan` })); await wait(10); };
const activeIn = () => document.querySelector('[data-active="true"]')?.closest('section')?.getAttribute('aria-label');
const BENCH = 'Dumbbell Bench Press';
const ROW = 'Seated Cable Row';
async function link() {
  fireEvent.click(screen.getByRole('button', { name: `Menu van ${BENCH}` }));
  await wait(10);
  fireEvent.click(screen.getByRole('button', { name: /^Superset/ }));
  await wait(600);
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${ROW}`) }));
  await wait(600);
}

describe('a superset on the training screen', () => {
  it('three taps link, the exercises stand together, and it is there next time', async () => {
    const view = open();
    await link();
    expect(names()).toEqual([BENCH, ROW, 'Dumbbell Curl']);
    expect(block(BENCH).getByTestId('forge-superset').textContent).toBe(`Superset met ${ROW}`);
    expect(document.body.textContent).toContain('na beide');
    expect(settings.strengthModel.supersets).toEqual({ tpl_superset: [['ex1', 'ex3']] });
    view.unmount();
    localStorage.clear();
    open();
    expect(names()).toEqual([BENCH, ROW, 'Dumbbell Curl']);
  });

  it('no rest after the first, rest after both, and the next set moves along', async () => {
    open();
    await link();
    await tick(BENCH, 1);
    expect(screen.queryByRole('timer')).toBeNull();
    expect(activeIn()).toBe(ROW);
    expect(block(BENCH).getByTestId('forge-superset').textContent).toBe(`Nu: ${ROW}`);
    const scrolled = vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(() => undefined);
    fireEvent.click(block(BENCH).getByTestId('forge-superset'));
    await wait(500);
    expect(scrolled).toHaveBeenCalled();
    await tick(ROW, 1);
    expect(screen.getByRole('timer').textContent).toContain(`Rust · ${BENCH}`);
    expect(activeIn()).toBe(BENCH);
    await tick(BENCH, 2);
    expect(screen.queryByRole('timer')).toBeNull();
    expect(activeIn()).toBe(ROW);
  });

  it('closing halfway and coming back goes on where you were', async () => {
    const view = open();
    await link();
    await tick(BENCH, 1);
    await wait(3000);
    view.unmount();
    // The preference is gone meanwhile: the running training keeps its own.
    settings = { ...settings, strengthModel: { quickRir: false, learnStands: false } };
    open();
    expect(names()).toEqual([BENCH, ROW, 'Dumbbell Curl']);
    expect(activeIn()).toBe(ROW);
  });

  it('loose again: back in the order of the plan, with what you did, and forgotten', async () => {
    open();
    await link();
    await tick(BENCH, 1);
    fireEvent.click(screen.getByRole('button', { name: `Menu van ${ROW}` }));
    await wait(10);
    fireEvent.click(screen.getByRole('button', { name: /^Superset losmaken/ }));
    await wait(600);
    expect(names()).toEqual([BENCH, 'Dumbbell Curl', ROW]);
    expect(block(BENCH).getByRole('checkbox', { name: 'Set 1 gedaan' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByTestId('forge-superset')).toBeNull();
    expect(settings.strengthModel.supersets).toBeUndefined();
  });

  it('swapping one of the two keeps the superset', async () => {
    open();
    await link();
    await tick(BENCH, 1);
    fireEvent.click(screen.getByRole('button', { name: `Menu van ${ROW}` }));
    await wait(10);
    fireEvent.click(screen.getByRole('button', { name: /^Ruilen/ }));
    await wait(600);
    const pick = [...document.querySelectorAll('.forge-up button')].find((b) => /Row/.test(b.textContent ?? ''))!;
    fireEvent.click(pick);
    await wait(600);
    expect(names()[1]).not.toBe(ROW);
    expect(screen.getAllByTestId('forge-superset')[0].textContent).toBe(`Nu: ${names()[1]}`);
  });

  it('a rest that runs names the next exercise of the new order', async () => {
    open();
    await tick(BENCH, 1);
    expect(screen.getByRole('timer').textContent).toContain(`Rust · ${BENCH}`);
    await link();
    expect(screen.getByRole('timer').textContent).toContain(`Rust · ${ROW}`);
    fireEvent.click(screen.getByRole('button', { name: `Menu van ${BENCH}` }));
    await wait(10);
    fireEvent.click(screen.getByRole('button', { name: /^Superset losmaken/ }));
    await wait(600);
    expect(screen.getByRole('timer').textContent).toContain(`Rust · ${BENCH}`);
  });

  it('with MacroFactor as the source the training stays in its own order', () => {
    external = true;
    settings = { ...settings, strengthModel: { ...settings.strengthModel, supersets: { tpl_superset: [['ex1', 'ex3']] } } };
    open();
    expect(names()).toEqual([BENCH, 'Dumbbell Curl', ROW]);
  });
});
