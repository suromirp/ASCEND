import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { (globalThis as Record<string, unknown>).__BUILD_TIME__ = '2026-01-01T00:00:00Z'; });
import { checkForUpdate, setSwRegistration, UPDATE_CHECK_LIMIT_MS } from './appUpdate';

const reg = (update: () => Promise<void>) => setSwRegistration({ update, installing: null, waiting: null } as unknown as ServiceWorkerRegistration);

describe('checkForUpdate', () => {
  beforeEach(() => vi.stubGlobal('navigator', { onLine: true }));
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('zegt "slow" als het zoeken blijft hangen', async () => {
    vi.useFakeTimers();
    reg(() => new Promise<void>(() => {}));
    const pending = checkForUpdate();
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_LIMIT_MS + 1);
    expect(await pending).toBe('slow');
  });

  it('zegt "unavailable" bij een fout en "latest" bij niets nieuws', async () => {
    reg(async () => { throw new Error('netwerk'); });
    expect(await checkForUpdate()).toBe('unavailable');
    reg(async () => {});
    expect(await checkForUpdate()).toBe('latest');
  });
});
