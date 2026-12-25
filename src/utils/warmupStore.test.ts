import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onWarmupChange, readWarmupDay, writeWarmupDay } from './warmupStore';

// A fake localStorage.
function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    map,
  };
}

let store: ReturnType<typeof fakeStorage>;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-29T10:00:00'));
  store = fakeStorage();
  vi.stubGlobal('localStorage', store);
  vi.stubGlobal('window', new EventTarget());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('warmupStore', () => {
  it('keeps per training and day', () => {
    writeWarmupDay('tpl_upper_a', '2026-11-29', { done: ['schouderblad'], today: { schouderrotatie: 'rotatie-band' } });
    expect(readWarmupDay('tpl_upper_a', '2026-11-29')).toEqual({ done: ['schouderblad'], today: { schouderrotatie: 'rotatie-band' } });
    expect(readWarmupDay('tpl_upper_a', '2026-11-30').done).toEqual([]);
    expect(readWarmupDay('tpl_lower_a', '2026-11-29').done).toEqual([]);
  });

  it('days from before today go away', () => {
    store.setItem('ascend.opwarmen', JSON.stringify({ 'tpl_upper_a|2026-11-28': { done: ['heup'], today: {} }, 'tpl_upper_a|2026-11-29': { done: ['enkel'], today: {} } }));
    writeWarmupDay('tpl_lower_a', '2026-11-29', { done: ['heup'], today: {} });
    expect(Object.keys(JSON.parse(store.getItem('ascend.opwarmen')!))).toEqual(['tpl_upper_a|2026-11-29', 'tpl_lower_a|2026-11-29']);
  });

  it('an empty day is removed', () => {
    writeWarmupDay('tpl_upper_a', '2026-11-29', { done: ['schouderblad'], today: {} });
    writeWarmupDay('tpl_upper_a', '2026-11-29', { done: [], today: {} });
    expect(store.getItem('ascend.opwarmen')).toBeNull();
  });

  it('damaged falls back silently to empty', () => {
    store.setItem('ascend.opwarmen', '{kapot');
    expect(readWarmupDay('tpl_upper_a', '2026-11-29')).toEqual({ done: [], today: {} });
    store.setItem('ascend.opwarmen', JSON.stringify({ 'tpl_upper_a|2026-11-29': { done: 'heup', today: [1] }, rommel: 1 }));
    expect(readWarmupDay('tpl_upper_a', '2026-11-29')).toEqual({ done: [], today: {} });
  });

  it('a write error does not throw', () => {
    store.setItem = () => {
      throw new Error('vol');
    };
    expect(() => writeWarmupDay('tpl_upper_a', '2026-11-29', { done: ['heup'], today: {} })).not.toThrow();
  });

  it('reports a change', () => {
    const cb = vi.fn();
    const off = onWarmupChange(cb);
    writeWarmupDay('tpl_upper_a', '2026-11-29', { done: ['heup'], today: {} });
    off();
    writeWarmupDay('tpl_upper_a', '2026-11-29', { done: [], today: {} });
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
