// @vitest-environment happy-dom
// The hook may never load for ever: a failed write falls back to reading, and when that fails too there is an error
// state with Opnieuw proberen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import { DEFAULT_SETTINGS } from '../../../storage/settings/databaseSettings';
import { forgetSharedMilestoneRows, useStrengthMilestones } from './useStrengthMilestones';

const row: StrengthMilestoneRow = { id: 'volhouden:10', milestoneId: 'volhouden:10', clearedDate: '2026-12-03', sourceSessionLogId: 'l1' };
const store = vi.hoisted(() => ({ record: 'ok' as 'ok' | 'fail', load: 'ok' as 'ok' | 'fail', recordCalls: 0 }));

vi.mock('../../../storage/forge/strengthMilestones', () => ({
  recordStrengthMilestones: async () => {
    store.recordCalls += 1;
    if (store.record === 'fail') throw new Error('schrijven mislukt');
    return { store: { rows: [row] }, added: [] };
  },
  loadStrengthMilestones: async () => {
    if (store.load === 'fail') throw new Error('lezen mislukt');
    return { rows: [row] };
  },
}));

// Fixed references: a new list at every render would keep changing the input of the hook.
const APP = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => APP.value }));

describe('useStrengthMilestones', () => {
  beforeEach(() => {
    APP.value = { sessionLogs: [], settings: DEFAULT_SETTINGS, strengthProgramStrategies: [], loading: false }; store.record = 'ok'; store.load = 'ok'; store.recordCalls = 0; forgetSharedMilestoneRows(); });

  it('gives the rows after the update', async () => {
    const { result } = renderHook(() => useStrengthMilestones());
    expect(result.current.state.phase).toBe('loading');
    await waitFor(() => expect(result.current.state).toEqual({ phase: 'ready', rows: [row] }));
  });

  it('two screens with the same data calculate once (the row Mijlpalen and the proposal on Forge)', async () => {
    const one = renderHook(() => useStrengthMilestones());
    const two = renderHook(() => useStrengthMilestones());
    await waitFor(() => expect(one.result.current.state.phase).toBe('ready'));
    await waitFor(() => expect(two.result.current.state.phase).toBe('ready'));
    expect(store.recordCalls).toBe(1);
  });

  it('falls back to reading if updating fails', async () => {
    store.record = 'fail';
    const { result } = renderHook(() => useStrengthMilestones());
    await waitFor(() => expect(result.current.state).toEqual({ phase: 'ready', rows: [row] }));
  });

  it('a round that fell back to reading is not kept: the next screen tries again', async () => {
    store.record = 'fail';
    const one = renderHook(() => useStrengthMilestones());
    await waitFor(() => expect(one.result.current.state.phase).toBe('ready'));
    store.record = 'ok';
    const two = renderHook(() => useStrengthMilestones());
    await waitFor(() => expect(two.result.current.state.phase).toBe('ready'));
    expect(store.recordCalls).toBe(2);
  });

  it('shows an error state if reading fails too, and Opnieuw proberen loads again', async () => {
    store.record = 'fail';
    store.load = 'fail';
    const { result } = renderHook(() => useStrengthMilestones());
    await waitFor(() => expect(result.current.state.phase).toBe('failed'));
    store.record = 'ok';
    act(() => result.current.retry());
    expect(result.current.state.phase).toBe('loading');
    await waitFor(() => expect(result.current.state).toEqual({ phase: 'ready', rows: [row] }));
    expect(store.recordCalls).toBeGreaterThan(1);
  });
});
