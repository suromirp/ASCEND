// ASCEND: "Sportschool wijzigen" wegschrijven en terugzetten (engine/gymCorrection.ts, I-415,
// docs/beslissingen/2026-12-13-sportschool-van-een-log-corrigeren.md).
//
// Lezen, de vingerafdruk toetsen en schrijven gaan in één readwrite-transactie over de logs, naar het voorbeeld van
// storage/exerciseCorrection.ts: alles of niets. Er wordt nooit iets anders geschreven dan het veld `gymCorrection`,
// en niets buiten het log: terugzetten laat het log dus precies achter zoals het was.

import { correctGym, undoGymCorrection } from '../engine/gymCorrection';
import { getDB } from './database';

// Zet de sportschool van log `logId` op `nowGymProfileId`, alleen als het log nog `wasGymProfileId` zegt (afwezig is
// ook een waarde). Geeft het moment van de correctie, of undefined als er niets geschreven is (log weg, sportschool
// van het log veranderd, geen krachtlog, niets veranderd).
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

// Terugzetten: haalt alleen de correctie van dit moment weg. Geeft true als er iets weg is.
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
    // Al afgebroken of al klaar.
  }
}
