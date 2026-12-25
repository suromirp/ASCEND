import { describe, expect, it } from 'vitest';
import { parseLastRoute, planLaunch, readLastRoute, writeLastRoute, type LaunchInput } from './launchRoute';

const TABS = ['/', '/week', '/stand', '/ascend', '/history'];
const NOW = 1_800_000_000_000;
const MIN = 60_000;
const base: LaunchInput = {
  pathname: '/',
  search: '',
  historyIdx: 0,
  navigationType: 'navigate',
  now: NOW,
  last: { path: '/week', at: NOW - 30 * MIN },
  resumeMinutes: 120,
  mode: 'today',
  tabs: TABS,
  home: '/',
};
const plan = (over: Partial<LaunchInput>) => planLaunch({ ...base, ...over });

describe('planLaunch, resuming', () => {
  it('within the time the app comes back on the last page', () => {
    expect(plan({})).toBe('/week');
    expect(plan({ last: { path: '/more', at: NOW - 119 * MIN } })).toBe('/more');
  });

  it('too long ago: just Vandaag', () => {
    expect(plan({ last: { path: '/week', at: NOW - 121 * MIN } })).toBeNull();
  });

  it('off is off, also without a clock or with one that runs behind', () => {
    expect(plan({ resumeMinutes: 0 })).toBeNull();
    expect(plan({ last: null })).toBeNull();
    expect(plan({ last: { path: '/week', at: NOW + 5 * MIN } })).toBeNull();
  });

  it('the last page was Vandaag: nothing to do', () => {
    expect(plan({ last: { path: '/', at: NOW - MIN } })).toBeNull();
  });

  it('a reload or back from history does not resume', () => {
    expect(plan({ navigationType: 'reload' })).toBeNull();
    expect(plan({ navigationType: 'back_forward' })).toBeNull();
  });

  it('an address or shortcut of your own stays as it is', () => {
    expect(plan({ search: '?log=1' })).toBeNull();
    expect(plan({ historyIdx: 3 })).toBeNull();
  });

  it('also works with "previous"', () => {
    expect(plan({ mode: 'previous' })).toBe('/week');
  });
});

describe('planLaunch, Vandaag under a tab', () => {
  it('a link to a tab gets Vandaag under it with "today"', () => {
    expect(plan({ pathname: '/stand' })).toBe('/stand');
  });

  it('with "previous" a link stays as it is', () => {
    expect(plan({ pathname: '/stand', mode: 'previous' })).toBeNull();
  });

  it('another page than a tab stays as it is', () => {
    expect(plan({ pathname: '/more' })).toBeNull();
    expect(plan({ pathname: '/stand', historyIdx: 1 })).toBeNull();
  });
});

describe('keeping the last page', () => {
  it('writes and reads back', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    writeLastRoute(storage, '/stand', NOW);
    expect(readLastRoute(storage)).toEqual({ path: '/stand', at: NOW });
  });

  it('storage that is missing or refuses gives no error', () => {
    expect(() => writeLastRoute(null, '/week', NOW)).not.toThrow();
    expect(readLastRoute(null)).toBeNull();
    const broken = {
      getItem: () => { throw new Error('geblokkeerd'); },
      setItem: () => { throw new Error('vol'); },
    };
    expect(() => writeLastRoute(broken, '/week', NOW)).not.toThrow();
    expect(readLastRoute(broken)).toBeNull();
  });

  it('junk is ignored', () => {
    expect(parseLastRoute('niet json')).toBeNull();
    expect(parseLastRoute('{"path":"week","at":1}')).toBeNull();
    expect(parseLastRoute('{"path":"/week","at":"nu"}')).toBeNull();
    expect(parseLastRoute(null)).toBeNull();
  });
});
