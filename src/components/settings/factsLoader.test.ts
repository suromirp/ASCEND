import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFactsLoader, startFactsLoading, type LoaderState } from './factsLoader';
import type { Part } from '../../utils/loadParts';
import type { SettingsSource } from '../../engine/settings/settingsPending';

interface T { snapshots: number; macro: string | null }
const ALL: readonly SettingsSource[] = ['snapshots', 'storage'];
const never = () => new Promise<never>(() => undefined);
const INITIAL: T = { snapshots: 0, macro: null };

afterEach(() => vi.useRealTimers());

function recorder() {
  const states: LoaderState<T>[] = [];
  return { states, onState: (s: LoaderState<T>) => states.push(s), last: () => states[states.length - 1] };
}

describe('loading state of the settings', () => {
  it('after a timeout pending is empty and the source unknown, without a made-up value', async () => {
    vi.useFakeTimers();
    const r = recorder();
    const parts = (): Part<SettingsSource, T>[] => [
      { key: 'snapshots', ms: 4000, load: never },
      { key: 'storage', ms: 3000, load: async () => ({ macro: 'gelezen' }) },
    ];
    const loader = createFactsLoader(parts, INITIAL, ALL, r.onState);
    const done = loader.load();
    await vi.advanceTimersByTimeAsync(10);
    expect(r.last().pending).toEqual(['snapshots']);
    await vi.advanceTimersByTimeAsync(4000);
    await done;
    expect(r.last().pending).toEqual([]);
    expect(r.last().unknown).toEqual(['snapshots']);
    expect(r.last().loaded).toEqual({ snapshots: 0, macro: 'gelezen' });
  });

  it('a source that is too slow first says Onbekend and the late answer is still taken over', async () => {
    vi.useFakeTimers();
    const r = recorder();
    const loader = createFactsLoader(() => [{ key: 'snapshots', ms: 1000, load: () => new Promise<Partial<T>>((resolve) => setTimeout(() => resolve({ snapshots: 4 }), 5000)) }], INITIAL, ['snapshots'], r.onState);
    const done = loader.load();
    await vi.advanceTimersByTimeAsync(1000);
    await done;
    expect(r.last().unknown).toEqual(['snapshots']);
    await vi.advanceTimersByTimeAsync(4000);
    expect(r.last().unknown).toEqual([]);
    expect(r.last().loaded.snapshots).toBe(4);
  });

  it('a late answer of an older round does not count if there is a newer one already', async () => {
    vi.useFakeTimers();
    let n = 0;
    const r = recorder();
    const loader = createFactsLoader(
      () => {
        const mine = ++n;
        return [{ key: 'snapshots' as const, ms: 1000, load: () => new Promise<Partial<T>>((resolve) => setTimeout(() => resolve({ snapshots: mine }), mine === 1 ? 5000 : 10)) }];
      },
      INITIAL,
      ['snapshots'],
      r.onState,
    );
    const first = loader.load();
    await vi.advanceTimersByTimeAsync(1000);
    await first;
    const second = loader.load();
    await vi.advanceTimersByTimeAsync(10);
    await second;
    expect(r.last().loaded.snapshots).toBe(2);
    await vi.advanceTimersByTimeAsync(5000);
    expect(r.last().loaded.snapshots).toBe(2);
  });

  it('an error gives Onbekend; a later round that succeeds removes it', async () => {
    let fail = true;
    const r = recorder();
    const loader = createFactsLoader(() => [{ key: 'snapshots', ms: 1000, load: async () => { if (fail) throw new Error('stuk'); return { snapshots: 2 }; } }], INITIAL, ['snapshots'], r.onState);
    await loader.load();
    expect(r.last().unknown).toEqual(['snapshots']);
    fail = false;
    await loader.load();
    expect(r.last().unknown).toEqual([]);
    expect(r.last().loaded.snapshots).toBe(2);
  });

  it('a source with a known value keeps it on a failed round', async () => {
    let fail = false;
    const r = recorder();
    const loader = createFactsLoader(() => [{ key: 'snapshots', ms: 1000, load: async () => { if (fail) throw new Error('stuk'); return { snapshots: 3 }; } }], INITIAL, ['snapshots'], r.onState);
    await loader.load();
    fail = true;
    await loader.load();
    expect(r.last().unknown).toEqual([]);
    expect(r.last().loaded.snapshots).toBe(3);
  });

  it('an old result that arrives after a new one is ignored', async () => {
    const waiting: ((n: number) => void)[] = [];
    const r = recorder();
    const loader = createFactsLoader(
      () => [{ key: 'snapshots', ms: 60_000, load: () => new Promise<Partial<T>>((resolve) => waiting.push((n) => resolve({ snapshots: n }))) }],
      INITIAL,
      ['snapshots'],
      r.onState,
    );
    const first = loader.load();
    const second = loader.load();
    await vi.waitFor(() => expect(waiting).toHaveLength(2));
    waiting[1](5);
    await second;
    waiting[0](1);
    await first;
    expect(r.last().loaded.snapshots).toBe(5);
    expect(r.states).toHaveLength(1);
  });

  it('after dispose (away from the screen during loading) no update comes anymore', async () => {
    let finish: () => void = () => undefined;
    const r = recorder();
    const loader = createFactsLoader(() => [{ key: 'snapshots', ms: 60_000, load: () => new Promise<Partial<T>>((resolve) => (finish = () => resolve({ snapshots: 9 }))) }], INITIAL, ['snapshots'], r.onState);
    const done = loader.load();
    await Promise.resolve();
    await Promise.resolve();
    loader.dispose();
    finish();
    await done;
    expect(r.states).toHaveLength(0);
  });

  it('a change loads only the source that belongs to it, and stopping cleans up the subscriptions', async () => {
    const loads: string[] = [];
    let notify: () => void = () => undefined;
    let unsubscribed = false;
    const r = recorder();
    const run = startFactsLoading(
      () => [
        { key: 'snapshots', ms: 1000, load: async () => { loads.push('snapshots'); return { snapshots: 1 }; } },
        { key: 'storage', ms: 1000, load: async () => { loads.push('storage'); return { macro: 'x' }; } },
      ],
      INITIAL,
      ALL,
      [{ subscribe: (l) => { notify = l; return () => { unsubscribed = true; }; }, sources: ['storage'] }],
      r.onState,
    );
    await vi.waitFor(() => expect(loads).toHaveLength(2));
    notify();
    await vi.waitFor(() => expect(loads).toEqual(['snapshots', 'storage', 'storage']));
    run.stop();
    expect(unsubscribed).toBe(true);
  });
});
