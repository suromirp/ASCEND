// "Drempel gelijk houden": the threshold of ASCEND in the running settings of intervals.icu, and the way back. Runs inside
// the row of watchWorkouts.ts, which also takes care of the workouts that already carry percentages of it.

import type { IntervalsConnection } from '../../integrations/intervals/connection';
import type { FetchOptions } from '../../integrations/intervals/request';
import { fetchRunSetting, writeRunThreshold, type RunSetting } from '../../integrations/intervals/sportSettings';
import type { ThresholdKeeping } from '../../engine/integrations/watchHeartRate';
import { getWatchWorkoutState, putState, type WorkoutOptions } from './watchWorkoutState';

export async function putThreshold(patch: Partial<ThresholdKeeping>): Promise<void> {
  const state = await getWatchWorkoutState();
  await putState({ ...state, threshold: { keep: false, ...state.threshold, ...patch } });
}

// Makes the threshold in intervals.icu the one of ASCEND and gives back what stands there afterwards, or 'unsure' when a
// write may or may not have arrived. What stood there, and the value about to be written, are stored before the write:
// after a crash or a lost answer the old value is still known, and so is which value is ASCEND's own.
export async function keepThreshold(read: RunSetting | undefined, mine: number | undefined, connection: IntervalsConnection, options: FetchOptions): Promise<RunSetting | undefined | 'unsure'> {
  if (mine === undefined) return read;
  const known = (await getWatchWorkoutState()).threshold;
  if (!read || read.id === undefined || read.shared) {
    const problem = read?.shared ? 'shared' : 'missing';
    if (known?.problem !== problem) await putThreshold({ problem });
    return read;
  }
  if (read.lthr === mine) {
    if (known?.problem) await putThreshold({ problem: undefined });
    return read;
  }
  const ours = known?.before?.id === read.id && read.lthr !== undefined && known.ours?.includes(read.lthr) ? known.ours : undefined;
  const before = ours ? known?.before : { id: read.id, lthr: read.lthr ?? null, hrZones: read.hrZones };
  await putThreshold({ before, ours: [...new Set([...(ours ?? []), mine])] });
  try {
    const after = await writeRunThreshold(connection, read, mine, options);
    if (known?.problem) await putThreshold({ problem: undefined });
    return after;
  } catch {
    await putThreshold({ problem: 'failed' });
    try {
      return await fetchRunSetting(connection, options);
    } catch {
      return 'unsure';
    }
  }
}

// Puts back what stood in intervals.icu before ASCEND wrote there, and forgets it once that is done. The yes itself stays
// as it is. The workouts that are already there still carry percentages of the other threshold: the caller sends or
// removes them.
export async function restoreThreshold(connection: IntervalsConnection | null, options: WorkoutOptions): Promise<'none' | 'restored' | 'failed'> {
  const known = (await getWatchWorkoutState()).threshold;
  if (!known?.before) return 'none';
  if (!connection) return 'failed';
  let written = false;
  try {
    let now = await fetchRunSetting(connection, options);
    // An answer without running settings says nothing about what stands there.
    if (!now) return 'failed';
    const own = now.id === known.before.id && now.lthr !== undefined && !!known.ours?.includes(now.lthr);
    if (own) {
      if (now.shared) return 'failed';
      written = true;
      now = await writeRunThreshold(connection, now, known.before.lthr, options, known.before.hrZones);
    }
    const basis = { lthr: now.lthr, maxHr: now.maxHr, readAt: (options.now ?? new Date()).toISOString() };
    await putState({ ...(await getWatchWorkoutState()), threshold: { keep: known.keep }, hrBasis: basis });
    return own ? 'restored' : 'none';
  } catch {
    // The write may have arrived, so the threshold that was known no longer counts.
    if (written) await putState({ ...(await getWatchWorkoutState()), hrBasis: { failed: true } });
    return 'failed';
  }
}
