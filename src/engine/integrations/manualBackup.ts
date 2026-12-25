import type { AutoBackupFailureReason, BackupWriteStep } from './autoBackup';
import { longDate } from '../settings/summary/summaryGroups';
import { localDateOf, localTimeOf } from '../../utils/dates';
import { phoneText } from '../../text/phone';

/** Always made visible. */
export type BackupOutcome =
  | { status: 'saved'; name: string; folder: string }
  | { status: 'downloaded'; inFiles?: true }
  // Handed to the share sheet of an iPhone.
  | { status: 'shared' }
  // The file is made and waits for one more tap: the phone did not open the share sheet by itself.
  | { status: 'ready' }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

const LIMIT_MS = 30_000;
const LIMIT_PER_RUN_MS = 100;
const LONGEST_LIMIT_MS = 90_000;

/** How long "Back-up maken" may take in all, from preparing the text to the file. */
export function manualBackupLimitMs(runsWithSeries: number): number {
  return Math.min(LIMIT_MS + runsWithSeries * LIMIT_PER_RUN_MS, LONGEST_LIMIT_MS);
}

export const BACKUP_BUSY_TEXT = 'Met veel reeksen kan dit een minuut duren. Laat ASCEND open.';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Local time in the name, and on purpose not the form of the automatic backup: ASCEND tidies those files, never these.
 * From 2 on `n` is a number for when the name is taken.
 */
export function manualBackupName(now: Date, n = 1): string {
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}u${pad(now.getMinutes())}`;
  return `ascend-${day}-${time}${n > 1 ? `-${n}` : ''}.ascend-backup.json`;
}

export function savedBackupText(folder: string, name: string): string {
  return `Back-up opgeslagen in ${folder} als ${name}.`;
}

const DOWNLOADED_BACKUP_TEXT = 'Back-up gedownload.';

const REASON_TEXT: Record<Exclude<AutoBackupFailureReason, 'unread'>, string> = {
  permission: 'Geen toegang tot Documents. Geef toegang bij Vaste map en probeer het nog eens',
  folder: 'de map ASCEND in Documents is niet te bereiken',
  write: 'het bestand kon niet worden geschreven. Kijk of er nog ruimte is op je telefoon',
  timeout: 'het duurde te lang. Kijk in de map of hij er toch staat',
};

// Names the step that failed, because only the temporary file can fail for lack of space.
const STEP_TEXT: Record<Exclude<BackupWriteStep, 'unread'>, string> = {
  temp: REASON_TEXT.write,
  rename: 'het bestand kon zijn naam niet krijgen. Probeer het nog eens',
  verify: 'het bestand kwam niet heel in de map. Probeer het nog eens',
  names: 'er staan al te veel back-ups van deze minuut in de map. Probeer het over een minuut nog eens',
};

export function failedBackupText(reason: AutoBackupFailureReason | 'unknown', step?: BackupWriteStep): string {
  // The backup can be there, so this never says that saving failed.
  if (reason === 'unread' || (reason === 'write' && step === 'unread')) return phoneText.backupUnread;
  const why = reason === 'unknown' ? 'er ging iets mis. Probeer het nog eens' : reason === 'write' && step && step !== 'unread' ? STEP_TEXT[step] : REASON_TEXT[reason];
  return `Opslaan lukte niet: ${why}.`;
}

export function lastAutoBackupLine(lastAutoAt: string | undefined, label: string): string {
  return lastAutoAt
    ? `De laatste automatische back-up in ${label} lukte op ${longDate(localDateOf(lastAutoAt))} om ${localTimeOf(lastAutoAt)}.`
    : 'De automatische back-up heeft nog niet gedraaid.';
}

/** Null after 'cancelled', because the user stopped it. */
export function backupOutcomeText(outcome: BackupOutcome): string | null {
  switch (outcome.status) {
    case 'saved':
      return outcome.folder ? savedBackupText(outcome.folder, outcome.name) : `Back-up opgeslagen als ${outcome.name}.`;
    case 'downloaded':
      return outcome.inFiles ? phoneText.backupInFiles(DOWNLOADED_BACKUP_TEXT) : DOWNLOADED_BACKUP_TEXT;
    case 'shared':
      return phoneText.backupShared;
    case 'ready':
      return phoneText.backupReady;
    case 'failed':
      return outcome.message;
    case 'cancelled':
      return null;
  }
}
