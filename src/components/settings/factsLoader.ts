// Loads the facts of the settings, without React so it can be tested. Each source has a counter, so an answer to an
// older question is ignored, however late it comes. A source that is too slow or fails the first time is in `unknown`;
// when it already had a value, that value stays and is never overwritten.

import { loadParts, type Part } from '../../utils/loadParts';
import type { SettingsSource } from '../../engine/settings/settingsPending';

export interface LoaderState<T> {
  loaded: T;
  // Not in yet, for the first time.
  pending: readonly SettingsSource[];
  // Failed or too slow the first time: no value is known.
  unknown: readonly SettingsSource[];
}

export interface FactsLoader {
  load(only?: readonly SettingsSource[]): Promise<void>;
  dispose(): void;
}

export function createFactsLoader<T>(
  makeParts: () => Part<SettingsSource, T>[],
  initial: T,
  all: readonly SettingsSource[],
  onState: (state: LoaderState<T>) => void,
): FactsLoader {
  let alive = true;
  let state: LoaderState<T> = { loaded: initial, pending: all, unknown: [] };
  const known = new Set<SettingsSource>();
  const generation: Partial<Record<SettingsSource, number>> = {};
  const emit = (next: LoaderState<T>) => {
    state = next;
    onState(next);
  };
  return {
    load(only) {
      const parts = makeParts().filter((p) => !only || only.includes(p.key));
      const mine: Partial<Record<SettingsSource, number>> = {};
      for (const p of parts) mine[p.key] = generation[p.key] = (generation[p.key] ?? 0) + 1;
      return loadParts(parts, (key, patch, ok) => {
        if (!alive || generation[key] !== mine[key]) return;
        const pending = state.pending.filter((k) => k !== key);
        if (ok) {
          known.add(key);
          emit({ loaded: { ...state.loaded, ...patch }, pending, unknown: state.unknown.filter((k) => k !== key) });
        } else {
          emit({ ...state, pending, unknown: known.has(key) || state.unknown.includes(key) ? state.unknown : [...state.unknown, key] });
        }
      });
    },
    dispose() {
      alive = false;
    },
  };
}

// A change in storage only asks the sources that belong to it.
export interface SourceLink {
  subscribe: (listener: () => void) => () => void;
  sources: readonly SettingsSource[];
}

export function startFactsLoading<T>(
  makeParts: () => Part<SettingsSource, T>[],
  initial: T,
  all: readonly SettingsSource[],
  links: readonly SourceLink[],
  onState: (state: LoaderState<T>) => void,
): { reload: () => void; stop: () => void } {
  const loader = createFactsLoader(makeParts, initial, all, onState);
  void loader.load();
  const offs = links.map((l) => l.subscribe(() => void loader.load(l.sources)));
  return {
    reload: () => void loader.load(),
    stop: () => {
      loader.dispose();
      offs.forEach((off) => off());
    },
  };
}
