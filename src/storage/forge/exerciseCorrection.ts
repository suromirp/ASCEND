// Stores and takes back "Dit was eigenlijk". Reading, checking the old value and writing happen in one transaction
// over the logs, so no other tab or MacroFactor import can replace `strengthData` in between. Only the field
// `exerciseCorrections` is written, so taking it back leaves the log exactly as it was.

import { correctExercise, undoExerciseCorrection } from '../../engine/forge/exercises/exerciseCorrection';
import { getDB } from '../core/database';

/**
 * Corrects the exercise at `entryIndex` only when `wasExerciseId` still stands there; an earlier correction of that
 * place goes in the same write. Returns the moment of the new correction, or undefined when nothing was written.
 */
export async function correctExerciseNow(logId: string, entryIndex: number, wasExerciseId: string, nowExerciseId: string, at: string): Promise<string | undefined> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  try {
    const log = await tx.store.get(logId);
    if (!log || log.strengthData?.[entryIndex]?.exerciseId !== wasExerciseId) {
      await done;
      return undefined;
    }
    const next = correctExercise(log, entryIndex, nowExerciseId, at);
    if (next) await tx.store.put(next);
    await done;
    return next ? at : undefined;
  } catch (err) {
    abortQuietly(tx);
    throw err;
  }
}

/** Removes only the correction of this place and this moment. Returns true when something was removed. */
export async function undoExerciseCorrectionNow(logId: string, entryIndex: number, at: string): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  try {
    const log = await tx.store.get(logId);
    const next = log ? undoExerciseCorrection(log, entryIndex, at) : undefined;
    if (next) await tx.store.put(next);
    await done;
    return !!next;
  } catch (err) {
    abortQuietly(tx);
    throw err;
  }
}

function abortQuietly(tx: { abort: () => void }): void {
  try {
    tx.abort();
  } catch {
    // Already aborted or done.
  }
}
