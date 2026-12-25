// The setting and the line in the log of changes go in one transaction, so that the restore is always in that log and
// Ongedaan maken points at a line that exists.

import { reentryAdjustments, reentryUndoneRecord } from '../../engine/body/reentry';
import type { PlanChangeProposal } from '../../models/planChange';
import { getDB } from '../core/databaseSchema';
import { DEFAULT_SETTINGS, type AppSettings } from '../settings/databaseSettings';
import { makeId } from '../../utils/id';

export interface ReentryUndone {
  settings: AppSettings;
  before: AppSettings['reentryWeeks'];
  record?: PlanChangeProposal;
}

export async function undoReentryNow(from: string, now = new Date().toISOString()): Promise<ReentryUndone> {
  const db = await getDB();
  const tx = db.transaction(['meta', 'planChangeProposals'], 'readwrite');
  const meta = tx.objectStore('meta');
  const stored = { ...DEFAULT_SETTINGS, ...((await meta.get('settings')) as Partial<AppSettings> | undefined) };
  const before = stored.reentryWeeks;
  const week = reentryAdjustments(before).find((w) => w.from === from);
  const settings: AppSettings = { ...stored, reentryWeeks: (before ?? []).filter((w) => w.from !== from) };
  await meta.put(settings, 'settings');
  // No reentry with that day (already gone): nothing in the log.
  const record = week ? reentryUndoneRecord(makeId('reentry-undo'), week, now) : undefined;
  if (record) await tx.objectStore('planChangeProposals').put(record);
  await tx.done;
  return { settings, before, ...(record ? { record } : {}) };
}
