// Runs at every start (storage/core/bootMigrations.ts). A `lastExportedAt` in the future would silence the automatic
// backup and the reminder until that date, so it becomes now, with its list. The rule is read again inside the
// transaction that writes, so that a backup made just before stays. Never throws: storage that does not answer does not
// hold up the start.

import { MetaRepo } from '../core/databaseRepos';
import { straightBackupPair, type BackupPair } from '../../engine/integrations/backupSince';

export type BackupTimeOutcome = 'ok' | 'straightened' | 'failed';

export async function straightenBackupTime(nowMs: number = Date.now()): Promise<BackupTimeOutcome> {
  try {
    const stored = await MetaRepo.get<BackupPair>('settings');
    if (!stored || straightBackupPair(stored, nowMs) === stored) return 'ok';
    let changed = false;
    await MetaRepo.update<BackupPair>('settings', (now) => {
      const base = now ?? {};
      const next = straightBackupPair(base, nowMs);
      changed = next !== base;
      return next;
    });
    return changed ? 'straightened' : 'ok';
  } catch {
    return 'failed';
  }
}
