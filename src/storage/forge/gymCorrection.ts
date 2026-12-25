// Stores and takes back "Sportschool wijzigen". Reading, checking the old value and writing happen in one transaction
// over the logs, all or nothing. Only the field `gymCorrection` is written, so taking it back leaves the log exactly
// as it was.

import { correctGym, undoGymCorrection } from '../../engine/forge/exercises/gymCorrection';
import { getDB } from '../core/database';

/**
 * Changes the gym only when the log still says `wasGymProfileId`; undefined is a value too. Returns the moment of the
 * correction, or undefined when nothing was written.
 */
export async function correctGymNow(logId: string, wasGymProfileId: string | undefined, nowGymProfileId: string, at: string): Promise<string | undefined> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  try {
    const log = await tx.store.get(logId);
    if (!log || log.gymProfileId !== wasGymProfileId) {
      await done;
      return undefined;
    }
    const next = correctGym(log, nowGymProfileId, at);
    if (next) await tx.store.put(next);
    await done;
    return next ? at : undefined;
  } catch (err) {
    abortQuietly(tx);
    throw err;
  }
}

/** Removes only the correction of this moment. Returns true when something was removed. */
export async function undoGymCorrectionNow(logId: string, at: string): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  try {
    const log = await tx.store.get(logId);
    const next = log ? undoGymCorrection(log, at) : undefined;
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
