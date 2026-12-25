// @vitest-environment happy-dom
// The weights of your gym, seen and corrected in a running training, on the real training screen. Made-up trainings.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { DEFAULT_PROFILE, type GymProfile } from '../../../engine/forge/program/strengthSettings/gymProfile';
import type { SessionLog, SessionTemplate } from '../../../models/training';

const { templates, program } = buildDefaultProgramData();
const template: SessionTemplate = {
  ...templates.find((t) => t.type === 'strength')!,
  id: 'tpl_gear', name: 'Borst',
  exercises: [{ id: 'ex1', exerciseName: 'Dumbbell Bench Press', sets: 3, reps: '8-10', priority: 'core' }],
};
const old = (id: string, date: string): SessionLog => ({
  id, templateId: template.id, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual',
  strengthData: [{ exerciseId: 'dumbbell-bench-press', exerciseName: 'Dumbbell Bench Press', sets: [1, 2, 3].map(() => ({ reps: 9, weightKg: 22.5, rir: 2, kind: 'work' as const })) }],
});
const sessionLogs = [old('a1', '2026-10-01'), old('a2', '2026-10-06')];

let settings: { strengthModel: { profiles?: GymProfile[]; activeProfileId?: string } };
let show: () => void = () => undefined;
let answer: 'now' | 'fail' | 'never' = 'now';
const updateSettings = async (patch: Partial<typeof settings>) => {
  if (answer === 'fail') throw new Error('nagemaakt');
  if (answer === 'never') return new Promise<typeof settings>(() => undefined);
  settings = { ...settings, ...patch };
  show();
  return settings;
};
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings, updateSettings, strengthExternal: false, program, templates: [template], plannedSessions: [], sessionLogs, injuryNotes: [], trainingGoals: [], goalMilestones: [],
    strengthProgramStrategies: [], templateById: new Map([[template.id, template]]), refresh: async () => undefined,
    leftOut: { putBack: async () => undefined, takeOff: async () => undefined },
  }),
}));
vi.mock('./useWakeLock', () => ({ useWakeLock: () => undefined }));

const { ForgeWorkout } = await import('./forgeWorkout/ForgeWorkout');
const page = () => createElement(MemoryRouter, null, createElement(ForgeWorkout, { template, program, onClose: () => undefined }));

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-10-13T18:00:00Z') });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('geen netwerk')));
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel: () => undefined } as Animation);
  localStorage.clear();
  answer = 'now';
  settings = { strengthModel: { profiles: [{ ...DEFAULT_PROFILE, id: 'a', name: 'Proefzaal' }], activeProfileId: 'a', quickRir: false, learnStands: false } as typeof settings.strengthModel };
  const view = render(page());
  show = () => view.rerender(page());
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const tap = (name: string | RegExp) => { fireEvent.click(screen.getByRole('button', { name })); };
const weights = () => [1, 2, 3].map((n) => screen.getByRole('button', { name: new RegExp(`^Gewicht, set ${n}:`) }).textContent);
const setBox = (n: number) => screen.getByRole('checkbox', { name: `Set ${n} gedaan` });
async function openFromExercise() {
  tap(/^Menu van Dumbbell Bench Press|^Meer.*Dumbbell Bench Press|Dumbbell Bench Press.*(menu|meer)/i);
  await wait(10);
  tap(/^Dumbbells in je sportschool/);
  await wait(500);
}
const rack = () => within(screen.getByRole('group', { name: 'Dumbbells' }));

describe('the weights of your gym in a training', () => {
  it('shows the rack and points at the weights of your open sets', async () => {
    const next = weights()[0];
    await openFromExercise();
    expect(rack().getAllByRole('button', { name: /In je open sets/ }).map((b) => b.textContent)).toContain(next);
    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
  });

  it('a dumbbell that is not there: the done set stays, the open sets move, and the sheet shows it', async () => {
    const before = weights();
    fireEvent.click(setBox(1));
    await wait(10);
    await openFromExercise();
    fireEvent.click(rack().getByRole('button', { name: /^22,5 kg/ }));
    tap('Opslaan');
    await wait(10);
    const after = weights();
    expect(after[0]).toBe(before[0]);
    expect(setBox(1).getAttribute('aria-checked')).toBe('true');
    expect(after[1]).not.toBe(before[1]);
    expect(screen.getByRole('status', { name: 'Je volgende sets' }).textContent).toContain(`${after[1]} kg`);
    expect(settings.strengthModel.profiles?.[0].dumbbells.offKg).toHaveLength(1);
    tap('Begrepen');
    await wait(500);
    expect(screen.queryByText('Je volgende sets')).toBeNull();
  });

  it('a tip to go heavier goes when its dumbbell is gone, also when no set moved', async () => {
    settings = { strengthModel: { ...settings.strengthModel, profiles: [{ ...DEFAULT_PROFILE, id: 'a', name: 'Proefzaal', dumbbells: { startKg: 0.5, stepKg: 0.5, upToKg: 30, thenStepKg: 0.5, maxKg: 30 } }], quickRir: true, heavierMode: 'vragen' } as typeof settings.strengthModel };
    show();
    fireEvent.click(setBox(1));
    await wait(10);
    tap('5+ over, set 1');
    await wait(10);
    const before = weights();
    const tipped = /(\d+(?:,\d+)?) kg/.exec(screen.getByTestId('forge-zwaarder').textContent ?? '')![1];
    expect(before).not.toContain(tipped);
    await openFromExercise();
    fireEvent.click(rack().getByRole('button', { name: new RegExp(`^${tipped} kg`) }));
    tap('Opslaan');
    await wait(500);
    expect(screen.queryByTestId('forge-zwaarder')).toBeNull();
    expect(weights()).toEqual(before);
  });

  it('never closes in silence with a change you did not save', async () => {
    await openFromExercise();
    fireEvent.click(rack().getByRole('button', { name: /^22,5 kg/ }));
    tap('Sluiten');
    await wait(500);
    expect(screen.getByRole('alert').textContent).toBe('Je hebt nog niet opgeslagen.');
    tap('Niet opslaan');
    await wait(500);
    expect(screen.queryByRole('group', { name: 'Dumbbells' })).toBeNull();
    expect(settings.strengthModel.profiles?.[0].dumbbells.offKg).toBeUndefined();
  });

  it('a save that fails or stalls says so, keeps your taps and changes no set', async () => {
    const before = weights();
    await openFromExercise();
    fireEvent.click(rack().getByRole('button', { name: /^22,5 kg/ }));
    answer = 'fail';
    tap('Opslaan');
    await wait(10);
    expect(screen.getByRole('alert').textContent).toContain('Opslaan lukte niet');
    answer = 'never';
    tap('Opslaan');
    await wait(9000);
    expect(screen.getByRole('alert').textContent).toContain('Opslaan duurt langer');
    expect(rack().getByRole('button', { name: /^22,5 kg/ }).getAttribute('aria-pressed')).toBe('false');
    expect(weights()).toEqual(before);
  });
});
