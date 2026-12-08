// @vitest-environment happy-dom
// ASCEND: Stoppen met rustig terug echt gerenderd (renderHook) met een nagemaakte opslag die even wacht. Vink je een
// set af terwijl het opslaan loopt, dan mag het opnieuw rekenen die set niet wissen (Warden fase 6, punt 2).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const store = vi.hoisted(() => ({ resolve: undefined as undefined | (() => void), fail: false }));

vi.mock('../../storage/blockEndWrite', () => ({
  writeLightChange: () => new Promise<void>((resolve, reject) => {
    store.resolve = () => (store.fail ? reject(new Error('vol')) : resolve());
  }),
}));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ updateSettings: async () => undefined }) }));

import { useRestartStop } from './useRestartStop';

beforeEach(() => {
  store.resolve = undefined;
  store.fail = false;
});

describe('Stoppen met rustig terug', () => {
  it('afvinken tijdens opslaan blijft afgevinkt: daarna niet opnieuw rekenen', async () => {
    const calls: boolean[] = [];
    const onStopped = (replan: boolean) => { calls.push(replan); };
    const { result, rerender } = renderHook(({ started }) => useRestartStop('2026-12-09', started, onStopped), { initialProps: { started: false } });
    let pending: Promise<void> | undefined;
    act(() => { pending = result.current.stop(); });
    expect(result.current.busy).toBe(true);
    // Intussen een set afgevinkt.
    rerender({ started: true });
    await act(async () => { store.resolve?.(); await pending; });
    expect(calls).toEqual([false]);
    expect(result.current.busy).toBe(false);
  });

  it('niets afgevinkt: opnieuw rekenen met al je sets', async () => {
    const calls: boolean[] = [];
    const { result } = renderHook(() => useRestartStop('2026-12-09', false, (replan) => { calls.push(replan); }));
    let pending: Promise<void> | undefined;
    act(() => { pending = result.current.stop(); });
    await act(async () => { store.resolve?.(); await pending; });
    expect(calls).toEqual([true]);
  });

  it('mislukt het opslaan, dan blijft alles staan en staat er een melding', async () => {
    store.fail = true;
    const calls: boolean[] = [];
    const { result } = renderHook(() => useRestartStop('2026-12-09', false, (replan) => { calls.push(replan); }));
    let pending: Promise<void> | undefined;
    act(() => { pending = result.current.stop(); });
    await act(async () => { store.resolve?.(); await pending; });
    expect(calls).toEqual([]);
    expect(result.current.note).toBe('Opslaan lukte niet. Er is niets veranderd.');
    expect(result.current.busy).toBe(false);
  });
});
