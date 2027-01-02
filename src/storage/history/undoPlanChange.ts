// Undoes the last change, apart from React so it can be tested. One transaction puts everything back, but only while
// every row is exactly as the change wrote it and none was logged since. Otherwise nothing changes and it throws. The
// undo itself is recorded in the append-only change log.

import type { RecentPlanChange } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import { DEFAULT_GOAL_ENGINE_CONFIG, type GoalEngineConfig } from '../../models/goalEngineConfig';
import type { StoredResponse } from '../../engine/planning/learning';
import { undoBlockReason } from '../../engine/history/undoGuard';
import { blocksGone, strengthModelUndone } from '../../engine/forge/program/strengthBlockUndo';
import { strengthBlockText } from '../../text/strengthBlock';
import { unlinkLog } from '../../engine/week/missedTraining';
import { getDB } from '../core/databaseSchema';
import { withDerivedWeek } from '../core/databaseRepos';
import { DEFAULT_SETTINGS, type AppSettings } from '../settings/databaseSettings';
import { makeId } from '../../utils/id';

export const PLAN_UNDO_STALE = 'Een van de trainingen is na deze wijziging nog veranderd of gelogd. Ongedaan maken kan niet meer. Kijk in je week wat er nu staat.';
// No log and nothing of yours: the planning moved on in the meantime.
export const PLAN_UNDO_PLANNED = 'De planning is intussen bijgewerkt. Ongedaan maken kan niet meer.';

export const BLOCK_UNDO_STALE = strengthBlockText.notice.stale;

export interface UndoOutcome {
  settings?: AppSettings;
  config?: GoalEngineConfig;
  responses?: Record<string, StoredResponse>;
}

// Read right after writing, these are the rows as the change wrote them. A missing id was removed by the change.
export async function snapshotWritten(before: readonly PlannedSession[], addedIds: readonly string[]): Promise<PlannedSession[]> {
  const ids = [...new Set([...before.map((s) => s.id), ...addedIds])];
  if (ids.length === 0) return [];
  const db = await getDB();
  const tx = db.transaction('plannedSessions', 'readonly');
  const rows = await Promise.all(ids.map((id) => tx.store.get(id)));
  await tx.done;
  return rows.filter((r): r is PlannedSession => !!r);
}

export async function undoPlanChangeNow(change: RecentPlanChange): Promise<UndoOutcome> {
  const db = await getDB();
  const tx = db.transaction(['plannedSessions', 'sessionLogs', 'meta', 'trainingGoals', 'programs', 'strengthProgramStrategies', 'planChangeProposals'], 'readwrite');
  const sessions = tx.objectStore('plannedSessions');
  const meta = tx.objectStore('meta');
  const ids = [...new Set([...change.before.map((s) => s.id), ...change.addedIds])];
  const [rows, logs] = await Promise.all([Promise.all(ids.map((id) => sessions.get(id))), tx.objectStore('sessionLogs').getAll()]);
  // A log this change linked itself is unlinked by the undo, so it does not count as logged.
  const linked = new Set(change.linkedLogIds ?? []);
  const loggedIds = new Set(logs.filter((l) => !linked.has(l.id)).map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  const current = new Map(rows.filter((r): r is PlannedSession => !!r).map((r) => [r.id, r]));
  const blocked = undoBlockReason({ before: change.before, addedIds: change.addedIds, written: change.written, current, loggedIds });
  // The program only goes back when it is exactly what the change wrote. Otherwise nothing changes at all.
  const programNow = change.programBefore && change.programAfter ? await tx.objectStore('programs').get(change.programAfter.id) : undefined;
  const programStale = !!change.programBefore && !!change.programAfter && JSON.stringify(programNow) !== JSON.stringify(change.programAfter);
  // The same for an accepted Krachtblok: a block changed or replaced since then stays.
  const block = change.blockUndo;
  const blocksNow = block ? await Promise.all(block.strategiesAfter.map((s) => tx.objectStore('strengthProgramStrategies').get(s.id))) : [];
  const blockStale = !!block && blocksNow.some((s, i) => JSON.stringify(s) !== JSON.stringify(block.strategiesAfter[i]));
  if (blocked || programStale || blockStale) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error(blockStale ? BLOCK_UNDO_STALE : blocked === 'plan' ? PLAN_UNDO_PLANNED : PLAN_UNDO_STALE);
  }
  const out: UndoOutcome = {};
  try {
    // The setting behind the change goes back exactly as it was, never reconstructed from dates.
    if (change.settingsBefore) {
      const stored = (await meta.get('settings')) as Partial<AppSettings> | undefined;
      out.settings = { ...DEFAULT_SETTINGS, ...stored, ...(change.settingsBefore as Partial<AppSettings>) };
      await meta.put(out.settings, 'settings');
      // The mark of the applied rest day goes with it, because undo puts that layout back.
      if ('restDay' in change.settingsBefore) await meta.put((change.settingsBefore as Partial<AppSettings>).restDay ?? 1, 'appliedRestDay');
    }
    if (change.configBefore) {
      const stored = (await meta.get('goalEngineConfig')) as Partial<GoalEngineConfig> | undefined;
      out.config = { ...DEFAULT_GOAL_ENGINE_CONFIG, ...stored, ...(change.configBefore as Partial<GoalEngineConfig>), updatedAt: new Date().toISOString() };
      await meta.put(out.config, 'goalEngineConfig');
    }
    // A goal changed together with its planning goes back as it was.
    for (const goal of change.goalsBefore ?? []) await tx.objectStore('trainingGoals').put(goal);
    for (const id of change.goalsAdded ?? []) await tx.objectStore('trainingGoals').delete(id);
    // A rest week, a repeated week or accepted waves: the program goes back as it was.
    if (change.programBefore) await tx.objectStore('programs').put(change.programBefore);
    for (const st of change.strategiesBefore ?? []) await tx.objectStore('strengthProgramStrategies').put(st);
    if (block) {
      const gone = blocksGone(block);
      for (const st of block.strategiesBefore) await tx.objectStore('strengthProgramStrategies').put(st);
      for (const id of gone) await tx.objectStore('strengthProgramStrategies').delete(id);
      const stored = (await meta.get('settings')) as Partial<AppSettings> | undefined;
      const { strengthModel, ...rest } = { ...DEFAULT_SETTINGS, ...stored };
      const model = strengthModelUndone(strengthModel, block, gone);
      out.settings = { ...rest, ...(model ? { strengthModel: model } : {}) };
      await meta.put(out.settings, 'settings');
    }
    if (change.adviceId) {
      const responses = { ...(((await meta.get('adviceResponses')) as Record<string, StoredResponse> | undefined) ?? {}) };
      for (const id of [change.adviceId, ...(change.alsoAnswered ?? [])]) delete responses[id];
      await meta.put(responses, 'adviceResponses');
      out.responses = responses;
    }
    // What the week check did and you take back stays as it was, or the next opening does it again.
    const kept = (s: PlannedSession): PlannedSession => (change.trigger === 'plan_check' ? { ...s, lock: { ...(s.lock ?? { by: 'proposal' as const, at: new Date().toISOString() }), undone: true } } : s);
    for (const session of change.before) await sessions.put(withDerivedWeek(kept(session)));
    for (const id of change.addedIds) await sessions.delete(id);
    // A log this change linked to its planned training loses only that link, in the same transaction.
    for (const id of change.linkedLogIds ?? []) {
      const log = logs.find((l) => l.id === id);
      if (log?.linkedLater) await tx.objectStore('sessionLogs').put(unlinkLog(log));
    }
    const now = new Date().toISOString();
    // Append-only: a new record reverts the change, and one more for each record of the week check that joined its
    // notice. The records themselves stay as they are, and each revert says only what that round did. An older notice
    // without those lines keeps all.
    const reverts = [
      { id: change.id, trigger: change.trigger, title: change.title, lines: change.lines },
      ...(block?.joined ? [block.joined] : []),
      ...(block?.placedNow ? [{ id: block.placedNow.id, trigger: change.trigger, title: change.title, lines: block.placedNow.lines }] : []),
      ...(change.alsoReverts ?? []).map((id) => ({ id, trigger: 'plan_check' as const, title: 'Planning bijgewerkt', lines: change.alsoRevertLines?.[id] ?? change.lines })),
    ];
    for (const { id: revertsProposalId, trigger, title, lines } of reverts) {
      await tx.objectStore('planChangeProposals').put({
        id: makeId('planchange'),
        trigger,
        issue: `Ongedaan gemaakt: ${title}`,
        changes: [],
        alternatives: [],
        consequences: lines.join('; '),
        explanation: 'Door jou ongedaan gemaakt, direct na de wijziging.',
        revertsProposalId,
        createdAt: now,
        resolvedAt: now,
        resolution: 'rejected',
      });
    }
    await tx.done;
  } catch (err) {
    try { tx.abort(); } catch { /* Already aborted. */ }
    await tx.done.catch(() => undefined);
    throw err;
  }
  return out;
}
