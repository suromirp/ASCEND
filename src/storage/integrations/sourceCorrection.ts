// Corrections made at intervals.icu follow into the log. Every step reads the logs fresh inside the transaction that
// writes them, so that a feeling filled in during the fetch is not overwritten, and waits for the other steps that
// replace numbers of a log (storage/core/turn.ts). It works from the activities of the usual fetch, without an extra
// request.

import { getDB } from '../core/database';
import { inTurn } from '../core/turn';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import { planCorrections, restoreSourceUpdate, takeOverOffered } from '../../engine/integrations/sourceCorrection';

const listeners = new Set<() => void>();
/** The logs were rewritten: the screens read them again. */
export function onSourceCorrected(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function notify(): void {
  listeners.forEach((l) => l());
}

export interface CorrectionOutcome {
  updated: number;
  // Logs that got a first fingerprint or whose fingerprint moved.
  noted: number;
}

/**
 * `on` is the switch "Correcties uit intervals.icu overnemen". A second round with the same activities writes nothing.
 */
export function applySourceCorrections(activities: ExternalActivity[], on: boolean, now: Date = new Date()): Promise<CorrectionOutcome> {
  return inTurn(async () => {
    const db = await getDB();
    const tx = db.transaction('sessionLogs', 'readwrite');
    const logs = await tx.store.getAll();
    const plan = planCorrections(activities, logs, { on, now });
    for (const item of plan.items) await tx.store.put(item.next);
    await tx.done;
    if (plan.updated > 0 || plan.items.some((i) => i.kind === 'offer')) notify();
    return { updated: plan.updated, noted: plan.items.length - plan.updated };
  });
}

/** "Vorige getallen terugzetten". Needs no connection. Resolves to whether anything was put back. */
export function restoreSourceUpdateStored(logId: string): Promise<boolean> {
  return inTurn(async () => {
    const db = await getDB();
    const tx = db.transaction('sessionLogs', 'readwrite');
    const current = await tx.store.get(logId);
    const restored = current?.sourceSync?.updated ? restoreSourceUpdate(current) : undefined;
    const written = !!restored && restored !== current;
    if (restored && written) await tx.store.put(restored);
    await tx.done;
    return written;
  });
}

/**
 * "Cijfers overnemen" on a cut log. Needs no connection, because the offered numbers are on the log. Resolves to
 * whether anything was written.
 */
export function takeOverOfferedStored(logId: string, now: Date = new Date()): Promise<boolean> {
  return inTurn(async () => {
    const db = await getDB();
    const tx = db.transaction('sessionLogs', 'readwrite');
    const current = await tx.store.get(logId);
    const next = current ? takeOverOffered(current, now) : undefined;
    if (next) await tx.store.put(next);
    await tx.done;
    return !!next;
  });
}
