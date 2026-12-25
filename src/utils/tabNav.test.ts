import { describe, expect, it } from 'vitest';
import { planTabNavigation, type TabNavInput } from './tabNav';

const TABS = ['/', '/week', '/stand', '/ascend', '/history'];
const base: TabNavInput = { mode: 'today', currentPath: '/', currentState: null, target: '/week', historyIdx: 0, tabs: TABS, home: '/' };
const plan = (over: Partial<TabNavInput>) => planTabNavigation({ ...base, ...over });

describe('planTabNavigation, back to Vandaag', () => {
  it('tapping the same tab again scrolls to the top', () => {
    expect(plan({ currentPath: '/week', target: '/week' })).toEqual({ kind: 'top' });
    expect(plan({ mode: 'previous', currentPath: '/', target: '/' })).toEqual({ kind: 'top' });
  });

  it('from Vandaag the tab comes on top, with the note that Vandaag lies under it', () => {
    expect(plan({})).toEqual({ kind: 'push', state: { fromToday: true } });
  });

  it('from tab to tab replaces the step and keeps the note', () => {
    expect(plan({ currentPath: '/week', currentState: { fromToday: true }, historyIdx: 1, target: '/stand' })).toEqual({ kind: 'replace', state: { fromToday: true } });
  });

  it('from tab to tab without Vandaag under it simply replaces', () => {
    expect(plan({ currentPath: '/week', currentState: null, historyIdx: 0, target: '/stand' })).toEqual({ kind: 'replace' });
  });

  it('to Vandaag from a tab with Vandaag under it is one step back', () => {
    expect(plan({ currentPath: '/stand', currentState: { fromToday: true }, historyIdx: 1, target: '/' })).toEqual({ kind: 'back' });
  });

  it('to Vandaag without Vandaag under it makes this step Vandaag', () => {
    expect(plan({ currentPath: '/stand', currentState: null, historyIdx: 0, target: '/' })).toEqual({ kind: 'replace' });
    // The mark no longer holds when nothing lies below.
    expect(plan({ currentPath: '/stand', currentState: { fromToday: true }, historyIdx: 0, target: '/' })).toEqual({ kind: 'replace' });
  });

  it('from a page that is no tab the tab comes on top, so back ends up there', () => {
    expect(plan({ currentPath: '/more', target: '/week', historyIdx: 2 })).toEqual({ kind: 'push' });
    expect(plan({ currentPath: '/more', target: '/', historyIdx: 2 })).toEqual({ kind: 'push' });
  });
});

describe('planTabNavigation, to the previous tab', () => {
  it('every tap is a new step', () => {
    expect(plan({ mode: 'previous' })).toEqual({ kind: 'push' });
    expect(plan({ mode: 'previous', currentPath: '/week', currentState: { fromToday: true }, historyIdx: 1, target: '/' })).toEqual({ kind: 'push' });
  });
});
