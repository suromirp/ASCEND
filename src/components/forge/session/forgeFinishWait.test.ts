import { describe, it, expect, vi } from 'vitest';
import { waitThenShow } from './forgeFinishLog';
import finishSrc from './FinishSheet.tsx?raw';

describe('waitThenShow', () => {
  it('on screen: the outcome of the earlier attempt and busy off again', async () => {
    const busy = { current: true };
    const show = vi.fn();
    expect(await waitThenShow({ busy, away: { current: false }, wait: async () => 'stored', show })).toBe(true);
    expect(show).toHaveBeenCalledWith('already');
    expect(busy.current).toBe(false);
  });

  it('gone or closing: no sentence, but busy off again anyway', async () => {
    const busy = { current: true };
    const show = vi.fn();
    expect(await waitThenShow({ busy, away: { current: true }, wait: async () => 'free', show })).toBe(false);
    expect(show).not.toHaveBeenCalled();
    expect(busy.current).toBe(false);
  });

  it('if the wait throws after all, busy is off again too', async () => {
    const busy = { current: true };
    await expect(waitThenShow({ busy, away: { current: false }, wait: async () => { throw new Error('kapot'); }, show: () => undefined })).rejects.toThrow();
    expect(busy.current).toBe(false);
  });

  it('the sheet uses it, without its own return after away', () => {
    expect(finishSrc).toContain('waitThenShow({ busy, away, wait: () => waitForEarlierSave({ plannedSessionId }), show })');
    expect(finishSrc).not.toContain('if (away.current) return;');
  });
});
