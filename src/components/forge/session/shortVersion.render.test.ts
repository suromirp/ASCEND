// @vitest-environment happy-dom
// "Verkorte versie" on the real training screen. Made-up trainings.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { SessionTemplate } from '../../../models/training';

const { templates, program } = buildDefaultProgramData();
const names = ['Dumbbell Bench Press', 'Lat Pulldown', 'Dumbbell Lateral Raise', 'Triceps Pushdown', 'Dumbbell Curl'];
const template: SessionTemplate = {
  ...templates.find((t) => t.type === 'strength')!,
  id: 'tpl_short', name: 'Boven',
  exercises: names.map((exerciseName, i) => ({ id: `ex${i}`, exerciseName, sets: 4, reps: '8-10', priority: i === 0 ? 'core' as const : 'accessory' as const })),
};
let settings: Record<string, unknown>;
let external = false;
let show: () => void = () => undefined;
const logSession = vi.fn(async (_input: unknown) => undefined);
const updateSettings = async (patch: Record<string, unknown>) => { settings = { ...settings, ...patch }; show(); return settings; };
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings, updateSettings, logSession, reportStorageError: () => undefined, strengthExternal: external, program, templates: [template], plannedSessions: [], sessionLogs: [], injuryNotes: [], trainingGoals: [], goalMilestones: [],
    strengthProgramStrategies: [], templateById: new Map([[template.id, template]]), refresh: async () => undefined,
    leftOut: { putBack: async () => undefined, takeOff: async () => undefined },
  }),
}));
vi.mock('./useWakeLock', () => ({ useWakeLock: () => undefined }));

const { ForgeWorkout } = await import('./forgeWorkout/ForgeWorkout');
const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
function open(startShort = false) {
  const page = () => createElement(MemoryRouter, null, createElement(ForgeWorkout, { template, program, startShort, onClose: () => undefined }));
  const view = render(page());
  show = () => view.rerender(page());
  return view;
}

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-10-13T18:00:00Z') });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no network')));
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

const shown = () => [...document.querySelectorAll('section[data-slot]')].map((s) => s.getAttribute('aria-label')!);
const block = (name: string) => within(document.querySelector<HTMLElement>(`section[aria-label="${name}"]`)!);
const workSets = (name: string) => block(name).getAllByRole('checkbox').filter((b) => /^Set \d+ gedaan$/.test(b.getAttribute('aria-label') ?? '')).length;
const tick = async (name: string, n: number) => { fireEvent.click(block(name).getByRole('checkbox', { name: `Set ${n} gedaan` })); await wait(10); };
const press = async (name: string | RegExp) => { fireEvent.click(screen.getByRole('button', { name })); await wait(600); };
const list = (name: string) => within(screen.getByRole('list', { name })).queryAllByRole('listitem').map((r) => r.getAttribute('data-short-row'));
async function openSheet() {
  await press('Menu van de training');
  await press(/^Verkorte versie/);
}

describe('the short version on the training screen', () => {
  it('proposes at once, and after Akkoord only that is left', async () => {
    open();
    await openSheet();
    await press('15 min');
    const today = list('Wel vandaag');
    expect(today).toContain('ex0');
    expect(today).toContain('ex1');
    expect(list('Niet vandaag').length + today.length).toBe(5);
    // Nothing changes before Akkoord.
    expect(shown()).toHaveLength(5);
    await press('Akkoord');
    expect(shown()).toHaveLength(today.length);
    expect(shown().reduce((n, x) => n + workSets(x), 0)).toBeLessThan(10);
  });

  it('a longer time gives more, and the whole training comes back', async () => {
    open();
    const whole = shown();
    await openSheet();
    await press('15 min');
    await press('Akkoord');
    const few = shown().reduce((n, x) => n + workSets(x), 0);
    await openSheet();
    await press('30 min');
    await press('Akkoord');
    expect(shown().reduce((n, x) => n + workSets(x), 0)).toBeGreaterThan(few);
    await openSheet();
    await press('Hele training');
    expect(shown()).toEqual(whole);
    expect(shown().map(workSets)).toEqual([4, 4, 4, 4, 4]);
    expect(document.body.textContent).not.toContain('Superset met');
  });

  it('moves an exercise to the other side with the keyboard too', async () => {
    open();
    await openSheet();
    await press('15 min');
    const off = list('Niet vandaag')[0]!;
    const button = document.querySelector(`[data-short-row="${off}"] button`)!;
    const name = button.getAttribute('aria-label')!.replace(' naar wel vandaag', '');
    await press(`${name} naar wel vandaag`);
    expect(list('Wel vandaag')).toContain(off);
    await press(`${name} naar niet vandaag`);
    expect(list('Niet vandaag')).toContain(off);
  });

  it('keeps what you ticked, and an exercise you began cannot go', async () => {
    open();
    await tick('Dumbbell Curl', 1);
    await tick('Dumbbell Curl', 2);
    await tick('Dumbbell Curl', 3);
    await openSheet();
    await press('15 min');
    expect(screen.queryByRole('button', { name: 'Dumbbell Curl naar niet vandaag' })).toBeNull();
    await press('Akkoord');
    expect(block('Dumbbell Curl').getByRole('checkbox', { name: 'Set 3 gedaan' }).getAttribute('aria-checked')).toBe('true');
  });

  it('is still there after the app was closed', async () => {
    const view = open();
    await openSheet();
    await press('15 min');
    await press('Akkoord');
    const before = shown().map((x) => [x, workSets(x)]);
    await wait(500);
    view.unmount();
    open();
    expect(shown().map((x) => [x, workSets(x)])).toEqual(before);
    await press('Menu van de training');
    expect(document.body.textContent).toContain('Je doet nu de versie van 15 minuten.');
  });

  it('changes no settings, so the next training is whole again', async () => {
    const before = JSON.stringify(settings);
    open();
    await openSheet();
    await press('30 min');
    await press('Akkoord');
    expect(JSON.stringify(settings)).toBe(before);
  });

  it('loosening a pair it made leaves your stored superset alone', async () => {
    const supersets = { tpl_short: [['ex0', 'ex2']] };
    settings = { ...settings, strengthModel: { ...(settings.strengthModel as object), supersets } };
    open();
    await openSheet();
    await press('15 min');
    for (const slot of list('Niet vandaag')) expect(['ex2', 'ex3', 'ex4']).toContain(slot);
    expect(list('Niet vandaag')).toContain('ex2');
    await press('Akkoord');
    expect(block('Dumbbell Bench Press').queryByText(/Superset met/)?.textContent).toContain('Lat Pulldown');
    fireEvent.click(block('Dumbbell Bench Press').getByRole('button', { name: /^(Menu|Meer)/ }));
    await wait(600);
    await press(/^Superset losmaken/);
    expect(block('Dumbbell Bench Press').queryByText(/Superset met/)).toBeNull();
    expect((settings.strengthModel as { supersets: unknown }).supersets).toEqual(supersets);
  });

  it('a superset of your own replaces a stored one with an exercise that is long gone, and not one that is only out today', async () => {
    const link = async (from: string, to: RegExp) => {
      fireEvent.click(block(from).getByRole('button', { name: `Menu van ${from}` }));
      await wait(600);
      await press(/^Superset/);
      fireEvent.click(screen.getAllByRole('button', { name: to }).at(-1)!);
      await wait(600);
    };
    const stored = () => (settings.strengthModel as { supersets: unknown }).supersets;
    settings = { ...settings, strengthModel: { ...(settings.strengthModel as object), supersets: { tpl_short: [['ex0', 'gone']] } } };
    open();
    await link('Dumbbell Bench Press', /Dumbbell Curl/);
    expect(stored()).toEqual({ tpl_short: [['ex0', 'ex4']] });
    await openSheet();
    await press('15 min');
    expect(list('Niet vandaag')).toContain('ex4');
    await press('Akkoord');
    fireEvent.click(block('Dumbbell Bench Press').getByRole('button', { name: /^Menu/ }));
    await wait(600);
    await press(/^Superset losmaken/);
    await link('Dumbbell Bench Press', /Lat Pulldown/);
    expect(stored()).toEqual({ tpl_short: [['ex0', 'ex4']] });
  });

  it('a set you add to it is still there after you open the sheet again', async () => {
    open();
    await openSheet();
    await press('15 min');
    await press('Akkoord');
    const sets = workSets('Dumbbell Bench Press');
    fireEvent.click(block('Dumbbell Bench Press').getByRole('button', { name: 'Set toevoegen' }));
    await wait(300);
    await openSheet();
    await press('Akkoord');
    expect(workSets('Dumbbell Bench Press')).toBe(sets + 1);
  });

  it('opens on the sheet from Vandaag, and not with strength kept in another app', async () => {
    open(true);
    await wait(300);
    expect(screen.getByRole('button', { name: '30 min' }).getAttribute('aria-pressed')).toBe('true');
    cleanup();
    external = true;
    open(true);
    await wait(300);
    expect(screen.queryByRole('button', { name: '30 min' })).toBeNull();
  });
});
