// Which loop is being run with cues. The host in App.tsx shows its map over everything. A running line is kept on the
// phone, so that the map comes back when Android closed the screen; it goes at the end of the run.

import { useSyncExternalStore } from 'react';
import type { RoutePoint } from '../models/route';
import type { TurnLine } from '../models/turnCue';

const KEY = 'ascend.guidedRun';

export interface GuidedLoop {
  loop: readonly RoutePoint[];
  /** The line with its turns, when the run was already going. */
  line?: TurnLine;
}

let open: GuidedLoop | undefined;
const listeners = new Set<() => void>();

function set(next: GuidedLoop | undefined): void {
  open = next;
  listeners.forEach((listener) => listener());
}

export const openGuidedRun = (loop: readonly RoutePoint[]): void => set({ loop });
export const reopenGuidedRun = (line: TurnLine): void => set({ loop: line.points, line });
export const closeGuidedRun = (): void => set(undefined);

export function useGuidedLoop(): GuidedLoop | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
}

export function keepRunningLine(line: TurnLine): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(line));
  } catch {
    // Without it the cues go on; only the map does not come back by itself.
  }
}

export function forgetRunningLine(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept either.
  }
}

export function runningLine(): TurnLine | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as TurnLine | null;
    return raw && Array.isArray(raw.points) && raw.points.length >= 2 && Array.isArray(raw.hints) ? raw : undefined;
  } catch {
    return undefined;
  }
}
