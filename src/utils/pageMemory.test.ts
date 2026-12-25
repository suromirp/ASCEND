import { describe, expect, it } from 'vitest';
import { createPageMemory, pageStateKey, restoredPageValue, scrollKey, stepKey, validMonthAnchor, validWeekStart, type StorageLike } from './pageMemory';

function fakeStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

// Writes wait until the test runs them.
function setup(storage: StorageLike | null, max?: number) {
  const pending: (() => void)[] = [];
  const memory = createPageMemory(() => storage, { max, schedule: (fn) => void pending.push(fn) });
  return { memory, runScheduled: () => pending.splice(0).forEach((fn) => fn()) };
}

describe('createPageMemory', () => {
  it('returns at once what was set, also before writing it away', () => {
    const { memory } = setup(fakeStorage());
    memory.set('a', 120);
    expect(memory.get<number>('a')).toBe(120);
    expect(memory.get('onbekend')).toBeUndefined();
  });

  it('writes with a delay and once for many changes', () => {
    const storage = fakeStorage();
    const { memory, runScheduled } = setup(storage);
    for (let y = 0; y < 100; y++) memory.set('scroll', y);
    expect(storage.data.size).toBe(0);
    runScheduled();
    expect(storage.data.get('ascend.pm.scroll')).toBe('99');
  });

  it('a new session reads what the previous one kept (a reload)', () => {
    const storage = fakeStorage();
    const first = setup(storage);
    first.memory.set('state|k|/week|weekStart', '2026-10-19');
    first.memory.flush();
    const second = setup(storage);
    expect(second.memory.get<string>('state|k|/week|weekStart')).toBe('2026-10-19');
  });

  it('keeps a maximum and lets go of the oldest', () => {
    const storage = fakeStorage();
    const { memory } = setup(storage, 3);
    memory.set('a', 1);
    memory.set('b', 2);
    memory.set('c', 3);
    memory.get('a');
    // Now a is the newest again.
    memory.set('a', 10);
    // So b is the oldest.
    memory.set('d', 4);
    memory.flush();
    expect(memory.get('b')).toBeUndefined();
    expect(storage.data.has('ascend.pm.b')).toBe(false);
    expect(memory.get<number>('a')).toBe(10);
    expect(memory.get<number>('d')).toBe(4);
    expect(JSON.parse(storage.data.get('ascend.pm.index')!)).toEqual(['c', 'a', 'd']);
  });

  it('storage that is missing works as memory only', () => {
    const { memory, runScheduled } = setup(null);
    memory.set('a', 5);
    expect(() => runScheduled()).not.toThrow();
    expect(memory.get<number>('a')).toBe(5);
  });

  it('storage that refuses or is damaged gives no error', () => {
    const broken: StorageLike = {
      getItem: () => { throw new Error('geblokkeerd'); },
      setItem: () => { throw new Error('vol'); },
      removeItem: () => { throw new Error('geblokkeerd'); },
    };
    const { memory, runScheduled } = setup(broken);
    memory.set('a', 5);
    expect(() => runScheduled()).not.toThrow();
    expect(memory.get<number>('a')).toBe(5);
    expect(memory.get('b')).toBeUndefined();
    const garbage = fakeStorage();
    garbage.data.set('ascend.pm.x', '{kapot');
    expect(setup(garbage).memory.get('x')).toBeUndefined();
  });
});

describe('sleutels', () => {
  it('belong to the step and the path', () => {
    const loc = { key: 'abc', pathname: '/more' };
    expect(stepKey(loc)).toBe('abc|/more');
    expect(scrollKey(loc)).toBe('scroll|abc|/more');
    expect(pageStateKey(loc, 'query')).toBe('state|abc|/more|query');
    expect(pageStateKey({ key: 'abd', pathname: '/more' }, 'query')).not.toBe(pageStateKey(loc, 'query'));
  });
});

describe('a saved value that is not right is ignored', () => {
  const TODAY = '2026-10-22';

  it('nothing saved: the start value', () => {
    expect(restoredPageValue(undefined, 'a')).toBe('a');
  });

  it('another kind of value than the start value: the start value', () => {
    expect(restoredPageValue(42, false)).toBe(false);
    expect(restoredPageValue({ x: 1 }, '')).toBe('');
    expect(restoredPageValue(true, false)).toBe(true);
  });

  it('a check of the page\'s own decides', () => {
    expect(restoredPageValue('2019-01-07', '2026-10-19', (v) => validWeekStart(v, TODAY))).toBe('2026-10-19');
    expect(restoredPageValue('2026-11-02', '2026-10-19', (v) => validWeekStart(v, TODAY))).toBe('2026-11-02');
  });

  it('a week: a Monday, and no further than two years from today', () => {
    expect(validWeekStart('2026-10-19', TODAY)).toBe(true);
    expect(validWeekStart('2026-10-20', TODAY)).toBe(false);
    expect(validWeekStart('2030-01-07', TODAY)).toBe(false);
    expect(validWeekStart('2024-01-01', TODAY)).toBe(false);
    expect(validWeekStart('morgen', TODAY)).toBe(false);
    expect(validWeekStart(20261019, TODAY)).toBe(false);
  });

  it('a month in the log book: a date, not in the future, not older than ten years', () => {
    expect(validMonthAnchor('2026-09-01', TODAY)).toBe(true);
    expect(validMonthAnchor('2026-12-01', TODAY)).toBe(false);
    expect(validMonthAnchor('2010-01-01', TODAY)).toBe(false);
    expect(validMonthAnchor('2026-13-01', TODAY)).toBe(false);
  });
});
