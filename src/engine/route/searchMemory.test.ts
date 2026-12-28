import { describe, expect, it } from 'vitest';
import { KEPT_SEARCH_DAYS, REMEMBERED_MAX, freshSearches, readKeptSearches, recallSearch, rememberSearch, worthRemembering, type RememberedSearch } from './searchMemory';
import type { RoutePlans } from './planner/planInput';

const loop = { ok: true as const, proposal: { style: 'adventure' as const, source: 'brouter' as const, points: [], distanceM: 6000, ascentM: 0, repeatedShare: 0 } };
const plans: RoutePlans = { simple: loop, adventure: loop };
const entry = (lat: number, question = '6 km'): RememberedSearch => ({ question, at: { lat, lon: 5.9 }, plans });

describe('loops found earlier', () => {
  const list = rememberSearch([], entry(52.1));
  it('come back for the same question within a few metres of the same place', () => {
    expect(recallSearch(list, '6 km', { lat: 52.1002, lon: 5.9 })).toBe(plans);
    expect(recallSearch(list, '6 km', { lat: 52.101, lon: 5.9 })).toBeUndefined();
    expect(recallSearch(list, '8 km', { lat: 52.1, lon: 5.9 })).toBeUndefined();
  });
  it('keep the newest per place and drop the oldest', () => {
    let l = list;
    for (let i = 1; i <= REMEMBERED_MAX; i++) l = rememberSearch(l, entry(52.1 + i / 100));
    expect(l).toHaveLength(REMEMBERED_MAX);
    expect(recallSearch(l, '6 km', { lat: 52.1, lon: 5.9 })).toBeUndefined();
    expect(rememberSearch(l, entry(52.11))).toHaveLength(REMEMBERED_MAX);
  });
  it('are only whole answers', () => {
    expect(worthRemembering(plans)).toBe(true);
    expect(worthRemembering({ ...plans, more: true })).toBe(false);
    expect(worthRemembering({ ...plans, map: 'none' })).toBe(false);
    expect(worthRemembering({ ...plans, simple: { ok: false, reason: 'timeout' } })).toBe(false);
    expect(worthRemembering({ ...plans, simple: { ok: false, reason: 'nothing' } })).toBe(true);
  });
  it('end after a few days, and never count from a time that is still to come', () => {
    const now = new Date('2026-11-11T08:00:00.000Z');
    const at = (days: number): RememberedSearch => ({ ...entry(52.1), keptAt: new Date(now.getTime() - days * 86_400_000).toISOString() });
    expect(freshSearches([at(0), at(KEPT_SEARCH_DAYS - 0.1), at(KEPT_SEARCH_DAYS + 0.1), at(-1), entry(52.1)], now)).toHaveLength(2);
  });
  it('are read back from storage only when they are whole', () => {
    const now = new Date('2026-11-11T08:00:00.000Z');
    const good = { ...entry(52.1), keptAt: now.toISOString(), stamp: 'v' };
    expect(readKeptSearches([good, { ...good, at: { lat: 'x', lon: 5 } }, { ...good, plans: undefined }, { ...good, question: 6 }, null, 'a', { ...good, stamp: 'w' }, { ...good, plans: {} }], now, 'v')).toEqual([good]);
    expect(readKeptSearches({ 0: good }, now, 'v')).toEqual([]);
    expect(readKeptSearches(undefined, now, 'v')).toEqual([]);
  });
});
