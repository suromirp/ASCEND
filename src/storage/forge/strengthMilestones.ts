// The strength milestones you reached, under one key in the meta store. A write reads, adds and writes in one
// transaction, so an import that writes at the same time loses no rows.
// Append-only: a row is added, never rewritten or removed. Nothing here touches the planning, a log or your level.

import { MetaRepo } from '../core/database';
import { readStrengthMilestoneStore } from '../core/migrationsStrengthMilestones';
import { reachedMilestones, type MilestoneInput } from '../../engine/forge/program/strengthMilestones';
import type { StrengthMilestoneRow, StrengthMilestoneStore } from '../../models/strengthMilestone';

export const STRENGTH_MILESTONES_KEY = 'strengthMilestones';

/** What this needs from the storage; the tests pass their own to replay an error halfway. */
export interface StrengthMilestonesMeta {
  get: (key: string) => Promise<unknown>;
  /** Reads and writes in one transaction, so `change` has to be synchronous. */
  update: (key: string, change: (stored: unknown) => unknown) => Promise<unknown>;
}

const metaRepo: StrengthMilestonesMeta = { get: (key) => MetaRepo.get<unknown>(key), update: (key, change) => MetaRepo.update<unknown>(key, change) };

// Every write waits for the previous one, also when that one failed.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

export async function loadStrengthMilestones(meta: StrengthMilestonesMeta = metaRepo): Promise<StrengthMilestoneStore> {
  return readStrengthMilestoneStore(await meta.get(STRENGTH_MILESTONES_KEY));
}

export interface RecordedMilestones {
  store: StrengthMilestoneStore;
  /** The rows that are new now. A message is only for those of the training just finished (milestonesOfLog). */
  added: StrengthMilestoneRow[];
}

/**
 * Adds what the logs reach now and the list does not have yet. The rows are calculated outside the transaction, which
 * is safe because the same input gives the same ids; inside it only the ids already stored are filtered out.
 * `recordedAt` is the moment a row entered the list, which orders it against a choice on the same day.
 */
export async function recordStrengthMilestones(input: MilestoneInput, meta: StrengthMilestonesMeta = metaRepo, now: () => string = () => new Date().toISOString()): Promise<RecordedMilestones> {
  const reached = reachedMilestones(input);
  return serial(async () => {
    // Without a new milestone a finished training writes nothing.
    const before = await loadStrengthMilestones(meta);
    if (notIn(before.rows, reached).length === 0) return { store: before, added: [] };
    let result: RecordedMilestones = { store: before, added: [] };
    await meta.update(STRENGTH_MILESTONES_KEY, (stored) => {
      // An import may have added rows since the first read.
      const store = readStrengthMilestoneStore(stored);
      const at = now();
      const added = notIn(store.rows, reached).map((r) => ({ ...r, recordedAt: at }));
      result = { store: { rows: [...store.rows, ...added] }, added };
      return added.length > 0 ? result.store : stored;
    });
    return result;
  });
}

function notIn(stored: readonly StrengthMilestoneRow[], reached: readonly StrengthMilestoneRow[]): StrengthMilestoneRow[] {
  const have = new Set(stored.map((r) => r.id));
  return reached.filter((r) => !have.has(r.id));
}
