import type { Program } from '../../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../../models/training';
import type { RecoveryMetric } from '../../models/metrics';
import type { InjuryNote } from '../../models/injury';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress } from '../../models/goals';
import type { PlanChangeProposal } from '../../models/planChange';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../../models/strengthProgram';
import type { CapabilityEvidence } from '../../models/capability';
import type { ActivityStreams } from '../../models/activityStreams';
import { BOOT_MIGRATIONS_KEY } from '../../engine/core/bootWatch';
import type { AppSettings } from '../settings/databaseSettings';
import { getDB } from './databaseSchema';
import { withDerivedWeek } from './databaseRepos';

// One write per store. `clear` empties the store before `puts` are written; `puts` without `clear` merges by id. A
// store that is left out is not touched. Every decision must be made before this runs: IndexedDB closes a transaction
// as soon as something outside it is awaited, so here only store calls may happen before `tx.done`.
interface BackupStoreWrite<T> {
  clear: boolean;
  puts: T[];
  // Only rows whose key the store does not have yet, looked up inside this transaction. For history, which a backup
  // only adds to: what the device wrote since the preview (a trim, a link made later, a resolved proposal) is never
  // overwritten by the copy in the file.
  onlyNew?: boolean;
}

export interface BackupWriteSet {
  programs?: BackupStoreWrite<Program>;
  sessionTemplates?: BackupStoreWrite<SessionTemplate>;
  plannedSessions?: BackupStoreWrite<PlannedSession>;
  sessionLogs?: BackupStoreWrite<SessionLog>;
  trainingGoals?: BackupStoreWrite<TrainingGoal>;
  goalMilestones?: BackupStoreWrite<GoalMilestone>;
  goalMilestoneProgress?: BackupStoreWrite<GoalMilestoneProgress>;
  capabilityEvidence?: BackupStoreWrite<CapabilityEvidence>;
  injuryNotes?: BackupStoreWrite<InjuryNote>;
  planChangeProposals?: BackupStoreWrite<PlanChangeProposal>;
  strengthProgramStrategies?: BackupStoreWrite<StrengthProgramStrategy>;
  strengthProgramRecommendations?: BackupStoreWrite<StrengthProgramRecommendation>;
  // Only the series the device does not have yet.
  activityStreams?: BackupStoreWrite<ActivityStreams>;
  // Only the mornings the device does not have yet.
  recoveryMetrics?: BackupStoreWrite<RecoveryMetric>;
  // A value is written as it is. A function gets what is stored at the moment of writing, read in this transaction,
  // and returns what to write. An import passes a function for whatever it merges with the device, so that what was
  // saved between the preview and "Akkoord" stays.
  settings?: AppSettings | MetaChange<AppSettings>;
  // Other keys of `meta`, a value or a function as above.
  meta?: Record<string, unknown>;
}

type MetaChange<T> = (stored: unknown) => T;

export async function applyBackupWrites(writes: BackupWriteSet): Promise<void> {
  const db = await getDB();
  const storeNames = (Object.keys(writes) as (keyof BackupWriteSet)[])
    .filter((k) => writes[k] !== undefined)
    .map((k) => (k === 'settings' ? 'meta' : k))
    // `settings` lives in `meta`, so both can name the same store.
    .filter((v, i, arr) => arr.indexOf(v) === i);
  if (storeNames.length === 0) return;
  // Data that was put back has not been through the opening steps: forget that they ran, so that the next opening
  // runs them over it.
  if (!storeNames.includes('meta')) storeNames.push('meta');

  const tx = db.transaction(storeNames, 'readwrite');
  const ops: Promise<unknown>[] = [];
  // All or nothing: a put that throws must not let the writes queued before it commit on their own.
  const abort = () => {
    try {
      tx.abort();
    } catch {
      // Already broken off or already done.
    }
  };

  try {
    for (const key of ['programs', 'sessionTemplates', 'plannedSessions', 'sessionLogs', 'trainingGoals', 'goalMilestones', 'goalMilestoneProgress', 'capabilityEvidence', 'injuryNotes', 'planChangeProposals', 'strengthProgramStrategies', 'strengthProgramRecommendations', 'activityStreams', 'recoveryMetrics'] as const) {
      const write = writes[key];
      if (!write) continue;
      const store = tx.objectStore(key);
      if (write.clear) ops.push(store.clear());
      const keyPath = store.keyPath as string;
      // Two rows with one key in the same write: both would read "not there yet" and the last would win. History
      // keeps the first.
      const seenKeys = new Set<unknown>();
      for (const raw of write.puts) {
        if (!write.clear && write.onlyNew) {
          const k = (raw as unknown as Record<string, unknown>)[keyPath];
          if (k !== undefined && seenKeys.has(k)) continue;
          seenKeys.add(k);
        }
        const value = (key === 'plannedSessions' ? withDerivedWeek(raw as PlannedSession) : raw) as never;
        if (!write.clear && write.onlyNew && key === 'goalMilestoneProgress') {
          // One line per milestone, so also not next to a line with another id.
          const row = value as GoalMilestoneProgress;
          const progress = tx.objectStore('goalMilestoneProgress');
          ops.push(Promise.all([progress.getKey(row.id), progress.index('by-goal').getAll(row.goalId)])
            .then(([have, ofGoal]) => (have === undefined && !ofGoal.some((p) => p.milestoneId === row.milestoneId) ? progress.put(row) : undefined)));
        } else if (!write.clear && write.onlyNew) {
          const id = (value as Record<string, string>)[keyPath];
          ops.push(store.getKey(id).then((have) => (have === undefined ? store.put(value) : undefined)));
        } else {
          ops.push(store.put(value));
        }
      }
    }

    const metaStore = tx.objectStore('meta');
    // A function reads the stored value inside this transaction, so nothing written in between is lost.
    const writeMeta = <T,>(key: string, value: T | MetaChange<T>, also?: (written: T) => Promise<unknown> | undefined) => {
      if (typeof value !== 'function') {
        ops.push(metaStore.put(value, key));
        const extra = also?.(value);
        if (extra) ops.push(extra);
        return;
      }
      ops.push(metaStore.get(key).then((stored) => {
        const next = (value as MetaChange<T>)(stored);
        return Promise.all([metaStore.put(next, key), also?.(next)]);
      }));
    };
    if (writes.settings) {
      // The plan in the backup was laid out for its own rest day. Put back together, that rest day is already
      // applied, so the sync must not lay the week out again.
      writeMeta<AppSettings>('settings', writes.settings, (settings) => (writes.plannedSessions?.clear ? metaStore.put(settings.restDay ?? 1, 'appliedRestDay') : undefined));
    }
    for (const [key, value] of Object.entries(writes.meta ?? {})) writeMeta(key, value);
    ops.push(tx.objectStore('meta').delete(BOOT_MIGRATIONS_KEY));
  } catch (err) {
    abort();
    await Promise.allSettled([...ops, tx.done]);
    throw err;
  }

  try {
    await Promise.all([...ops, tx.done]);
  } catch (err) {
    abort();
    await tx.done.catch(() => undefined);
    throw err;
  }
}

// Whoever keeps something of the storage in memory hears when everything is wiped.
const wipeListeners = new Set<() => void>();
export function afterWipe(listener: () => void): () => void {
  wipeListeners.add(listener);
  return () => wipeListeners.delete(listener);
}

// Every store in one transaction: all of it goes, or on a failure halfway none of it. The list comes from the
// database itself, so a new store can never be forgotten. `meta` holds the flags for the next start and is written
// after the clear, in the same transaction.
export async function clearAllStores(meta: Record<string, unknown> = {}): Promise<void> {
  const db = await getDB();
  const names = [...db.objectStoreNames];
  const tx = db.transaction(names, 'readwrite');
  const ops: Promise<unknown>[] = [];
  try {
    for (const name of names) ops.push(tx.objectStore(name).clear());
    for (const [key, value] of Object.entries(meta)) ops.push(tx.objectStore('meta').put(value, key));
    await Promise.all([...ops, tx.done]);
    for (const l of wipeListeners) l();
  } catch (err) {
    // A put that cannot be stored must not let the clears commit on their own.
    try {
      tx.abort();
    } catch {
      // Already broken off or already done.
    }
    await Promise.allSettled([...ops, tx.done]);
    throw err;
  }
}

// Everything, the copies from before an import included. `resetToDemoData` does the same and then puts the start
// back.
export async function wipeAllData(): Promise<void> {
  await clearAllStores();
}
