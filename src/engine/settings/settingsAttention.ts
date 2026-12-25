// What asks for attention in the settings: only the backup, when it is older than 7 days or was never made.

import { daysBetween, localDateOf } from '../../utils/dates';

const BACKUP_OLD_AFTER_DAYS = 7;

type BackupLevel = 'never' | 'old' | 'ok';

export interface BackupAge {
  // Whole days since the last backup, or null when there never was one.
  days: number | null;
  level: BackupLevel;
}

// `lastExportedAt` is the ISO time of the last backup, as in AppSettings.
export function backupAge(lastExportedAt: string | undefined, today: string): BackupAge {
  if (!lastExportedAt) return { days: null, level: 'never' };
  const days = Math.max(0, daysBetween(localDateOf(lastExportedAt), today));
  return { days, level: days > BACKUP_OLD_AFTER_DAYS ? 'old' : 'ok' };
}

export function backupAgoText(age: BackupAge): string {
  if (age.days === null) return 'Nog nooit';
  if (age.days === 0) return 'Vandaag';
  if (age.days === 1) return 'Gisteren';
  return `${age.days} dagen geleden`;
}

export const backupNeedsAttention = (age: BackupAge): boolean => age.level !== 'ok';
