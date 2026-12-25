// What a tap on the tab bar does to the history; the router carries out the plan. With 'today' (the advice) Vandaag
// stays at the bottom and one other tab lies on top, as in Android apps. With 'previous' every tap is a new step.

import type { TabBackMode } from '../engine/settings/navigationSettings';

/** Vandaag lies below this step. */
export interface TabState {
  fromToday?: boolean;
}

export type TabNavPlan =
  | { kind: 'top' }
  | { kind: 'back' }
  | { kind: 'push'; state?: TabState }
  | { kind: 'replace'; state?: TabState };

export interface TabNavInput {
  mode: TabBackMode;
  currentPath: string;
  currentState: TabState | null | undefined;
  target: string;
  /** `history.state.idx` of the router: 0 is the first step of this session. */
  historyIdx: number;
  tabs: readonly string[];
  home: string;
}

export function planTabNavigation(input: TabNavInput): TabNavPlan {
  const { mode, currentPath, currentState, target, historyIdx, tabs, home } = input;
  // The tab you are already on: go to the top.
  if (target === currentPath) return { kind: 'top' };
  if (mode === 'previous') return { kind: 'push' };
  // From a page that is no tab: the tab goes on top, so back returns to that page.
  if (!tabs.includes(currentPath)) return { kind: 'push' };
  if (currentPath === home) return { kind: 'push', state: { fromToday: true } };
  // One step back when Vandaag really lies below, else this step becomes Vandaag.
  if (target === home) {
    return currentState?.fromToday && historyIdx > 0 ? { kind: 'back' } : { kind: 'replace' };
  }
  return currentState?.fromToday ? { kind: 'replace', state: { fromToday: true } } : { kind: 'replace' };
}
