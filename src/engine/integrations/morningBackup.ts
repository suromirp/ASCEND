// The mornings of the watch go along in the backup: when their source falls away the device holds the only copy. Only
// the date and the numbers that ASCEND reads go along.

import type { AppSettings } from '../../storage/core/database';
import type { RecoveryMetric } from '../../models/metrics';
import { KEEP_DAYS } from './wellnessRange';
import { addDays } from '../../utils/dates';

export type BackupMorning = Pick<RecoveryMetric, 'id' | 'date' | 'source' | 'restingHeartRate' | 'hrv' | 'sleepMinutes' | 'sleepScore'>;

export const resolveMorningBackup = (s: Pick<AppSettings, 'morningInBackup'> | undefined): boolean => s?.morningInBackup !== false;

/** Only the fields that may go along, and only a morning that has one of them. */
export function morningsForBackup(metrics: readonly RecoveryMetric[]): BackupMorning[] {
  const out: BackupMorning[] = [];
  for (const r of metrics) {
    const row: BackupMorning = { id: r.id, date: r.date, source: r.source };
    if (r.restingHeartRate !== undefined) row.restingHeartRate = r.restingHeartRate;
    if (r.hrv !== undefined) row.hrv = r.hrv;
    if (r.sleepMinutes !== undefined) row.sleepMinutes = r.sleepMinutes;
    if (r.sleepScore !== undefined) row.sleepScore = r.sleepScore;
    if (Object.keys(row).length > 3) out.push(row);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

// The fields of a morning in the backup. A morning with nothing else is tidied already.
const BACKUP_KEYS: ReadonlySet<string> = new Set(['id', 'date', 'source', 'restingHeartRate', 'hrv', 'sleepMinutes', 'sleepScore']);

export function isBackupOnly(r: RecoveryMetric): boolean {
  return Object.entries(r).every(([key, value]) => value === undefined || BACKUP_KEYS.has(key));
}

export interface RetirePlan {
  remove: string[];
  put: BackupMorning[];
}

/**
 * For a fetched morning that leaves the cache (unlinking, or older than the keep limit). With "Ochtendgetallen in
 * back-up" on, only the backup fields stay. A morning that has only those is skipped, so that nothing is tidied twice.
 */
export function planRetire(records: readonly RecoveryMetric[], keepMornings: boolean): RetirePlan {
  if (!keepMornings) return { remove: records.map((r) => r.id), put: [] };
  const remove: string[] = [];
  const put: BackupMorning[] = [];
  for (const r of records) {
    if (isBackupOnly(r)) continue;
    const [kept] = morningsForBackup([r]);
    if (kept) put.push(kept);
    else remove.push(r.id);
  }
  return { remove, put };
}

/**
 * What disappears from the phone when "Ochtendgetallen in back-up" goes off. Without a link fetched mornings were kept
 * only for the backup, so all go. With a link, also with an expired key, the recent part stays because the source gives
 * it again; the next fetch removes what is older than KEEP_DAYS (storage/integrations/wellness.ts#syncWellness). What
 * you typed in, and a morning without a source from an old file (`import:<date>`), is never tidied, because it was not
 * fetched.
 */
export function archiveToClear(
  records: readonly RecoveryMetric[],
  { connected, fetchedPrefix, today }: { connected: boolean; fetchedPrefix: string; today: string },
): RecoveryMetric[] {
  const fetched = records.filter((r) => r.id.startsWith(fetchedPrefix));
  if (!connected) return fetched;
  const cutoff = addDays(today, -KEEP_DAYS);
  return fetched.filter((r) => r.date < cutoff);
}

/** For "Ongedaan maken": puts back only what is not there now, never over a newer morning. */
export function morningsToPutBack(removed: readonly RecoveryMetric[], current: readonly RecoveryMetric[]): RecoveryMetric[] {
  const have = new Set(current.map((r) => r.id));
  return removed.filter((r) => !have.has(r.id));
}
