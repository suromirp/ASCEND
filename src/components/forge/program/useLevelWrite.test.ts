// @vitest-environment happy-dom
// After the time limit the sheet may not claim that nothing changed. A late outcome closes it or says after all that
// it failed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { LEVEL_SAVE_MS } from '../../../engine/forge/program/levelSheet';
import { useLevelWrite } from './useLevelWrite';

const gate = vi.hoisted(() => ({ resolve: undefined as undefined | (() => void), reject: undefined as undefined | ((e: unknown) => void), mode: 'hang' as 'hang' | 'fail' }));
vi.mock('../../../storage/forge/strengthLevelWrite', () => ({
  writeLevelChange: () => (gate.mode === 'fail'
    ? Promise.reject(new Error('kapot'))
    : new Promise<void>((resolve, reject) => { gate.resolve = resolve; gate.reject = reject; })),
}));
const updateSettings = vi.fn(async () => ({}));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ updateSettings }) }));

describe('useLevelWrite', () => {
  beforeEach(() => { vi.useFakeTimers(); gate.mode = 'hang'; updateSettings.mockClear(); });
  afterEach(() => { vi.useRealTimers(); });

  it('after the limit: not yet confirmed; if it finishes afterwards, the sheet closes', async () => {
    const done = vi.fn();
    const { result } = renderHook(() => useLevelWrite());
    await act(async () => { void result.current.write((m) => m, done); });
    await act(async () => { await vi.advanceTimersByTimeAsync(LEVEL_SAVE_MS + 10); });
    expect(result.current.problem).toBe('slow');
    expect(result.current.busy).toBe(false);
    expect(done).not.toHaveBeenCalled();
    await act(async () => { gate.resolve?.(); await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.problem).toBeUndefined();
    expect(done).toHaveBeenCalledTimes(1);
    expect(updateSettings).toHaveBeenCalledWith({});
  });

  it('after the limit it fails after all: only then the sentence that it failed', async () => {
    const done = vi.fn();
    const { result } = renderHook(() => useLevelWrite());
    await act(async () => { void result.current.write((m) => m, done); });
    await act(async () => { await vi.advanceTimersByTimeAsync(LEVEL_SAVE_MS + 10); });
    expect(result.current.problem).toBe('slow');
    await act(async () => { gate.reject?.(new Error('kapot')); await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.problem).toBe('failed');
    expect(done).not.toHaveBeenCalled();
  });

  it('a late outcome of an older write does not close the sheet while a newer one runs', async () => {
    const [older, newer] = [vi.fn(), vi.fn()];
    const { result } = renderHook(() => useLevelWrite());
    await act(async () => { void result.current.write((m) => m, older); });
    await act(async () => { await vi.advanceTimersByTimeAsync(LEVEL_SAVE_MS + 10); });
    const late = gate.resolve;
    await act(async () => { void result.current.write((m) => m, newer); });
    await act(async () => { late?.(); await vi.advanceTimersByTimeAsync(1); });
    expect(older).not.toHaveBeenCalled();
    expect(result.current.busy).toBe(true);
    await act(async () => { gate.resolve?.(); await vi.advanceTimersByTimeAsync(1); });
    expect(newer).toHaveBeenCalledTimes(1);
  });

  it('an error before the limit: failed, the sheet stays open', async () => {
    gate.mode = 'fail';
    const done = vi.fn();
    const { result } = renderHook(() => useLevelWrite());
    await act(async () => { await result.current.write((m) => m, done); });
    expect(result.current.problem).toBe('failed');
    expect(done).not.toHaveBeenCalled();
  });
});
