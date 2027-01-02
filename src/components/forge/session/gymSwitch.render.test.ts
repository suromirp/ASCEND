// @vitest-environment happy-dom
// "Wisselen" of the gym in a running training, on the real training screen. Made-up gyms and trainings.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { DEFAULT_PROFILE } from '../../../engine/forge/program/strengthSettings/gymProfile';
import { mergeStrengthChange } from '../../../engine/forge/program/strengthSettings/strengthSettingsMerge';
import type { SessionLog, SessionTemplate } from '../../../models/training';

const { templates, program } = buildDefaultProgramData();
const template: SessionTemplate = {
  ...templates.find((t) => t.type === 'strength')!,
  id: 'tpl_gym_switch', name: 'Rug',
  exercises: [{ id: 'ex1', exerciseName: 'Seated Cable Row', sets: 3, reps: '8-10', priority: 'core' }],
};
const gym = (id: string) => ({ ...DEFAULT_PROFILE, id, name: `Sportschool ${id.toUpperCase()}`, stackStepKg: 5 });
const old = (id: string, date: string, gymProfileId: string, kg: number): SessionLog => ({
  id, templateId: template.id, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual', gymProfileId,
  strengthData: [{ exerciseId: 'seated-cable-row', exerciseName: 'Seated Cable Row', sets: [1, 2, 3].map(() => ({ reps: 9, weightKg: kg, rir: 2, kind: 'work' as const })) }],
});
const sessionLogs = [old('a1', '2026-10-01', 'a', 60), old('a2', '2026-10-06', 'a', 60), old('b1', '2026-10-02', 'b', 40), old('b2', '2026-10-07', 'b', 40)];

// The write of another gym: each test decides when and how it ends. Any other setting is written at once.
let write: { resolve: (over?: { activeProfileId?: string }) => void; reject: (e: Error) => void } | undefined;
let settings: { strengthModel: { activeProfileId?: string } };
let show: () => void = () => undefined;
const updateSettings = (patch: Partial<typeof settings>) => new Promise<typeof settings>((resolve, reject) => {
  // As in the app: only what this change differs from the model on the screen is stored.
  const shown = settings.strengthModel;
  const store = (over = {}) => {
    if (patch.strengthModel) settings = { ...settings, strengthModel: { ...mergeStrengthChange(shown, patch.strengthModel, settings.strengthModel), ...over } };
    show();
    resolve(settings);
  };
  if ((patch.strengthModel ?? settings.strengthModel).activeProfileId === settings.strengthModel.activeProfileId) store();
  else write = { resolve: store, reject };
});
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings, updateSettings, strengthExternal: false, program, templates: [template], plannedSessions: [], sessionLogs, injuryNotes: [], trainingGoals: [], goalMilestones: [],
    strengthProgramStrategies: [], templateById: new Map([[template.id, template]]), refresh: async () => undefined,
    leftOut: { putBack: async () => undefined, takeOff: async () => undefined },
  }),
}));
// The machine weights read what is stored just before a write.
vi.mock('../../../storage/forge/learnedWeights', async (original) => ({ ...(await original<object>()), readLearnedWeightSettings: async () => settings.strengthModel }));
vi.mock('./useWakeLock', () => ({ useWakeLock: () => undefined }));

const { ForgeWorkout } = await import('./forgeWorkout/ForgeWorkout');

const page = () => createElement(MemoryRouter, null, createElement(ForgeWorkout, { template, program, onClose: () => undefined }));

beforeEach(() => {
  sessionLogs.splice(2, 2, old('b1', '2026-10-02', 'b', 40), old('b2', '2026-10-07', 'b', 40));
  vi.useFakeTimers({ now: Date.parse('2026-10-13T18:00:00Z') });
  // The drawings load over the network; none here.
  vi.stubGlobal('fetch', () => Promise.reject(new Error('geen netwerk')));
  // happy-dom rejects a cancelled animation; without `animate` the rest bar just stands still.
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel: () => undefined } as Animation);
  localStorage.clear();
  write = undefined;
  settings = { strengthModel: { profiles: [gym('a'), gym('b')], activeProfileId: 'a', quickRir: false, learnStands: false } as { activeProfileId?: string } };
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
const line = () => screen.getByTestId('forge-sportschool').textContent ?? '';

const tap = (name: string | RegExp) => { fireEvent.click(screen.getByRole('button', { name })); };
const weights = () => [1, 2, 3].map((n) => screen.getByRole('button', { name: new RegExp(`^Gewicht, set ${n}:`) }).textContent);
const setBox = (n: number) => screen.getByRole('checkbox', { name: `Set ${n} gedaan` });
const doneSets = () => [1, 2, 3].filter((n) => setBox(n).getAttribute('aria-checked') === 'true');
async function chooseB() {
  tap(/^Sportschool wisselen/);
  await wait(10);
  fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Sportschool' })).getByRole('radio', { name: 'Sportschool B' }));
  await wait(1000);
  expect(write).toBeDefined();
}
async function land() {
  await act(async () => { write!.resolve(); });
  await wait(10);
}

describe('switching gym in a training', () => {
  it('after a ticked set: that set stays, the open sets take the numbers of the other gym, and the line says so', async () => {
    expect(weights()).toEqual(['60', '60', '60']);
    fireEvent.click(setBox(1));
    await chooseB();
    await land();
    const after = weights();
    expect(after[0]).toBe('60');
    expect(Number(after[1])).toBeLessThan(50);
    expect(Number(after[2])).toBeLessThan(50);
    expect(doneSets()).toEqual([1]);
    expect(line()).toContain('Sportschool: Sportschool B');
    expect(line()).toContain('Je gedane sets blijven staan.');
    expect(line()).not.toContain('niet opnieuw');
  });

  it('a set added while it saves: the exercise stays as it is and the line names it', async () => {
    fireEvent.click(setBox(1));
    await chooseB();
    tap(/Set toevoegen/);
    await wait(10);
    await land();
    expect(weights()).toEqual(['60', '60', '60']);
    expect(line()).toContain('Seated Cable Row rekent niet opnieuw, want je paste de sets aan.');
  });

  it('a first set ticked while it saves is not wiped', async () => {
    await chooseB();
    fireEvent.click(setBox(1));
    await wait(10);
    await land();
    expect(doneSets()).toEqual([1]);
    expect(weights()[0]).toBe('60');
    expect(Number(weights()[1])).toBeLessThan(50);
  });

  it('nothing ticked: every set takes the numbers of the other gym', async () => {
    await chooseB();
    await land();
    expect(weights().map(Number).every((kg) => kg < 50)).toBe(true);
  });

  it('nothing ticked, but a set added: it stays and the line names the exercise', async () => {
    tap(/Set toevoegen/);
    await wait(10);
    await chooseB();
    await land();
    expect(screen.getAllByRole('checkbox', { name: /^Set \d gedaan$/ })).toHaveLength(4);
    expect(line()).toContain('Seated Cable Row rekent niet opnieuw, want je paste de sets aan.');
  });

  it('a write that stalls asks to check the gym, because it can still land', async () => {
    fireEvent.click(setBox(1));
    await chooseB();
    await wait(8000);
    expect(line()).toContain('Kijk voor je afrondt of je sportschool klopt');
    expect(weights()).toEqual(['60', '60', '60']);
    // A set ticked in the meantime stays too.
    fireEvent.click(setBox(2));
    await land();
    expect(line()).toContain('Sportschool: Sportschool B');
    expect(line()).not.toContain('Kijk voor je afrondt');
    expect(line()).toContain('Je gedane sets blijven staan.');
    expect(doneSets()).toEqual([1, 2]);
    expect(weights().slice(0, 2)).toEqual(['60', '60']);
    expect(Number(weights()[2])).toBeLessThan(50);
  });

  it('nothing ticked and a write that lands late: every set still takes the numbers of the other gym', async () => {
    await chooseB();
    await wait(20_000);
    await land();
    expect(weights().map(Number).every((kg) => kg < 50)).toBe(true);
    expect(line()).not.toContain('Kijk voor je afrondt');
  });

  it('reckons with the gym that is stored when the switch lands, not with the one that was tapped', async () => {
    await chooseB();
    await wait(9000);
    // Another save went over it at the same moment and put the first gym back.
    await act(async () => { write!.resolve({ activeProfileId: 'a' }); });
    await wait(10);
    expect(line()).toContain('Sportschool: Sportschool A');
    expect(weights()).toEqual(['60', '60', '60']);
  });

  it('a weight you are typing while the switch lands does not bring the old weights back', async () => {
    await chooseB();
    tap(/^Gewicht, set 2:/);
    await wait(10);
    tap('1');
    await land();
    tap('0');
    await wait(10);
    expect(Number(weights()[0])).toBeLessThan(50);
    expect(Number(weights()[2])).toBeLessThan(50);
    expect(weights()[1]).toBe('10');
  });

  it('a warm-up set you are typing in stays when the other gym has fewer of them', async () => {
    cleanup();
    localStorage.clear();
    sessionLogs.splice(2, 2, old('b1', '2026-10-02', 'b', 10), old('b2', '2026-10-07', 'b', 10));
    const view = render(page());
    show = () => view.rerender(page());
    const warm = () => screen.queryAllByRole('button', { name: /^Gewicht, set [^\d]/ });
    const before = warm().length;
    expect(before).toBeGreaterThan(0);
    await chooseB();
    fireEvent.click(warm()[before - 1]);
    await wait(10);
    tap('1');
    await land();
    tap('0');
    await wait(10);
    expect(warm()[before - 1]?.textContent).toBe('10');
  });

  it('a write that fails late says so', async () => {
    await chooseB();
    await wait(9000);
    await act(async () => { write!.reject(new Error('nagemaakt')); });
    await wait(10);
    expect(line()).toContain('Wisselen lukte niet. Probeer het opnieuw.');
    expect(weights()).toEqual(['60', '60', '60']);
  });

  it('an older try that fails after a newer one landed says nothing', async () => {
    await chooseB();
    const older = write!;
    await wait(9000);
    await chooseB();
    await land();
    await act(async () => { older.reject(new Error('nagemaakt')); });
    await wait(10);
    expect(line()).toContain('Sportschool: Sportschool B');
    expect(line()).not.toContain('Wisselen lukte niet');
    expect(weights().map(Number).every((kg) => kg < 50)).toBe(true);
  });

  it('a write that fails says so and changes nothing', async () => {
    fireEvent.click(setBox(1));
    await chooseB();
    await act(async () => { write!.reject(new Error('nagemaakt')); });
    await wait(10);
    expect(line()).toContain('Wisselen lukte niet. Probeer het opnieuw.');
    expect(line()).toContain('Sportschool: Sportschool A');
    expect(weights()).toEqual(['60', '60', '60']);
  });

  describe('the machine weights of the ticked sets', () => {
    const stands = (id: string) => (settings.strengthModel as { profiles: { id: string; exerciseStandsKg?: Record<string, { kg: number[] }> }[] }).profiles.find((p) => p.id === id)!.exerciseStandsKg?.['seated-cable-row']?.kg;
    const offer = () => screen.queryByTestId('standen-verhuizen');
    beforeEach(() => {
      const held = (kg: number[]) => ({ exerciseStandsKg: { 'seated-cable-row': { kg } } });
      settings = { strengthModel: { profiles: [{ ...gym('a'), ...held([55, 60, 65]) }, { ...gym('b'), ...held([40]) }], activeProfileId: 'a', quickRir: false } as { activeProfileId?: string } };
      show();
    });
    async function tickAndSwitch() {
      const kg = Number(weights()[0]);
      fireEvent.click(setBox(1));
      await wait(10);
      await chooseB();
      await land();
      return kg;
    }

    it('a weight Forge filled in and you only tick is not remembered, so there is nothing to move', async () => {
      const profiles = (settings.strengthModel as unknown as { profiles: { exerciseStandsKg: Record<string, { kg: number[] }> }[] }).profiles;
      profiles[0].exerciseStandsKg['seated-cable-row'] = { kg: [55, 65] };
      show();
      await tickAndSwitch();
      expect(stands('a')).toEqual([55, 65]);
      expect(offer()).toBeNull();
    });

    it('Akkoord gives them to the other gym, a weight from an older training stays in the first too, and Terugzetten undoes it', async () => {
      const kg = await tickAndSwitch();
      expect(stands('a')).toContain(kg);
      expect(offer()?.textContent).toContain(`Horen deze standen bij Sportschool B?Seated Cable Row${kg} kg`);
      expect(offer()?.textContent).toContain('Ze komen erbij en blijven ook in Sportschool A.');
      tap('Akkoord');
      await wait(10);
      expect(stands('a')).toContain(kg);
      expect(stands('b')).toEqual([40, kg]);
      expect(offer()?.textContent).toContain('De standen staan nu bij Sportschool B.');
      tap('Verhuizen ongedaan maken');
      await wait(10);
      expect(stands('a')).toContain(kg);
      expect(stands('b')).toEqual([40]);
      expect(offer()?.textContent).toContain('Het verhuizen is teruggedraaid.');
    });

    it('the same gym tapped twice because it was slow: the offer stays as it was', async () => {
      const kg = Number(weights()[0]);
      fireEvent.click(setBox(1));
      await wait(10);
      await chooseB();
      const first = write!;
      await wait(9000);
      await chooseB();
      await act(async () => { first.resolve(); });
      await wait(10);
      const shown = offer()?.textContent;
      expect(shown).toContain(`Horen deze standen bij Sportschool B?Seated Cable Row${kg} kg`);
      await land();
      expect(offer()?.textContent).toBe(shown);
      tap('Liever niet');
      await wait(10);
      expect(offer()).toBeNull();
    });

    it('Niet nu leaves everything as it was', async () => {
      const kg = await tickAndSwitch();
      tap('Liever niet');
      await wait(10);
      expect(offer()).toBeNull();
      expect(stands('a')).toContain(kg);
      expect(stands('b')).toEqual([40]);
    });

    it('unticking the set takes the proposal away, and it stays away after switching back', async () => {
      await tickAndSwitch();
      fireEvent.click(setBox(1));
      await wait(10);
      expect(offer()).toBeNull();
      tap(/^Sportschool wisselen/);
      await wait(10);
      fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Sportschool' })).getByRole('radio', { name: 'Sportschool A' }));
      await wait(1000);
      await land();
      expect(line()).toContain('Sportschool: Sportschool A');
      expect(offer()).toBeNull();
      expect(stands('b')).toEqual([40]);
    });

    it('nothing ticked: no proposal', async () => {
      await chooseB();
      await land();
      expect(offer()).toBeNull();
    });
  });
});
