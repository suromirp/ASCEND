// Where the app opens after a real start: not a reload, not a step back and not an address with a search part. It
// returns to the page you were on within the time of the setting "Na een herstart". Vandaag lies below that page, so
// back leads there.

import type { TabBackMode } from '../engine/settings/navigationSettings';

export interface LastRoute {
  path: string;
  at: number;
}

export interface LaunchInput {
  pathname: string;
  search: string;
  historyIdx: number;
  /** 'navigate', 'reload', 'back_forward' or 'prerender'. */
  navigationType: string;
  now: number;
  last: LastRoute | null;
  resumeMinutes: number;
  mode: TabBackMode;
  tabs: readonly string[];
  home: string;
}

/** The page to put on top of Vandaag; null leaves everything as it is. */
export function planLaunch(input: LaunchInput): string | null {
  const { pathname, search, historyIdx, navigationType, now, last, resumeMinutes, mode, tabs, home } = input;
  if (navigationType === 'reload' || navigationType === 'back_forward') return null;
  if (historyIdx !== 0 || search) return null;
  if (pathname === home) {
    if (resumeMinutes <= 0 || !last) return null;
    const age = now - last.at;
    if (!(age >= 0 && age <= resumeMinutes * 60_000)) return null;
    if (last.path === home) return null;
    return last.path;
  }
  // An address of a tab: Vandaag goes below it when the setting asks for that.
  if (mode === 'today' && tabs.includes(pathname)) return pathname;
  return null;
}

const STORAGE_KEY = 'ascend.lastRoute';

export function parseLastRoute(raw: string | null): LastRoute | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { path, at } = value as Record<string, unknown>;
    if (typeof path !== 'string' || !path.startsWith('/') || typeof at !== 'number' || !Number.isFinite(at)) return null;
    return { path, at };
  } catch {
    return null;
  }
}

/** localStorage can be absent or refuse: then the app does not remember. */
export function readLastRoute(storage: Pick<Storage, 'getItem'> | null): LastRoute | null {
  try {
    return parseLastRoute(storage?.getItem(STORAGE_KEY) ?? null);
  } catch {
    return null;
  }
}

export function writeLastRoute(storage: Pick<Storage, 'setItem'> | null, path: string, now: number): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ path, at: now }));
  } catch {
    // Storage refused: the app will not resume.
  }
}

export function localStorageOrNull(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
