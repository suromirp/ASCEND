// @vitest-environment happy-dom
// ASCEND: useLevelWrite na de tijdsgrens (Warden fase 4, punt D): geen bewering dat er niets veranderde, en een late
// uitkomst sluit het blad of zegt alsnog dat het niet lukte. Alles nagemaakt.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { LEVEL_SAVE_MS } from '../../engine/levelSheet';
import { useLevelWrite } from './useLevelWrite';

const gate = vi.hoisted(() => ({ resolve: undefined as undefined | (() => void), reject: undefined as undefined | ((e: unknown) => void), mode: 'hang' as 'hang' | 'fail' }));
vi.mock('../../storage/strengthLevelWrite', () => ({
  writeLevelChange: () => (gate.mode === 'fail'
    ? Promise.reject(new Error('kapot'))
    : new Promise<void>((resolve, reject) => { gate.resolve = resolve; gate.reject = reject; })),
}));
const updateSettings = vi.fn(async () => ({}));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ updateSettings }) }));

describe('useLevelWrite', () => {
  beforeEach(() => { vi.useFakeTimers(); gate.mode = 'hang'; updateSettings.mockClear(); });
  afterEach(() => { vi.useRealTimers(); });

  it('na de grens: nog niet bevestigd; komt het daarna klaar, dan gaat het blad dicht', async () => {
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

  it('na de grens mislukt het alsnog: dan pas de zin dat het niet lukte', async () => {
    const done = vi.fn();
    const { result } = renderHook(() => useLevelWrite());
    await act(async () => { void result.current.write((m) => m, done); });
    await act(async () => { await vi.advanceTimersByTimeAsync(LEVEL_SAVE_MS + 10); });
    expect(result.current.problem).toBe('slow');
    await act(async () => { gate.reject?.(new Error('kapot')); await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.problem).toBe('failed');
    expect(done).not.toHaveBeenCalled();
  });

  it('een fout voor de grens: niet gelukt, het blad blijft open', async () => {
    gate.mode = 'fail';
    const done = vi.fn();
    const { result } = renderHook(() => useLevelWrite());
    await act(async () => { await result.current.write((m) => m, done); });
    expect(result.current.problem).toBe('failed');
    expect(done).not.toHaveBeenCalled();
  });
});
