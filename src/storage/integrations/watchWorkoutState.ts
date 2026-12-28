// What this phone knows about the workouts in the intervals.icu agenda, in one record. Only watchWorkouts.ts and
// watchThreshold.ts write it, inside the row of watchWorkouts.ts.

import { MetaRepo } from '../core/database';
import type { TrackedWorkout } from '../../engine/integrations/watchWorkout';
import type { IntervalsHrBasis, ThresholdKeeping } from '../../engine/integrations/watchHeartRate';
import type { IntervalsConnection } from '../../integrations/intervals/connection';
import type { FetchOptions } from '../../integrations/intervals/request';

const STATE_KEY = 'watchWorkoutsSync';

export interface WatchWorkoutState {
  enabled: boolean;
  /** plannedSessionId to what ASCEND put in the agenda for it. */
  items: Record<string, TrackedWorkout>;
  /** The last successful run; the pause counts from here. */
  syncedAt?: string;
  /** What the last attempt said when it failed; the next success clears it. */
  lastError?: string;
  /** The threshold and maximum heart rate for running that intervals.icu holds, as last read. On this device only. */
  hrBasis?: IntervalsHrBasis;
  /** "Drempel gelijk houden". */
  threshold?: ThresholdKeeping;
}

function cleanBasis(raw: unknown): IntervalsHrBasis | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : undefined);
  return { lthr: num(r.lthr), maxHr: num(r.maxHr), readAt: typeof r.readAt === 'string' ? r.readAt : undefined, failed: r.failed === true ? true : undefined };
}

export async function getWatchWorkoutState(): Promise<WatchWorkoutState> {
  const stored = await MetaRepo.get<Partial<WatchWorkoutState>>(STATE_KEY);
  return {
    enabled: stored?.enabled === true,
    items: stored?.items && typeof stored.items === 'object' ? stored.items : {},
    syncedAt: stored?.syncedAt,
    lastError: stored?.lastError,
    hrBasis: cleanBasis(stored?.hrBasis),
    ...(stored?.threshold && typeof stored.threshold === 'object' ? { threshold: { ...stored.threshold, keep: stored.threshold.keep === true } } : {}),
  };
}

/**
 * Fired after every write, also from the background run at boot, so that a screen that shows the status reads it again.
 */
export const WATCH_STATE_EVENT = 'ascend-watch-workouts-changed';

export async function putState(state: WatchWorkoutState): Promise<void> {
  await MetaRepo.set(STATE_KEY, state);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') window.dispatchEvent(new Event(WATCH_STATE_EVENT));
}

export interface WorkoutOptions extends FetchOptions {
  connection?: IntervalsConnection;
  now?: Date;
  today?: string;
}
