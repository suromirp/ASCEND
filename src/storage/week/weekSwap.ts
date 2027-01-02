// Writes a swap of two trainings, both rows in one transaction, so when something goes wrong halfway both stay as they
// were. It first checks that both still are what the swap expected (the same day, not logged), and otherwise writes
// nothing.

import type { PlanLock, PlannedSession } from '../../models/training';
import { swapRows } from '../../engine/week/weekSwap';
import { getDB } from '../core/database';

export const SWAP_STALE = 'Een van de twee trainingen is intussen veranderd. Kijk in je week wat er nu staat.';
export const SWAP_UNDO_STALE = 'Een van de twee trainingen is na de ruil nog veranderd. Ongedaan maken kan niet meer. Zet ze zelf terug als je wilt.';

// What a swap changes on a row: the day, the status, where it came from and the lock.
const sameAsWritten = (row: PlannedSession | undefined, written: PlannedSession) => !!row
  && row.scheduledDate === written.scheduledDate && row.status === written.status
  && row.movedFromDate === written.movedFromDate && row.lock?.at === written.lock?.at && row.lock?.by === written.lock?.by;

export async function writeSwap(change: { aId: string; aFrom: string; bId: string; bFrom: string }, lock: PlanLock, heavy?: (templateId: string) => boolean): Promise<{ before: [PlannedSession, PlannedSession]; after: [PlannedSession, PlannedSession] }> {
  const db = await getDB();
  const tx = db.transaction(['plannedSessions', 'sessionLogs'], 'readwrite');
  const sessions = tx.objectStore('plannedSessions');
  const [a, b, logs] = await Promise.all([sessions.get(change.aId), sessions.get(change.bId), tx.objectStore('sessionLogs').getAll()]);
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  if (!a || !b || a.scheduledDate !== change.aFrom || b.scheduledDate !== change.bFrom || a.status === 'skipped' || b.status === 'skipped' || logged.has(a.id) || logged.has(b.id)) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error(SWAP_STALE);
  }
  const after = swapRows(a, b, lock, heavy);
  await Promise.all([sessions.put(after[0]), sessions.put(after[1]), tx.done]);
  return { before: [a, b], after };
}

/**
 * Undo of a swap: only when both rows still are exactly what the swap wrote and neither was logged. Then both go
 * back in one transaction, and otherwise nothing changes.
 */
export async function undoSwap(before: PlannedSession[], after: PlannedSession[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['plannedSessions', 'sessionLogs'], 'readwrite');
  const sessions = tx.objectStore('plannedSessions');
  const [rows, logs] = await Promise.all([Promise.all(after.map((a) => sessions.get(a.id))), tx.objectStore('sessionLogs').getAll()]);
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  if (after.length !== 2 || before.length !== 2 || after.some((a, i) => !sameAsWritten(rows[i], a) || logged.has(a.id))) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error(SWAP_UNDO_STALE);
  }
  await Promise.all([...before.map((b) => sessions.put(b)), tx.done]);
}
