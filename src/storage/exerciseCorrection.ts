// ASCEND: "Dit was eigenlijk" wegschrijven en terugzetten (engine/exerciseCorrection.ts, I-235,
// docs/beslissingen/2026-12-01-dit-was-eigenlijk.md).
//
// Lezen, de vingerafdruk toetsen en schrijven gaan in één readwrite-transactie over de logs, naar het voorbeeld
// van storage/missedTraining.ts#linkLogNow: alles of niets, en geen ander tabblad of een MacroFactor-overname
// die ertussen `strengthData` vervangt. Er wordt nooit iets anders geschreven dan het veld `exerciseCorrections`,
// en niets buiten het log (geen gehaalde stap, geen toestelstand): terugzetten laat het log dus precies achter
// zoals het was.

import { correctExercise, undoExerciseCorrection } from '../engine/exerciseCorrection';
import { getDB } from './database';

// Zet een correctie op plek `entryIndex` van log `logId`, alleen als daar nog `wasExerciseId` staat. Een eerdere
// correctie op die plek gaat in dezelfde schrijfactie weg. Geeft het moment van de nieuwe correctie, of undefined
// als er niets geschreven is (log weg, plek veranderd, onbekende oefening).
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

// Terugzetten: haalt alleen de correctie met deze plek en dit moment weg. Geeft true als er iets weg is.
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
    // Al afgebroken of al klaar.
  }
}
