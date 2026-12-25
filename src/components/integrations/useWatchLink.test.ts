import { afterEach, describe, expect, it, vi } from 'vitest';
import { readStoredWatchLink, storeWatchLink } from './useWatchLink';

function fakeStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
}

afterEach(() => vi.unstubAllGlobals());

const link = {
  watchLink: { linked: true, autoTick: true, activities: true },
  watchSource: { today: '2026-11-10', linked: true, fetchedAt: new Date().toISOString(), activitiesOn: true, morningsOn: false, activityDays: ['2026-11-09'], morningDays: [], logs: [] },
};

describe('the saved connection', () => {
  it('saves the connection and the days, and reads them back with the logs and the day of now', () => {
    const s = fakeStorage();
    vi.stubGlobal('localStorage', s);
    storeWatchLink(link);
    expect([...s.m.values()][0]).not.toContain('"logs"');
    const back = readStoredWatchLink([]);
    expect(back?.watchLink).toEqual(link.watchLink);
    expect(back?.watchSource?.activityDays).toEqual(['2026-11-09']);
  });
  it('without saved state, with a broken value or without storage: nothing', () => {
    const s = fakeStorage();
    vi.stubGlobal('localStorage', s);
    expect(readStoredWatchLink([])).toBeUndefined();
    s.setItem('ascend.briefingWatchLink', '{kapot');
    expect(readStoredWatchLink([])).toBeUndefined();
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('geblokkeerd'); } });
    expect(readStoredWatchLink([])).toBeUndefined();
  });
  it('a failed read clears the saved state', () => {
    const s = fakeStorage();
    vi.stubGlobal('localStorage', s);
    storeWatchLink(link);
    storeWatchLink(undefined);
    expect(readStoredWatchLink([])).toBeUndefined();
  });
  it('with only Health Connect the round of Health Connect must be from today', () => {
    const s = fakeStorage();
    vi.stubGlobal('localStorage', s);
    const only = (fetchedAt: string) => ({ watchLink: { linked: false, autoTick: true, activities: true, health: { fetchedAt, runDays: ['2026-11-09'], hikeDays: [] } }, watchSource: { ...link.watchSource, linked: false, fetchedAt: undefined } });
    const today = only(new Date().toISOString());
    storeWatchLink(today);
    expect(readStoredWatchLink([])?.watchLink).toEqual(today.watchLink);
    storeWatchLink(only(new Date(Date.now() - 86_400_000).toISOString()));
    expect(readStoredWatchLink([])).toBeUndefined();
    s.setItem('ascend.briefingWatchLink', JSON.stringify({ link: { ...today.watchLink, health: { fetchedAt: new Date().toISOString() } }, source: today.watchSource }));
    expect(readStoredWatchLink([])).toBeUndefined();
  });
  it('an older round of Health Connect leaves the answer of intervals.icu', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    storeWatchLink({ ...link, watchLink: { ...link.watchLink, health: { fetchedAt: new Date(Date.now() - 86_400_000).toISOString(), runDays: ['2026-11-09'], hikeDays: [] } } });
    expect(readStoredWatchLink([])?.watchLink).toEqual(link.watchLink);
  });
  it('a state of another day does not count: then Gedaan', () => {
    const s = fakeStorage();
    vi.stubGlobal('localStorage', s);
    storeWatchLink({ ...link, watchSource: { ...link.watchSource, fetchedAt: new Date(Date.now() - 3 * 86_400_000).toISOString() } });
    expect(readStoredWatchLink([])).toBeUndefined();
  });
});
