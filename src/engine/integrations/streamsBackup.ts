// Which series go along in a backup. They are the bulk of the file; the summary per run (runDetail and bestEffort)
// always goes along, because it is part of the log.

import type { AppSettings } from '../../storage/core/database';
import type { SessionLog } from '../../models/training';
import { monthsBefore } from '../planning/proposalTidy';

export type StreamsBackup = 'twoYears' | 'all' | 'none';
const STREAMS_BACKUP_OPTIONS: readonly StreamsBackup[] = ['twoYears', 'all', 'none'];
export const DEFAULT_STREAMS_BACKUP: StreamsBackup = 'twoYears';
const STREAMS_BACKUP_MONTHS = 24;
// What a stored byte of a series takes in the file: deflated (made-up runs give 0.35, a real watch is noisier) and in
// the older form.
const DEFLATED_SHARE = 0.4;
const OLDER_FORM_SHARE = 1.34;
// What a slow phone deflates before the export stops doing so (storage/integrations/backupExport.ts).
const DEFLATED_ON_SLOW_PHONE = 25_000_000;

/** The most the series add to a backup, for Instellingen. A faster phone makes a large file smaller than this. */
export function streamsInBackupBytes(stored: number): number {
  const deflated = Math.min(stored, DEFLATED_ON_SLOW_PHONE);
  return deflated * DEFLATED_SHARE + (stored - deflated) * OLDER_FORM_SHARE;
}

export const isStreamsBackup = (v: unknown): v is StreamsBackup => (STREAMS_BACKUP_OPTIONS as readonly unknown[]).includes(v);

/** Whoever switched off the older setting `streamsInBackup` keeps no series; else the advice holds. */
export function resolveStreamsBackup(s: Pick<AppSettings, 'streamsBackup' | 'streamsInBackup'> | undefined): StreamsBackup {
  if (isStreamsBackup(s?.streamsBackup)) return s.streamsBackup;
  return s?.streamsInBackup === false ? 'none' : DEFAULT_STREAMS_BACKUP;
}

/** For the last two years the day of the training counts. */
export function logIdsForBackup(logs: readonly Pick<SessionLog, 'id' | 'completedDate'>[], choice: StreamsBackup, today: string): Set<string> {
  if (choice === 'none') return new Set();
  if (choice === 'all') return new Set(logs.map((l) => l.id));
  const from = monthsBefore(today, STREAMS_BACKUP_MONTHS);
  return new Set(logs.filter((l) => typeof l.completedDate === 'string' && l.completedDate.slice(0, 10) >= from).map((l) => l.id));
}
