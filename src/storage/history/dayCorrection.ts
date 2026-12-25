// Stores and takes back "Dag wijzigen". Reading, checking the old day and writing happen in one transaction, all or
// nothing. A complaint that this training made stands on the day of the training, so it moves along, but never past the
// day it was over.

import type { SessionLog } from '../../models/training';
import { correctDay } from '../../engine/history/dayCorrection';
import { todayISO } from '../../utils/dates';
import { getDB } from '../core/database';
import { inTurn } from '../core/turn';

/**
 * Only when the log still stands on `from`. The day the log was made with takes the correction away. Returns whether
 * anything was written.
 */
export function changeLogDayStored(logId: string, from: string, to: string, now: Date = new Date()): Promise<boolean> {
  return inTurn(async () => {
    const db = await getDB();
    const tx = db.transaction(['sessionLogs', 'injuryNotes'], 'readwrite');
    const done = tx.done;
    done.catch(() => undefined);
    try {
      const logs = tx.objectStore('sessionLogs');
      const log: SessionLog | undefined = await logs.get(logId);
      const next = log && log.completedDate === from ? correctDay(log, to, now.toISOString(), todayISO()) : undefined;
      if (next) {
        await logs.put(next);
        const notes = tx.objectStore('injuryNotes');
        for (const note of await notes.getAll()) if (note.fromLogId === logId && note.date === from && !(note.resolvedDate && to > note.resolvedDate)) await notes.put({ ...note, date: to });
      }
      await done;
      return !!next;
    } catch (err) {
      try {
        tx.abort();
      } catch {
        // Already aborted or done.
      }
      throw err;
    }
  });
}
