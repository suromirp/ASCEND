// Writes another kind of training on one planned row, in one transaction. When the row is no longer what the choice
// expected (same kind and day, not logged, not skipped) nothing is written. This is plan, not history: logs are only
// read to know whether there is one.

import type { PlanLock, PlannedSession } from '../../models/training';
import { backToPlanRow, kindRow } from '../../engine/week/kindChoice';
import { getDB } from '../core/database';

export const KIND_STALE = 'Deze training is intussen veranderd. Kijk in je week wat er nu staat.';
export const KIND_UNDO_STALE = 'De training is daarna nog veranderd. Ongedaan maken kan niet meer. Zet hem zelf terug als je wilt.';

const sameAsWritten = (row: PlannedSession | undefined, written: PlannedSession) => !!row
  && row.templateId === written.templateId && row.scheduledDate === written.scheduledDate && row.status === written.status
  && row.lock?.at === written.lock?.at && row.lock?.by === written.lock?.by && row.kindFrom?.templateId === written.kindFrom?.templateId;

// `to` is a template, or 'plan' to go back to the plan.
export async function writeKindChange(change: { id: string; fromTemplateId: string; date: string; to: string | 'plan' }, lock: PlanLock): Promise<{ before: PlannedSession; after: PlannedSession }> {
  const db = await getDB();
  const tx = db.transaction(['plannedSessions', 'sessionLogs'], 'readwrite');
  const sessions = tx.objectStore('plannedSessions');
  const [row, logs] = await Promise.all([sessions.get(change.id), tx.objectStore('sessionLogs').getAll()]);
  if (!row || row.templateId !== change.fromTemplateId || row.scheduledDate !== change.date || row.status === 'skipped' || logs.some((l) => l.plannedSessionId === row.id) || (change.to === 'plan' && !row.kindFrom)) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error(KIND_STALE);
  }
  const after = change.to === 'plan' ? backToPlanRow(row) : kindRow(row, change.to, lock);
  await Promise.all([sessions.put(after), tx.done]);
  return { before: row, after };
}

// Only when the row is exactly what the choice wrote and is not logged. Otherwise nothing changes.
export async function undoKindChange(before: PlannedSession, after: PlannedSession): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['plannedSessions', 'sessionLogs'], 'readwrite');
  const sessions = tx.objectStore('plannedSessions');
  const [row, logs] = await Promise.all([sessions.get(after.id), tx.objectStore('sessionLogs').getAll()]);
  if (!sameAsWritten(row, after) || logs.some((l) => l.plannedSessionId === after.id)) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error(KIND_UNDO_STALE);
  }
  await Promise.all([sessions.put(before), tx.done]);
}
