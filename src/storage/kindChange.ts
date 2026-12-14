// ASCEND: Andere soort wegschrijven (engine/kindChoice.ts). Eén rij in één transactie. Eerst wordt gekeken of de rij
// nog is wat de keuze verwachtte (dezelfde soort, dezelfde dag, niet gelogd, niet overgeslagen); zo niet, dan schrijft
// hij niets. Plan, geen historie: een log wordt nooit gelezen om te veranderen, alleen om te weten of er een is.

import type { PlanLock, PlannedSession } from '../models/training';
import { backToPlanRow, kindRow } from '../engine/kindChoice';
import { getDB } from './database';

export const KIND_STALE = 'Deze training is intussen veranderd. Kijk in je week wat er nu staat.';
export const KIND_UNDO_STALE = 'De training is daarna nog veranderd. Ongedaan maken kan niet meer. Zet hem zelf terug als je wilt.';

const sameAsWritten = (row: PlannedSession | undefined, written: PlannedSession) => !!row
  && row.templateId === written.templateId && row.scheduledDate === written.scheduledDate && row.status === written.status
  && row.lock?.at === written.lock?.at && row.lock?.by === written.lock?.by && row.kindFrom?.templateId === written.kindFrom?.templateId;

// `to`: een sjabloon (Andere soort) of 'plan' (Terug naar het plan).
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

// Ongedaan maken: alleen als de rij nog precies is wat de keuze schreef en niet gelogd. Anders verandert er niets.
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
