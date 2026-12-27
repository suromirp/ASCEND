// The heart rate of your chest strap, live, for every screen that shows it. The strap is read as long as at least one
// screen follows it, and let go after the last one.

import { useSyncExternalStore } from 'react';
import { heartStrap, type StrapState } from '../integrations/heartStrap';

const NONE: StrapState = { phase: 'none' };

let now = NONE;
let release: (() => void) | undefined;
const listeners = new Set<() => void>();

function set(next: StrapState): void {
  now = next;
  listeners.forEach((listener) => listener());
}

function follow(listener: () => void): () => void {
  listeners.add(listener);
  try {
    release ??= heartStrap()?.follow(set);
  } catch {
    // Then there is no heart rate; the screen that asked for it, such as that of a run, goes on.
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    release?.();
    release = undefined;
    now = NONE;
  };
}

const idle = () => () => undefined;

/** `on` false reads nothing. Always "none" where the app cannot read a strap. */
export function useHeartStrap(on = true): StrapState {
  return useSyncExternalStore(on ? follow : idle, () => (on ? now : NONE));
}
