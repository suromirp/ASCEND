// Writes what you answered about a training that did not happen. Skipping sets only the status of the `PlannedSession`,
// so no log is added or removed. Linking sets only the reference on a log that belonged to nothing, after Akkoord, and
// undo removes exactly that. What the device remembers of your answers is in the meta store and not in your planning,
// and goes along in the backup.

import type { PlanLock, PlannedSession } from '../../models/training';
import { linkLog, resolveMissedMemory, unlinkLog, MISSED_MEMORY_KEY, type MissedMemory } from '../../engine/week/missedTraining';
import { MetaRepo, PlannedSessionsRepo, SessionLogsRepo, getDB } from '../core/database';

const MEMORY_KEY = MISSED_MEMORY_KEY;

async function readMissedMemory(): Promise<ReturnType<typeof resolveMissedMemory>> {
  return resolveMissedMemory(await MetaRepo.get<unknown>(MEMORY_KEY));
}

export async function updateMissedMemory(change: (m: ReturnType<typeof resolveMissedMemory>) => MissedMemory): Promise<ReturnType<typeof resolveMissedMemory>> {
  const next = resolveMissedMemory(change(await readMissedMemory()));
  await MetaRepo.set(MEMORY_KEY, next);
  return next;
}

/**
 * Skips these trainings, only when they still have no log and are not skipped yet. Returns the rows as they were,
 * for Ongedaan maken.
 */
export async function skipMissedNow(sessionIds: readonly string[], lock: PlanLock | undefined): Promise<PlannedSession[]> {
  const [stored, logs] = await Promise.all([PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll()]);
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const before: PlannedSession[] = [];
  for (const id of sessionIds) {
    const session = stored.find((s) => s.id === id);
    if (!session || session.status === 'skipped' || logged.has(session.id)) continue;
    before.push(session);
    await PlannedSessionsRepo.put({ ...session, status: 'skipped', ...(lock ? { lock } : {}) });
  }
  return before;
}

/**
 * Links a log to a planned training. Nothing happens when the log meanwhile belongs to something, when the training
 * has a log, is gone or is skipped, or when you filled in the log yourself. Reading and writing share one
 * transaction, so no double tap, import or other tab can come in between.
 */
export async function linkLogNow(logId: string, sessionId: string, at: string): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction(['sessionLogs', 'plannedSessions'], 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  try {
    const logs = tx.objectStore('sessionLogs');
    const [all, session] = await Promise.all([logs.getAll(), tx.objectStore('plannedSessions').get(sessionId)]);
    const log = all.find((l) => l.id === logId);
    if (!log || !session || session.status === 'skipped' || all.some((l) => l.plannedSessionId === sessionId)) {
      await done;
      return false;
    }
    const linked = linkLog(log, sessionId, at);
    if (linked) await logs.put(linked);
    await done;
    return !!linked;
  } catch (err) {
    abortQuietly(tx);
    throw err;
  }
}

/**
 * Undo: only logs that were linked later lose their reference. In one transaction, so when one fails nothing
 * changes and you can try again.
 */
export async function unlinkLogsNow(logIds: readonly string[]): Promise<number> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  try {
    let n = 0;
    for (const id of logIds) {
      const log = await tx.store.get(id);
      if (!log?.linkedLater) continue;
      await tx.store.put(unlinkLog(log));
      n++;
    }
    await done;
    return n;
  } catch (err) {
    abortQuietly(tx);
    throw err;
  }
}

function abortQuietly(tx: { abort: () => void }): void {
  try {
    tx.abort();
  } catch {
    // Already aborted or already done.
  }
}
