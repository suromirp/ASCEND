// A backup made on the day of the moment counts, also one from that morning: whoever backs up by hand on Sunday gets no
// second one in the evening. A missed moment comes at the next opening. Tidying touches only files that ASCEND wrote
// itself: those in the list that storage keeps, and of those only names in the form of `backupFileName`.

import { localDateOf, toISODate } from '../../utils/dates';
import { phoneText } from '../../text/phone';

export const AUTO_BACKUP_CHOICES = ['off', 'weekly', 'daily'] as const;
export type AutoBackupFrequency = (typeof AUTO_BACKUP_CHOICES)[number];
export const AUTO_BACKUP_ADVICE: AutoBackupFrequency = 'weekly';

/** How many files stay; 0 keeps all. */
export const AUTO_BACKUP_KEEP_CHOICES = [4, 8, 16, 0] as const;
export type AutoBackupKeep = (typeof AUTO_BACKUP_KEEP_CHOICES)[number];
export const AUTO_BACKUP_KEEP_ADVICE: AutoBackupKeep = 8;

// In the evening, after the training of the day.
const AUTO_BACKUP_HOUR = 18;

// After a failed attempt not every return to the app tries again.
const AUTO_BACKUP_RETRY_MS = 60 * 60 * 1000;

export function resolveAutoBackup(raw: unknown): AutoBackupFrequency {
  return AUTO_BACKUP_CHOICES.find((c) => c === raw) ?? AUTO_BACKUP_ADVICE;
}

export function resolveAutoBackupKeep(raw: unknown): AutoBackupKeep {
  return AUTO_BACKUP_KEEP_CHOICES.find((c) => c === raw) ?? AUTO_BACKUP_KEEP_ADVICE;
}

/** In local time; null when the backup is off. */
export function autoBackupSlot(frequency: AutoBackupFrequency, now: Date): Date | null {
  if (frequency === 'off') return null;
  const slot = new Date(now.getFullYear(), now.getMonth(), now.getDate(), AUTO_BACKUP_HOUR, 0, 0, 0);
  if (frequency === 'daily') {
    if (slot > now) slot.setDate(slot.getDate() - 1);
    return slot;
  }
  // getDay() is 0 on Sunday.
  slot.setDate(slot.getDate() - slot.getDay());
  if (slot > now) slot.setDate(slot.getDate() - 7);
  return slot;
}

const validMoment = (moment: string | undefined): moment is string => !!moment && !Number.isNaN(new Date(moment).getTime());

export interface AutoBackupDueInput {
  frequency: AutoBackupFrequency;
  now: Date;
  // By hand or automatic (AppSettings.lastExportedAt).
  lastBackupAt?: string;
  // "Niet nu" on Vandaag waits for the next moment.
  dismissedAt?: string;
  // An empty app gets no backup.
  hasData: boolean;
}

export function isAutoBackupDue(input: AutoBackupDueInput): boolean {
  if (!input.hasData) return false;
  const slot = autoBackupSlot(input.frequency, input.now);
  if (!slot) return false;
  const touched = [input.lastBackupAt, input.dismissedAt].filter(validMoment).map(localDateOf).sort().at(-1);
  return !touched || touched < toISODate(slot);
}

/**
 * When it is on, the card waits until the app has looked whether the backup could be made silently (`checked`): after a
 * silent backup it is no longer needed.
 */
export function backupCardOnToday(input: AutoBackupDueInput & { checked: boolean; reminderDue: boolean }): 'reminder' | 'due' | null {
  if (input.frequency === 'off') return input.reminderDue ? 'reminder' : null;
  return input.checked && isAutoBackupDue(input) ? 'due' : null;
}

/**
 * A made back-up takes the card away. While you make one and while its outcome shows, the card stays the one you
 * tapped (`held`), or its open sheet would disappear before you read the outcome.
 */
export function shownBackupCard(input: { live: 'reminder' | 'due' | null; held: 'reminder' | 'due' | null; busy: boolean; hasResult: boolean }): 'reminder' | 'due' | null {
  return (input.busy || input.hasResult) && input.held ? input.held : input.live;
}

export function mayRetryAutoBackup(failedAt: string | undefined, now: Date): boolean {
  if (!validMoment(failedAt)) return true;
  return now.getTime() - new Date(failedAt).getTime() >= AUTO_BACKUP_RETRY_MS;
}

// The form of `storage/integrations/backupExport.ts#backupFileName`, with a number when a file with that name is there
// that the automatic backup did not write: a strange file is never overwritten.
const NAME_RE = /^ascend-(\d{4}-\d{2}-\d{2})(?:-([2-9]|[1-9]\d+))?\.ascend-backup\.json$/;

export function autoBackupFileName(day: string, n: number): string {
  return n <= 1 ? `ascend-${day}.ascend-backup.json` : `ascend-${day}-${n}.ascend-backup.json`;
}

export function isAutoBackupName(name: string): boolean {
  return NAME_RE.test(name);
}

// The day and the number to sort on; the plain name is number 1.
function sortKey(name: string): string {
  const m = NAME_RE.exec(name);
  return m ? `${m[1]}#${String(Number(m[2] ?? 1)).padStart(6, '0')}` : '';
}

export function rememberFile(own: readonly string[], name: string): string[] {
  if (!isAutoBackupName(name) || own.includes(name)) return [...own];
  return [...own, name];
}

/**
 * Everything except the newest `keep`, by the day and number in the name. A name that is not from ASCEND is never in
 * it.
 */
export function filesToPrune(own: readonly string[], keep: number): string[] {
  if (keep <= 0) return [];
  const ours = [...new Set(own.filter(isAutoBackupName))].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  return ours.slice(0, Math.max(0, ours.length - keep));
}

export type BackupWhere = { kind: 'folder'; label: string } | { kind: 'download' } | { kind: 'file' };

/** On an iPhone 'file' can only come from the share sheet, and a download lands in the Files app. */
export function backupWhereText(where: BackupWhere | undefined, appleMobile = false): string | undefined {
  if (!where) return undefined;
  if (where.kind === 'folder') return `In ${where.label}`;
  if (where.kind === 'download') return appleMobile ? phoneText.whereDownload : 'In je downloads';
  return appleMobile ? phoneText.whereShared : 'Op de plek die je koos';
}

// 'unread': written, but it could not be read back, so it can be whole.
export type AutoBackupFailureReason = 'permission' | 'folder' | 'write' | 'unread' | 'timeout';

const FAILURE_REASONS: readonly AutoBackupFailureReason[] = ['permission', 'folder', 'write', 'unread', 'timeout'];
export const isFailureReason = (v: unknown): v is AutoBackupFailureReason => FAILURE_REASONS.includes(v as AutoBackupFailureReason);

/**
 * The name seemed free, but renaming to it failed: probably a file of an earlier installation that this app cannot see
 * (Android 11 and later). Storage then tries the next number.
 */
export class NameTakenError extends Error {
  constructor(name: string) {
    super(`Naam bezet: ${name}`);
    this.name = 'NameTakenError';
  }
}

/**
 * `step` says for 'write' which step failed. 'verify': read back and broken. 'unread': it could not be read back, so it
 * can be whole. Only for the line on the screen; it is stored nowhere.
 */
export type BackupWriteStep = 'temp' | 'rename' | 'verify' | 'unread' | 'names';

export class AutoBackupError extends Error {
  readonly reason: AutoBackupFailureReason;
  readonly step?: BackupWriteStep;
  constructor(reason: AutoBackupFailureReason, step?: BackupWriteStep) {
    super(`Automatische back-up mislukt: ${reason}${step ? ` (${step})` : ''}`);
    this.name = 'AutoBackupError';
    this.reason = reason;
    if (step) this.step = step;
  }
}

/** Always with the way out: make the backup yourself. */
export function autoBackupFailureText(reason: AutoBackupFailureReason, platform: 'app' | 'browser'): string {
  const lead = 'De automatische back-up lukte niet';
  switch (reason) {
    case 'permission':
      return platform === 'app'
        ? `${lead}: geen toegang tot de map. Geef toegang bij Vaste map, of maak de back-up nu zelf.`
        : `${lead}: je browser geeft de map niet meer vrij. Kies hem opnieuw bij Vaste map, of maak de back-up nu zelf.`;
    case 'folder':
      return platform === 'app'
        ? `${lead}: de map is niet te bereiken. Kijk bij Vaste map, of maak de back-up nu zelf.`
        : `${lead}: de map is er niet meer. Kies hem opnieuw bij Vaste map, of maak de back-up nu zelf.`;
    case 'write':
      return `${lead}: het bestand kon niet worden opgeslagen. Kijk of er nog ruimte is, of maak de back-up nu zelf.`;
    case 'unread':
      return phoneText.autoBackupUnread;
    case 'timeout':
      return `${lead}: het duurde te lang. De volgende keer opnieuw, of maak de back-up nu zelf.`;
  }
}
