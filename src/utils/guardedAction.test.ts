import { afterEach, describe, expect, it, vi } from 'vitest';
import { runGuarded } from './guardedAction';

const TEXTS = { ms: 1000, failText: 'Mislukt.', slowText: 'Te lang.' };

describe('runGuarded', () => {
  afterEach(() => vi.useRealTimers());

  it('gives the outcome on success', async () => {
    expect(await runGuarded(async () => 7, TEXTS)).toEqual({ ok: true, value: 7 });
  });

  it('says so on an error', async () => {
    expect(await runGuarded(async () => { throw new Error('stuk'); }, TEXTS)).toEqual({ ok: false, timedOut: false, text: 'Mislukt.' });
  });

  it('gives up after the time when the work keeps hanging', async () => {
    vi.useFakeTimers();
    const pending = runGuarded(() => new Promise<number>(() => {}), TEXTS);
    await vi.advanceTimersByTimeAsync(1001);
    expect(await pending).toEqual({ ok: false, timedOut: true, text: 'Te lang.' });
  });
});
