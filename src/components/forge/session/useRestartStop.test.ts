// @vitest-environment happy-dom
// Renders the hook with a made-up storage that waits. When you tick a set while saving runs, reckoning again must not
// wipe that set.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const store = vi.hoisted(() => ({ resolve: undefined as undefined | (() => void), fail: false }));

vi.mock('../../../storage/planning/blockEndWrite', () => ({
  writeLightChange: () => new Promise<void>((resolve, reject) => {
    store.resolve = () => (store.fail ? reject(new Error('vol')) : resolve());
  }),
}));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ updateSettings: async () => undefined }) }));

import { useRestartStop } from './useRestartStop';

const CALM = { restart: true, blockId: 'b', program: undefined };

beforeEach(() => {
  store.resolve = undefined;
  store.fail = false;
});

describe('Stoppen met rustig terug', () => {
  it('ticking off while saving stays ticked: after that do not recalculate', async () => {
    const calls: boolean[] = [];
    const onStopped = (replan: boolean) => { calls.push(replan); };
    const { result, rerender } = renderHook(({ started }) => useRestartStop('2026-12-09', started, onStopped, CALM), { initialProps: { started: false } });
    let pending: Promise<void> | undefined;
    act(() => { pending = result.current.stop(); });
    expect(result.current.busy).toBe(true);
    // Meanwhile a set is ticked.
    rerender({ started: true });
    await act(async () => { store.resolve?.(); await pending; });
    expect(calls).toEqual([false]);
    expect(result.current.busy).toBe(false);
  });

  it('nothing ticked: recalculate with all your sets', async () => {
    const calls: boolean[] = [];
    const { result } = renderHook(() => useRestartStop('2026-12-09', false, (replan) => { calls.push(replan); }, CALM));
    let pending: Promise<void> | undefined;
    act(() => { pending = result.current.stop(); });
    await act(async () => { store.resolve?.(); await pending; });
    expect(calls).toEqual([true]);
  });

  it('if saving fails, everything stays and there is a notice', async () => {
    store.fail = true;
    const calls: boolean[] = [];
    const { result } = renderHook(() => useRestartStop('2026-12-09', false, (replan) => { calls.push(replan); }, CALM));
    let pending: Promise<void> | undefined;
    act(() => { pending = result.current.stop(); });
    await act(async () => { store.resolve?.(); await pending; });
    expect(calls).toEqual([]);
    expect(result.current.note).toBe('Opslaan lukte niet. Er is niets veranderd.');
    expect(result.current.busy).toBe(false);
  });
});
