import { useEffect } from 'react';
import { holdAppBusy } from './appBusy';

/** A notice with Ongedaan maken holds this long, by the clock: timers stand still while the app is away. */
export const UNDO_HOLD_MS = 10 * 60_000;

/**
 * While `active` the app does not reload itself for a new version; with `forMs` at most that long, counted again when
 * `key` changes.
 */
export function useAppHold(active: boolean, forMs?: number, key?: string): void {
  useEffect(() => (active ? holdAppBusy(forMs === undefined ? undefined : Date.now() + forMs) : undefined), [active, forMs, key]);
}
