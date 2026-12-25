// @vitest-environment happy-dom
// "Sportschool wijzigen" while it saves. Made-up gyms and log.

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE } from '../../../engine/forge/program/strengthSettings/gymProfile';
import type { SessionLog } from '../../../models/training';

const profiles = ['a', 'b', 'c'].map((id) => ({ ...DEFAULT_PROFILE, id, name: `Sportschool ${id.toUpperCase()}` }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: { strengthModel: { profiles, activeProfileId: 'a' } }, sessionLogs: [], updateSettings: async () => undefined, refresh: async () => undefined }) }));
let done: (at: string | undefined) => void = () => undefined;
const correctGymNow = vi.fn((..._args: unknown[]) => new Promise<string | undefined>((resolve) => { done = resolve; }));
vi.mock('../../../storage/forge/gymCorrection', () => ({ correctGymNow: (...args: unknown[]) => correctGymNow(...args), undoGymCorrectionNow: async () => true }));

const { GymCorrectionSheet } = await import('./GymCorrectionSheet');

const log: SessionLog = {
  id: 'k1', templateId: 't', type: 'strength', completedDate: '2026-10-01', completedAt: '2026-10-01T18:00:00.000Z', variant: 'full', durationMinutes: 50, source: 'manual', gymProfileId: 'a',
  strengthData: [{ exerciseId: 'seated-cable-row', exerciseName: 'Seated Cable Row', sets: [{ reps: 10, weightKg: 45, rir: 2 }] }],
};

afterEach(cleanup);

it('while it saves every gym is off, so a second tap does nothing; after it they are on again', async () => {
  render(createElement(GymCorrectionSheet, { log, onClose: () => undefined }));
  const row = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name: new RegExp(name) });
  expect(row('Sportschool B').disabled).toBe(false);
  fireEvent.click(row('Sportschool B'));
  expect(['A', 'B', 'C'].map((n) => row(`Sportschool ${n}`).disabled)).toEqual([true, true, true]);
  fireEvent.click(row('Sportschool C'));
  expect(correctGymNow).toHaveBeenCalledTimes(1);
  await act(async () => { done('2026-10-20T19:00:00.000Z'); });
  expect(screen.getByRole('status').textContent).toContain('Aangepast naar Sportschool B.');
  expect(row('Sportschool C').disabled).toBe(false);
});
