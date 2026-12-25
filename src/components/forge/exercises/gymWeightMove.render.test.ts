// @vitest-environment happy-dom
// "Sportschool wijzigen" offers to move the machine weights along. Made-up gyms and log.

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE, type GymProfile } from '../../../engine/forge/program/strengthSettings/gymProfile';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { SessionLog } from '../../../models/training';

const EX = 'seated-cable-row';
const AT = '2026-10-20T19:00:00.000Z';
const gym = (id: string, kg: number[]): GymProfile => ({ ...DEFAULT_PROFILE, id, name: `Sportschool ${id.toUpperCase()}`, exerciseStandsKg: { [EX]: { kg } } });
let settings: { strengthModel: StrengthSettings };
let sessionLogs: SessionLog[] = [];
let failing = false;
let late = false;
let show: (log?: SessionLog) => void = () => undefined;
const updateSettings = async (patch: typeof settings) => {
  if (failing) throw new Error('nagemaakt');
  settings = { ...settings, ...patch };
  show();
  if (late) throw new Error('nagemaakt');
};
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings, sessionLogs, updateSettings, refresh: async () => undefined }) }));
vi.mock('../../../storage/forge/learnedWeights', async (original) => ({ ...(await original<object>()), readLearnedWeightSettings: async () => settings.strengthModel }));
vi.mock('../../../storage/forge/gymCorrection', () => ({ correctGymNow: async () => AT, undoGymCorrectionNow: async () => true }));

const { GymCorrectionSheet } = await import('./GymCorrectionSheet');

const plain: SessionLog = {
  id: 'k1', templateId: 't', type: 'strength', completedDate: '2026-10-01', completedAt: '2026-10-01T18:00:00.000Z', variant: 'full', durationMinutes: 50, source: 'manual', gymProfileId: 'a',
  strengthData: [{ exerciseId: EX, exerciseName: 'Seated Cable Row', sets: [{ reps: 10, weightKg: 32, rir: 2 }, { reps: 10, weightKg: 34.5, rir: 2 }] }],
};
const corrected: SessionLog = { ...plain, gymCorrection: { wasGymProfileId: 'a', nowGymProfileId: 'b', at: AT } };

function open(log: SessionLog) {
  sessionLogs = [log];
  let now = log;
  const page = () => createElement(GymCorrectionSheet, { log: now, onClose: () => undefined });
  const view = render(page());
  show = (next = now) => {
    now = next;
    sessionLogs = [now];
    view.rerender(page());
  };
}
const offer = () => screen.queryByTestId('standen-verhuizen');
const tap = (name: string | RegExp) => act(async () => {
  fireEvent.click(screen.getByRole('button', { name }));
  await new Promise((resolve) => setTimeout(resolve, 0));
});
const heldKg = () => settings.strengthModel.profiles!.map((p) => p.exerciseStandsKg?.[EX]?.kg);

beforeEach(() => {
  failing = false;
  late = false;
  settings = { strengthModel: { profiles: [gym('a', [30, 32, 34.5]), gym('b', [27])], activeProfileId: 'a' } };
});
afterEach(cleanup);

describe('the machine weights in Sportschool wijzigen', () => {
  it('asks only after another gym was chosen, and Akkoord moves them', async () => {
    open(plain);
    expect(offer()).toBeNull();
    await tap(/Sportschool B/);
    expect(offer()?.textContent).toContain('Seated Cable Row32 en 34,5 kg');
    expect(heldKg()).toEqual([[30, 32, 34.5], [27]]);
    await tap('Akkoord');
    expect(heldKg()).toEqual([[30], [27, 32, 34.5]]);
    expect(offer()?.textContent).toContain('De standen staan nu bij Sportschool B.');
  });

  it('is one card to read at a glance: the gym in the question, a row per machine, one short line', () => {
    open(corrected);
    const card = offer()!;
    expect(card.className).toContain('ui-card');
    const row = card.querySelector('li')!;
    expect([...row.querySelectorAll('span')].map((s) => s.textContent)).toEqual(['Seated Cable Row', '32 en 34,5 kg']);
    expect([...card.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Horen deze standen bij Sportschool B?', 'Akkoord haalt ze weg bij Sportschool A. Zelf daar ingevuld? Kies Liever niet.']);
  });

  it('asks it too for a log that was corrected earlier', () => {
    open(corrected);
    expect(offer()?.textContent).toContain('Horen deze standen bij Sportschool B?');
  });

  it('taking the correction back offers nothing when nothing had moved', async () => {
    open(corrected);
    await tap('Terugzetten naar Sportschool A');
    expect(offer()).toBeNull();
  });

  it('a write that fails says so, changes nothing and can be tried again', async () => {
    open(corrected);
    failing = true;
    await tap('Akkoord');
    expect(screen.getByRole('alert').textContent).toContain('Verhuizen duurde te lang of lukte niet.');
    expect(heldKg()).toEqual([[30, 32, 34.5], [27]]);
    failing = false;
    await tap('Akkoord');
    expect(heldKg()).toEqual([[30], [27, 32, 34.5]]);
  });

  it('a wrong tap put right at once leaves a weight the other gym had of its own', async () => {
    settings.strengthModel.profiles![1] = gym('b', [27, 32]);
    open(plain);
    await tap(/Sportschool B/);
    show(corrected);
    await tap('Terugzetten naar Sportschool A');
    expect(offer()).toBeNull();
  });

  it('after two corrections the way back still finds the weights in the middle gym', async () => {
    settings.strengthModel.profiles!.push(gym('c', [20]));
    open(plain);
    await tap(/Sportschool B/);
    show(corrected);
    await tap('Akkoord');
    await tap(/Sportschool C/);
    show({ ...plain, gymCorrection: { wasGymProfileId: 'a', nowGymProfileId: 'c', at: AT } });
    await tap('Liever niet');
    await tap('Terugzetten naar Sportschool A');
    expect(offer()?.textContent).toContain('Horen deze standen bij Sportschool A?');
    await tap('Akkoord');
    expect(heldKg()).toEqual([[30, 32, 34.5], [27], [20]]);
  });

  it('a write that lands after it was called failed still offers the way back', async () => {
    open(corrected);
    late = true;
    await tap('Akkoord');
    expect(offer()?.textContent).toContain('De standen staan nu bij Sportschool B.');
    late = false;
    await tap('Verhuizen ongedaan maken');
    expect(heldKg()).toEqual([[30, 32, 34.5], [27]]);
  });

  it('after a write that failed it never says the weights moved, also when the proposal goes away', async () => {
    open(corrected);
    failing = true;
    await tap('Akkoord');
    failing = false;
    await act(async () => { await updateSettings({ strengthModel: { ...settings.strengthModel, learnStands: false } }); });
    expect(offer()).toBeNull();
  });

  it('says "de andere" only about a gym that keeps some of them', async () => {
    settings.strengthModel.profiles![1] = { ...gym('b', []), exerciseStandsKg: undefined, exerciseWeightsKg: { [EX]: [32, 34.5] } };
    settings.strengthModel.profiles!.push(gym('c', [20]));
    open(corrected);
    await tap(/Sportschool C/);
    expect(offer()?.textContent).toContain('32 en 34,5 kg blijft ook in Sportschool B.');
    expect(offer()?.textContent).toContain('Akkoord haalt ze weg bij Sportschool A.');
  });
});
