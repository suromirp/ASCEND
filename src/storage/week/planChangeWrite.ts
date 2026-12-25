// What Akkoord on a proposal writes: the rows, the change log, the setting that goes with it and the answer to the
// advice, in one transaction. A write that fails leaves everything as it was.

import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import type { StoredResponse } from '../../engine/planning/learning';
import { applyPlanChangeItems, staleItems } from '../../engine/planning/proposalEngine';
import { getDB } from '../core/databaseSchema';
import { withDerivedWeek } from '../core/databaseRepos';
import { DEFAULT_SETTINGS, type AppSettings } from '../settings/databaseSettings';

// The plan changed since the proposal was worked out, so it no longer fits and nothing was written.
export const PLAN_CHANGED_MEANWHILE = 'plan changed meanwhile';

// Settings that only hold together with the layout: a holiday, an illness or the rest day.
type PlanSettings = Pick<Partial<AppSettings>, 'leavePeriods' | 'illnessEpisodes' | 'restDay'>;

export interface PlanChangeExtra {
  settings?: PlanSettings;
  // The answer to the advice this proposal came from.
  answer?: { adviceId: string; response: StoredResponse };
}

export interface PlanChangeWritten {
  // The whole plan as it stood.
  planned: PlannedSession[];
  before: PlannedSession[];
  addedIds: string[];
  // The rows as they are stored now, for undo.
  written: PlannedSession[];
  settings?: AppSettings;
  responses?: Record<string, StoredResponse>;
}

// Another day, length or exercises, or gone: not for a training that is done.
const changesTraining = (c: PlanChangeItem): boolean =>
  c.action === 'move' || c.action === 'swap' || c.action === 'remove' || (c.action === 'keep' && (!!c.forgeAdd || !!c.mergedInto || c.plannedMinutes !== undefined));

interface MetaStore { get: (key: string) => Promise<unknown>; put: (value: unknown, key: string) => Promise<unknown> }

async function putSettings(meta: MetaStore, patch: PlanSettings): Promise<AppSettings> {
  const stored = (await meta.get('settings')) as Partial<AppSettings> | undefined;
  const next: AppSettings = { ...DEFAULT_SETTINGS, ...stored, ...patch };
  await meta.put(next, 'settings');
  // The mark that this layout already follows the rest day, so the sync does not lay the week out again.
  if (patch.restDay !== undefined) await meta.put(patch.restDay, 'appliedRestDay');
  return next;
}

async function undo(tx: { abort: () => void; done: Promise<void> }, err: unknown): Promise<never> {
  try { tx.abort(); } catch { /* Already aborted. */ }
  await tx.done.catch(() => undefined);
  throw err;
}

/** Writes the proposal, or gives 'stale' and writes nothing when an item no longer fits the stored plan. */
export async function writePlanChange(proposal: PlanChangeProposal, extra: PlanChangeExtra = {}): Promise<PlanChangeWritten | 'stale'> {
  const db = await getDB();
  const tx = db.transaction(['plannedSessions', 'sessionLogs', 'planChangeProposals', 'meta'], 'readwrite');
  const sessions = tx.objectStore('plannedSessions');
  const meta = tx.objectStore('meta');
  try {
    const planned = await sessions.getAll();
    const at = new Date().toISOString();
    // A training that moved, went or was done since the proposal was worked out would make the rest half a proposal.
    const logged = new Set((await tx.objectStore('sessionLogs').getAll()).map((l) => l.plannedSessionId));
    const stale = [
      ...staleItems(proposal.changes, planned),
      ...proposal.changes.filter((c) => changesTraining(c) && !!c.plannedSessionId && logged.has(c.plannedSessionId)),
    ];
    if (stale.length > 0) {
      console.error('writePlanChange: the proposal no longer fits the stored plan', stale);
      await tx.done;
      return 'stale';
    }
    // What you agreed to stays as you saw it: moved, added and shown sessions are locked against the automatic
    // planning.
    const { sessions: updated } = applyPlanChangeItems(proposal.changes, planned, undefined, { by: 'proposal', proposalId: proposal.id, at });
    const originalIds = new Set(planned.map((s) => s.id));
    const touchedIds = new Set(proposal.changes.map((c) => c.plannedSessionId).filter((id): id is string => Boolean(id)));
    const before = planned.filter((s) => touchedIds.has(s.id));
    const addedIds: string[] = [];
    for (const session of updated) {
      if (!originalIds.has(session.id)) addedIds.push(session.id);
      if (touchedIds.has(session.id) || !originalIds.has(session.id)) await sessions.put(withDerivedWeek(session));
    }
    // A trek day that goes with its trek leaves the plan (item.discard); undo puts it back from `before`.
    const remaining = new Set(updated.map((s) => s.id));
    for (const s of before) if (!remaining.has(s.id)) await sessions.delete(s.id);
    await tx.objectStore('planChangeProposals').put({ ...proposal, resolvedAt: at, resolution: 'accepted' });

    const out: PlanChangeWritten = { planned, before, addedIds, written: [] };
    if (extra.settings) {
      out.settings = await putSettings(meta, extra.settings);
    }
    if (extra.answer) {
      const stored = (await meta.get('adviceResponses')) as Record<string, StoredResponse> | undefined;
      out.responses = { ...stored, [extra.answer.adviceId]: extra.answer.response };
      await meta.put(out.responses, 'adviceResponses');
    }
    const rows = await Promise.all([...before.map((s) => s.id), ...addedIds].map((id) => sessions.get(id)));
    out.written = rows.filter((r): r is PlannedSession => !!r);
    await tx.done;
    return out;
  } catch (err) {
    // A put that throws at once does not end the transaction by itself: the rows before it would still be written.
    return undo(tx, err);
  }
}

/** The same settings when no training has to move, also in one write. */
export async function writePlanSettings(patch: PlanSettings): Promise<AppSettings> {
  const db = await getDB();
  const tx = db.transaction('meta', 'readwrite');
  try {
    const next = await putSettings(tx.store, patch);
    await tx.done;
    return next;
  } catch (err) {
    return undo(tx, err);
  }
}
