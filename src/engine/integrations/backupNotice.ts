import { phoneText } from '../../text/phone';

/** `ready`: the file waits for one more tap (an iPhone), so nothing failed and nothing is made yet. */
export interface BackupResult {
  text: string;
  state: 'made' | 'ready' | 'failed';
}

export interface BackupNoticeInput {
  logsSinceBackup: number;
  neverBackedUp: boolean;
  due: boolean;
  failure?: string;
  busy: boolean;
  result?: BackupResult;
}

export interface BackupNotice {
  row: string;
  alert: boolean;
  lead: string;
  more: string;
}

// Written but not checked is no failed backup, so the row does not say so.
const failedRow = (text: string) => (text === phoneText.backupUnread || text === phoneText.autoBackupUnread ? phoneText.backupUnreadRow : 'Back-up mislukt');

const trainings = (n: number) => `${n} ${n === 1 ? 'training' : 'trainingen'}`;

export function backupNotice({ logsSinceBackup: n, neverBackedUp, due, failure, busy, result }: BackupNoticeInput): BackupNotice {
  const lead = neverBackedUp
    ? 'Je hebt nog geen back-up.'
    : due
      ? 'Tijd voor je back-up.'
      : n > 0
        ? `${trainings(n)} sinds je laatste back-up.`
        : 'Tijd voor een nieuwe back-up.';
  const more = neverBackedUp && n > 0
    ? `${n === 1 ? 'Je training staat' : `Je ${n} trainingen staan`} alleen op deze telefoon. Een back-up is een bestand dat je kunt terugzetten als je telefoon kwijt of leeg is.`
    : 'Alles staat alleen op deze telefoon. Een back-up is een bestand dat je kunt terugzetten als je telefoon kwijt of leeg is.';
  const row = busy
    ? 'Back-up maken…'
    : result
      ? result.state === 'ready' ? phoneText.backupReadyRow : result.state === 'made' ? 'Back-up gemaakt' : failedRow(result.text)
      : failure
        ? failedRow(failure)
        : n > 0
          ? neverBackedUp ? `${trainings(n)} alleen hier` : `${trainings(n)} sinds je back-up`
          : neverBackedUp ? 'Nog geen back-up' : due ? 'Tijd voor je back-up' : 'Tijd voor een nieuwe';
  return { row, alert: !busy && (result ? result.state === 'failed' : !!failure), lead, more };
}
