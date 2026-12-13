import { afterEach, describe, expect, it, vi } from 'vitest';
import { runGuarded } from './guardedAction';

const TEXTS = { ms: 1000, failText: 'Mislukt.', slowText: 'Te lang.' };

describe('runGuarded', () => {
  afterEach(() => vi.useRealTimers());

  it('geeft de uitkomst bij succes', async () => {
    expect(await runGuarded(async () => 7, TEXTS)).toEqual({ ok: true, value: 7 });
  });

  it('zegt het bij een fout', async () => {
    expect(await runGuarded(async () => { throw new Error('stuk'); }, TEXTS)).toEqual({ ok: false, timedOut: false, text: 'Mislukt.' });
  });

  it('geeft op na de tijd als het werk blijft hangen', async () => {
    vi.useFakeTimers();
    const pending = runGuarded(() => new Promise<number>(() => {}), TEXTS);
    await vi.advanceTimersByTimeAsync(1001);
    expect(await pending).toEqual({ ok: false, timedOut: true, text: 'Te lang.' });
  });
});
