// @vitest-environment happy-dom
// "2 kanten" and "Totaal" under the keys of the number pad, on the real training screen. Made-up trainings.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { exerciseById } from '../../../data/exercises';
import type { MachineSetup } from '../../../engine/forge/program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { SessionLog, SessionTemplate } from '../../../models/training';

const { templates, program } = buildDefaultProgramData();
const template: SessionTemplate = {
  ...templates.find((t) => t.type === 'strength')!,
  id: 'tpl_laden', name: 'Benen',
  exercises: [
    { id: 'ex1', exerciseName: 'Hack Squat', sets: 2, reps: '8-10', priority: 'core' },
    { id: 'ex2', exerciseName: 'Barbell Bench Press', sets: 2, reps: '8-10', priority: 'core' },
  ],
};

let settings: { strengthModel: StrengthSettings; forgeLayout: string };
let external = false;
let failing = false;
let saved: SessionLog[] = [];
let show: () => void = () => undefined;
const updateSettings = async (patch: Partial<typeof settings>) => {
  if (failing) throw new Error('vol');
  settings = { ...settings, ...patch };
  show();
  return settings;
};
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings, updateSettings, strengthExternal: external, program, templates: [template], plannedSessions: [], sessionLogs: saved, injuryNotes: [], trainingGoals: [], goalMilestones: [],
    strengthProgramStrategies: [], templateById: new Map([[template.id, template]]), refresh: async () => undefined,
    leftOut: { putBack: async () => undefined, takeOff: async () => undefined },
  }),
}));
vi.mock('./useWakeLock', () => ({ useWakeLock: () => undefined }));
vi.mock('../../../storage/settings/databaseSettings', async (original) => ({ ...(await original<object>()), SettingsRepo: { get: async () => settings } }));

const { ForgeWorkout } = await import('./forgeWorkout/ForgeWorkout');
const { MachineSetupSheet } = await import('../exercises/GymDevice');
const page = () => createElement(MemoryRouter, null, createElement(ForgeWorkout, { template, program, onClose: () => undefined }));
const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const setups = (): MachineSetup[] | undefined => resolveStrengthSettings(settings.strengthModel).profile.exerciseMachine?.['hack-squat'];
const start = (setup: MachineSetup[]) => {
  const { profile } = resolveStrengthSettings(undefined);
  settings.strengthModel = { ...settings.strengthModel, activeProfileId: profile.id, profiles: [{ ...profile, exerciseMachine: { 'hack-squat': setup } }] };
};

function open() {
  const view = render(page());
  show = () => view.rerender(page());
}
const field = (name: string) => within(screen.getByRole('region', { name })).getAllByRole('button', { name: /^Gewicht, set/ })[0];
const pad = () => within(screen.getByRole('group', { name: /^Invoer: Gewicht/ }));
const choice = (name: string) => pad().getByRole('button', { name });
const tap = async (el: HTMLElement) => { fireEvent.click(el); await wait(300); };

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-10-13T18:00:00Z') });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('geen netwerk')));
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel: () => undefined } as Animation);
  localStorage.clear();
  external = false;
  failing = false;
  saved = [];
  settings = { strengthModel: { quickRir: false, learnStands: false }, forgeLayout: 'lijst' };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const type = async (digits: string) => { for (const d of digits) await tap(pad().getByRole('button', { name: d === ',' ? 'Komma' : d })); };

describe('the switch in the number pad', () => {
  it('leaves the number, and the plates, the sentence and the step follow at once', async () => {
    open();
    await tap(field('Hack Squat'));
    await type('72,5');
    expect(choice('2 kanten').getAttribute('aria-pressed')).toBe('true');
    expect(pad().getByText('36,25 kg per kant = 72,5 kg')).toBeTruthy();
    await tap(choice('Totaal'));
    expect(choice('Totaal').getAttribute('aria-pressed')).toBe('true');
    expect(pad().getByText('72,5 kg in totaal')).toBeTruthy();
    expect(screen.getByRole('group', { name: /^Invoer: Gewicht/ }).outerHTML).not.toContain('per kant');
    expect(field('Hack Squat').textContent).toContain('72,5');
    expect(setups()).toEqual([{ since: '2026-10-13', loading: 'one_total' }]);
    await tap(pad().getByRole('button', { name: 'Meer' }));
    expect(pad().getByText('73,75 kg in totaal')).toBeTruthy();
    await tap(choice('2 kanten'));
    expect(setups()).toBeUndefined();
    await tap(pad().getByRole('button', { name: 'Meer' }));
    expect(field('Hack Squat').textContent).toContain('76,25');
  });

  it('gives per side back, and says it when storing fails', async () => {
    start([{ since: '2026-09-01', baseKg: 10, loading: 'per_side' }]);
    open();
    await tap(field('Hack Squat'));
    failing = true;
    await tap(choice('Totaal'));
    expect(pad().getByRole('alert').textContent).toBe('Opslaan lukte niet. Probeer het nog eens.');
    expect(choice('2 kanten').getAttribute('aria-pressed')).toBe('true');
    failing = false;
    await tap(choice('Totaal'));
    expect(pad().queryByRole('alert')).toBeNull();
    expect(setups()!.at(-1)).toEqual({ since: '2026-10-13', baseKg: 20, loading: 'one_total', twoSides: 'per_side' });
    await tap(choice('2 kanten'));
    expect(setups()).toEqual([{ since: '2026-09-01', baseKg: 10, loading: 'per_side' }]);
  });

  it('waits after a ticked set where one side is written, and says why', async () => {
    start([{ since: '2026-09-01', loading: 'per_side' }]);
    open();
    await tap(field('Hack Squat'));
    await type('40');
    expect(pad().getByText('Je schrijft het gewicht van één kant.')).toBeTruthy();
    await tap(within(screen.getByRole('region', { name: 'Hack Squat' })).getAllByRole('checkbox', { name: /gedaan$/ })[0]);
    await tap(field('Hack Squat'));
    expect(choice('Totaal')).toHaveProperty('disabled', true);
    expect(pad().getByText('Na een vinkje wissel je dit pas morgen.')).toBeTruthy();
    await tap(choice('Totaal'));
    expect(setups()).toEqual([{ since: '2026-09-01', loading: 'per_side' }]);
  });

  const earlier: SessionLog = { id: 'l1', templateId: template.id, type: 'strength', completedDate: '2026-10-13', completedAt: '2026-10-13T08:00:00Z', variant: 'full', durationMinutes: 40, source: 'manual', strengthData: [{ exerciseId: 'hack-squat', exerciseName: 'Hack Squat', sets: [{ reps: 8, weightKg: 40 }] }] };

  it('waits when a saved training of today already has the exercise, also in the sheet', async () => {
    saved = [earlier];
    start([{ since: '2026-09-01', loading: 'per_side' }]);
    open();
    await tap(field('Hack Squat'));
    expect(choice('Totaal')).toHaveProperty('disabled', true);
    cleanup();
    render(createElement(MemoryRouter, null, createElement(MachineSetupSheet, { exerciseId: 'hack-squat', onSave: () => undefined, onClose: () => undefined })));
    fireEvent.click(screen.getByRole('button', { name: 'Totaal' }));
    expect(screen.getByRole('button', { name: 'Opslaan' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Je hebt vandaag al met dit toestel getraind, dus je wisselt dit pas morgen.')).toBeTruthy();
  });

  it('is not there for a barbell, and there is no pad when you only look', async () => {
    open();
    await tap(field(exerciseById('bench-press')!.name));
    expect(pad().queryByRole('group', { name: 'Laden' })).toBeNull();
    cleanup();
    external = true;
    open();
    expect(screen.queryByRole('group', { name: 'Laden' })).toBeNull();
  });
});

describe('the sheet behind the three dots', () => {
  it('fills in the own weight of the machine a calf raise stands on, and only saving stores it', async () => {
    start([{ since: '2026-09-01', baseKg: 20 }]);
    render(createElement(MemoryRouter, null, createElement(MachineSetupSheet, { exerciseId: 'calf-raise-plates', onSave: (next) => { settings.strengthModel = next; }, onClose: () => undefined })));
    const own = () => resolveStrengthSettings(settings.strengthModel).profile.exerciseMachine?.['calf-raise-plates'];
    expect(screen.getByRole('textbox')).toHaveProperty('value', '20');
    expect(own()).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    await wait(300);
    expect(own()).toEqual([{ since: '2026-10-13', baseKg: 20 }]);
  });
  const sheet = () => {
    render(createElement(MemoryRouter, null, createElement(MachineSetupSheet, { exerciseId: 'hack-squat', onSave: (next) => { settings.strengthModel = next; }, onClose: () => undefined })));
    return document.body;
  };
  it('shows the choice of the pad and keeps it on saving', async () => {
    start([{ since: '2026-09-01', baseKg: 20, loading: 'one_total', twoSides: 'per_side' }]);
    const el = within(sheet());
    expect(el.getByRole('button', { name: 'Totaal' }).getAttribute('aria-pressed')).toBe('true');
    expect(el.queryByRole('button', { name: 'Per kant' })).toBeNull();
    fireEvent.click(el.getByRole('button', { name: 'Opslaan' }));
    await wait(300);
    expect(setups()!.at(-1)).toEqual({ since: '2026-10-13', baseKg: 20, loading: 'one_total', twoSides: 'per_side' });
  });
  it('2 kanten brings back per side with the own weight of one side', async () => {
    start([{ since: '2026-09-01', baseKg: 20, loading: 'one_total', twoSides: 'per_side' }]);
    const el = within(sheet());
    fireEvent.click(el.getByRole('button', { name: '2 kanten' }));
    expect(el.getByRole('button', { name: 'Per kant' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(el.getByRole('button', { name: 'Opslaan' }));
    await wait(300);
    expect(setups()!.at(-1)).toEqual({ since: '2026-10-13', baseKg: 10, loading: 'per_side' });
  });
});
