// Reads `strengthMilestones`, the milestones you cleared. No key means "not in this backup": the device keeps its own
// list, or finds the milestones in the logs at the first opening. A damaged row is dropped and counted, and so is a
// second one with the same id. A milestone, field or figure this version does not know stays: the list is
// append-only, so a row never goes because the app changed.

import type { StrengthMilestoneRow, StrengthMilestoneStore } from '../../models/strengthMilestone';
import { isRecord } from '../../utils/guards';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const optNum = (v: unknown, max: number): boolean => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max);

function readRow(raw: unknown): StrengthMilestoneRow | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, milestoneId, clearedDate, sourceSessionLogId, weightKg, reps, bodyKg, figure, exerciseKey, exerciseName, startKg } = raw;
  if (!isText(id) || !isText(milestoneId) || !isText(sourceSessionLogId)) return undefined;
  if (typeof clearedDate !== 'string' || !ISO_DATE.test(clearedDate)) return undefined;
  if (!optNum(weightKg, 1000) || !optNum(reps, 1000) || !optNum(bodyKg, 500) || !optNum(startKg, 1000)) return undefined;
  if (figure !== undefined && !isText(figure, 40)) return undefined;
  if ((exerciseKey !== undefined && !isText(exerciseKey)) || (exerciseName !== undefined && !isText(exerciseName))) return undefined;
  // The whole row stays, with fields this version does not know and with a figure that is neither man nor woman,
  // which then counts nowhere. That way an older version that writes back throws away nothing of a newer one.
  return { ...raw, id, milestoneId, clearedDate, sourceSessionLogId } as StrengthMilestoneRow;
}

export interface StrengthMilestonesRead {
  // Undefined when there was nothing: the device keeps its own.
  store: StrengthMilestoneStore | undefined;
  skipped: number;
}

export function migrateStrengthMilestones(raw: unknown): StrengthMilestonesRead {
  if (raw === undefined || raw === null) return { store: undefined, skipped: 0 };
  if (!isRecord(raw) || !Array.isArray(raw.rows)) return { store: undefined, skipped: 1 };
  let skipped = 0;
  const rows: StrengthMilestoneRow[] = [];
  const seen = new Set<string>();
  for (const r of raw.rows) {
    const read = readRow(r);
    if (!read || seen.has(read.id)) {
      skipped++;
      continue;
    }
    rows.push(read);
    seen.add(read.id);
  }
  return { store: { rows }, skipped };
}

// For the device itself: always a store, also when nothing or something damaged is stored.
export function readStrengthMilestoneStore(raw: unknown): StrengthMilestoneStore {
  return migrateStrengthMilestones(raw).store ?? { rows: [] };
}

// The rows of the device stay as they are, and a row of the backup with a new id comes after them. Never replaced,
// also not when the import replaces: what was cleared stays cleared.
export function mergeStrengthMilestoneStores(device: StrengthMilestoneStore, incoming: StrengthMilestoneStore): StrengthMilestoneStore {
  const ids = new Set(device.rows.map((r) => r.id));
  const rows = [...device.rows];
  for (const r of incoming.rows) {
    if (ids.has(r.id)) continue;
    rows.push(r);
    ids.add(r.id);
  }
  return { rows };
}
