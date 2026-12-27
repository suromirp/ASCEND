// Stores and takes back a correction of the duration and the rating. Reading, checking the old numbers and writing
// happen in one transaction, in the queue of all steps that replace numbers of a log. A milestone row that the first
// numbers cleared stays, because those rows are only added; one that the new numbers reach is read from the log
// itself, so undo takes it back.

import { correctValues, sameValues, undoValueCorrection, valuesOf, type LogValues } from '../../engine/history/valueCorrection';
import type { SessionLog } from '../../models/training';
import { getDB } from '../core/database';
import { inTurn } from '../core/turn';

/**
 * Only when the log still holds the numbers of `from`. `to` undefined puts the first numbers back. Returns whether
 * anything was written.
 */
export function changeLogValuesStored(logId: string, from: LogValues, to: LogValues | undefined, now: Date = new Date()): Promise<boolean> {
  return inTurn(async () => {
    const db = await getDB();
    const tx = db.transaction('sessionLogs', 'readwrite');
    const log: SessionLog | undefined = await tx.store.get(logId);
    const fresh = log && sameValues(valuesOf(log), from) ? log : undefined;
    const next = fresh && (to ? correctValues(fresh, to, now.toISOString()) : undoValueCorrection(fresh));
    if (next) await tx.store.put(next);
    await tx.done;
    return !!next;
  });
}
