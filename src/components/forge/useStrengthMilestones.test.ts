// @vitest-environment happy-dom
// ASCEND: useStrengthMilestones echt gerenderd (renderHook), met een nagemaakte opslag. De hook mag nooit eindeloos laden:
// een mislukte schrijfpoging valt terug op lezen, en lukt ook dat niet dan staat er een foutstand met Opnieuw proberen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { StrengthMilestoneRow } from '../../models/strengthMilestone';
import { DEFAULT_SETTINGS } from '../../storage/databaseSettings';
import { forgetSharedMilestoneRows, useStrengthMilestones } from './useStrengthMilestones';

const row: StrengthMilestoneRow = { id: 'volhouden:10', milestoneId: 'volhouden:10', clearedDate: '2026-12-03', sourceSessionLogId: 'l1' };
const store = vi.hoisted(() => ({ record: 'ok' as 'ok' | 'fail', load: 'ok' as 'ok' | 'fail', recordCalls: 0 }));

vi.mock('../../storage/strengthMilestones', () => ({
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

// Vaste verwijzingen: een nieuwe lijst bij elke tekening zou de invoer van de hook steeds veranderen.
const APP = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => APP.value }));

describe('useStrengthMilestones', () => {
  beforeEach(() => {
    APP.value = { sessionLogs: [], settings: DEFAULT_SETTINGS, strengthProgramStrategies: [], loading: false }; store.record = 'ok'; store.load = 'ok'; store.recordCalls = 0; forgetSharedMilestoneRows(); });

  it('geeft de rijen na het bijwerken', async () => {
    const { result } = renderHook(() => useStrengthMilestones());
    expect(result.current.state.phase).toBe('loading');
    await waitFor(() => expect(result.current.state).toEqual({ phase: 'ready', rows: [row] }));
  });

  it('twee schermen met dezelfde gegevens rekenen één keer (de rij Mijlpalen en het voorstel op Forge)', async () => {
    const one = renderHook(() => useStrengthMilestones());
    const two = renderHook(() => useStrengthMilestones());
    await waitFor(() => expect(one.result.current.state.phase).toBe('ready'));
    await waitFor(() => expect(two.result.current.state.phase).toBe('ready'));
    expect(store.recordCalls).toBe(1);
  });

  it('valt terug op lezen als bijwerken mislukt', async () => {
    store.record = 'fail';
    const { result } = renderHook(() => useStrengthMilestones());
    await waitFor(() => expect(result.current.state).toEqual({ phase: 'ready', rows: [row] }));
  });

  it('toont een foutstand als ook lezen mislukt, en Opnieuw proberen laadt weer', async () => {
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
