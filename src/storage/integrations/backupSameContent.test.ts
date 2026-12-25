import { describe, expect, it } from 'vitest';
import { resolveListCategory, sameContent } from './backupMerge';

// A back-up of a moment ago over the same data has no differences: reading a file changes the order of fields and
// sorts the events of a Forge training by time. What really differs has to be found.

const event = (id: string, at: number, to = '60') => ({ id, at, exerciseId: 'bench', exercise: 'Bench', rowId: 'r1', set: '1', kind: 'weight', to });
const log = { id: 'l1', completedDate: '2026-10-28', durationMinutes: 50, detail: { feel: 3, note: 'goed' }, sets: [{ w: 60, r: 8 }, { w: 60, r: 7 }], forgeLog: [event('b', 20), event('a', 10)] };
const readBack = { forgeLog: [event('a', 10), event('b', 20)], sets: log.sets, detail: { note: 'goed', feel: 3 }, durationMinutes: 50, completedDate: '2026-10-28', id: 'l1' };

describe('sameContent', () => {
  it('another order of fields, also inside an object, and of the events of a training is no difference', () => {
    expect(sameContent(log, readBack)).toBe(true);
    const r = resolveListCategory('merge', [readBack], [log], false);
    expect(r).toMatchObject({ toSkipDuplicate: 1, conflicts: [], writes: [] });
    expect(r.final[0]).toBe(log);
  });

  it('two events at the same time in another order are no difference either', () => {
    expect(sameContent({ ...log, forgeLog: [event('a', 10), event('b', 10)] }, { ...log, forgeLog: [event('b', 10), event('a', 10)] })).toBe(true);
  });

  it.each([
    ['a number', { ...readBack, durationMinutes: 51 }],
    ['a field that is missing', { ...readBack, detail: { note: 'goed' } }],
    ['an extra field', { ...readBack, note: 'x' }],
    ['the order of the sets', { ...readBack, sets: [...log.sets].reverse() }],
    ['the content of an event', { ...readBack, forgeLog: [event('a', 10), event('b', 20, '62,5')] }],
    ['the time of an event', { ...readBack, forgeLog: [event('a', 11), event('b', 20)] }],
    ['an event that is missing', { ...readBack, forgeLog: [event('a', 10)] }],
  ])('a real difference is still found: %s', (_what, other) => {
    expect(sameContent(log, other)).toBe(false);
    const r = resolveListCategory('merge', [other as typeof readBack], [log], false);
    expect(r.conflicts).toHaveLength(1);
    expect(r.final).toEqual([log]);
  });

  it('works on single values, as the settings give them', () => {
    expect(sameContent(undefined, undefined)).toBe(true);
    expect(sameContent(null, undefined)).toBe(false);
    expect(sameContent([1, 2], [2, 1])).toBe(false);
    expect(sameContent({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
  });
});
