// The setting and the line in the log of changes go in one transaction, so that the restore is always in that log and
// Ongedaan maken points at a line that exists.

import { reentryUndoneRecord, reentryWeeksAround } from '../../engine/body/reentry';
import type { PlanChangeProposal } from '../../models/planChange';
import { getDB } from '../core/databaseSchema';
import { DEFAULT_SETTINGS, type AppSettings } from '../settings/databaseSettings';
import { addDays, localDateOf } from '../../utils/dates';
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
  // A return after a long pause is several weeks: this one goes with the ones after it. The days that are over stay, or
  // their trainings would get another length afterwards.
  const today = localDateOf(now);
  const weeks = reentryWeeksAround(before, from).filter((w) => w.from >= from && w.until >= today);
  const last = weeks.at(-1);
  const gone = new Set(weeks.map((w) => w.from));
  const settings: AppSettings = { ...stored, reentryWeeks: (before ?? []).flatMap((w) => (!gone.has(w.from) ? [w] : w.from < today ? [{ ...w, until: addDays(today, -1) }] : [])) };
  await meta.put(settings, 'settings');
  // No reentry with that day (already gone): nothing in the log.
  const record = last ? reentryUndoneRecord(makeId('reentry-undo'), { from: from > today ? from : today, until: last.until }, now) : undefined;
  if (record) await tx.objectStore('planChangeProposals').put(record);
  await tx.done;
  return { settings, before, ...(record ? { record } : {}) };
}
