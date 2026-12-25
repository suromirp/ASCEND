// Makes the automatic backup: the same file as "Back-up maken", without a question. The app writes to its own folder,
// the browser only to the fixed folder while it stays open without asking; else the outcome is 'needs-tap'. A failure
// keeps its reason and shows as one line. The state kept here belongs to this device and never goes into a backup.
// Tidying touches only files that ASCEND wrote itself, and only in the folder where it wrote them.

import {
  AutoBackupError,
  NameTakenError,
  autoBackupFileName,
  backupWhereText,
  filesToPrune,
  isAutoBackupDue,
  isAutoBackupName,
  isFailureReason,
  mayRetryAutoBackup,
  rememberFile,
  resolveAutoBackup,
  resolveAutoBackupKeep,
  type AutoBackupFailureReason,
  type BackupWhere,
} from '../../engine/integrations/autoBackup';
import { APP_BACKUP_LABEL, appBackupFolder, newAttemptId, verifySettled, type AutoBackupTarget, type Settled, type Written } from '../../integrations/backupFolder';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { buildBackupEnvelope, logIdsInEnvelope } from './backupExport';
import { backupMadeSettings } from '../../engine/integrations/backupSince';
import { toISODate } from '../../utils/dates';
import { webBackupFileAdapter, webFolderTarget } from './backupFileAdapter';
import { MetaRepo, PlannedSessionsRepo, SessionLogsRepo, SettingsRepo } from '../core/database';
import { tidyOldProposals } from '../planning/proposalTidy';
import { backupFileText } from './backupFile';

const STATE_KEY = 'autoBackupState';
const AUTO_BACKUP_WRITE_MS = 30_000;
// After so many names that looked free but were taken, the attempt stops.
const MAX_TAKEN = 5;

interface AutoBackupFailure {
  at: string;
  reason: AutoBackupFailureReason;
}

export interface AutoBackupState {
  // The last backup on this device, by hand or by itself, and where it is.
  lastAt?: string;
  where?: BackupWhere;
  // The last automatic backup that succeeded, not one made by hand.
  autoAt?: string;
  failure?: AutoBackupFailure;
  // The files the automatic backup wrote, and in which folder (the label of `where`).
  files: string[];
  filesIn?: string;
  // The installation that made the list (AutoBackupTarget.installId). In the app the list travels along in Android's
  // own backup, so on a new phone it does not belong to this installation.
  filesBy?: string;
}

const isWhere = (v: unknown): v is BackupWhere => {
  if (!v || typeof v !== 'object') return false;
  const w = v as { kind?: unknown; label?: unknown };
  return w.kind === 'download' || w.kind === 'file' || (w.kind === 'folder' && typeof w.label === 'string');
};

// An older stored state holds the short folder label. It is converted, so that the files the automatic backup wrote
// stay recognised as its own and are still tidied.
const OLD_FOLDER_LABEL = 'Documenten/ASCEND';
function currentFolderLabel(label: string): string {
  return label === OLD_FOLDER_LABEL ? APP_BACKUP_LABEL : label === `In ${OLD_FOLDER_LABEL}` ? `In ${APP_BACKUP_LABEL}` : label;
}

// A damaged value becomes an empty state, never an error.
function cleanAutoBackupState(raw: unknown): AutoBackupState {
  if (!raw || typeof raw !== 'object') return { files: [] };
  const r = raw as Record<string, unknown>;
  const failure = r.failure as Record<string, unknown> | undefined;
  return {
    ...(typeof r.lastAt === 'string' ? { lastAt: r.lastAt } : {}),
    ...(typeof r.autoAt === 'string' ? { autoAt: r.autoAt } : {}),
    ...(isWhere(r.where) ? { where: r.where.kind === 'folder' ? { kind: 'folder' as const, label: currentFolderLabel(r.where.label) } : r.where } : {}),
    ...(failure && typeof failure.at === 'string' && isFailureReason(failure.reason) ? { failure: { at: failure.at, reason: failure.reason } } : {}),
    files: Array.isArray(r.files) ? r.files.filter((f): f is string => typeof f === 'string' && isAutoBackupName(f)) : [],
    ...(typeof r.filesIn === 'string' ? { filesIn: currentFolderLabel(r.filesIn) } : {}),
    ...(typeof r.filesBy === 'string' ? { filesBy: r.filesBy } : {}),
  };
}

export async function readAutoBackupState(): Promise<AutoBackupState> {
  return cleanAutoBackupState(await MetaRepo.get<unknown>(STATE_KEY).catch(() => undefined));
}

async function writeState(next: AutoBackupState): Promise<void> {
  await MetaRepo.set(STATE_KEY, next);
}

export type AutoBackupOutcome = 'off' | 'not-due' | 'saved' | 'needs-tap' | 'failed';

export interface AutoBackupStatus {
  /** Whether the check after opening has run; until then there is no card. */
  checked: boolean;
  outcome?: AutoBackupOutcome;
  failure?: AutoBackupFailure;
  platform: 'app' | 'browser';
}

export function autoBackupTarget(): AutoBackupTarget {
  return appBackupFolder() ?? webFolderTarget;
}

let status: AutoBackupStatus | undefined;
const listeners = new Set<() => void>();

export function getAutoBackupStatus(): AutoBackupStatus {
  status ??= { checked: false, platform: autoBackupTarget().platform };
  return status;
}

export function subscribeAutoBackup(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setStatus(patch: Partial<AutoBackupStatus>): void {
  status = { ...getAutoBackupStatus(), ...patch };
  for (const l of listeners) l();
}

/** After "Back-up maken": when and where, and an earlier failed attempt is solved. */
export async function noteBackupMade(where: BackupWhere | undefined, at = new Date().toISOString()): Promise<void> {
  const state = await readAutoBackupState();
  const next: AutoBackupState = { ...state, lastAt: at, ...(where ? { where } : {}) };
  delete next.failure;
  await writeState(next);
  setStatus({ failure: undefined, ...(getAutoBackupStatus().outcome === 'failed' ? { outcome: 'saved' as const } : {}) });
}

/**
 * Another fixed folder was chosen. The old names belong to the old folder, so they are never tidied in the new one.
 */
export async function forgetAutoBackupFolder(): Promise<void> {
  // The remembered half-written names go too: the new folder can hold a foreign file with the same name.
  halfWrittenByFolder.clear();
  const state = await readAutoBackupState();
  const next: AutoBackupState = { ...state, files: [] };
  delete next.failure;
  delete next.filesIn;
  delete next.filesBy;
  await writeState(next);
  setStatus({ failure: undefined });
}

/** "Vaste map" in the browser. Another folder forgets the old names. */
export async function chooseBackupFolder(): Promise<void> {
  const chosen = await webBackupFileAdapter.choosePreferredDirectory?.();
  if (chosen) await forgetAutoBackupFolder();
}

/** Access was given or the folder was checked, so the next time tries again. */
export async function clearAutoBackupFailure(): Promise<void> {
  const state = await readAutoBackupState();
  if (!state.failure) return;
  const next: AutoBackupState = { ...state };
  delete next.failure;
  await writeState(next);
  setStatus({ failure: undefined });
}

// The whole attempt (access, building, writing, checking, tidying) ends within this, so that a next one can always
// start.
const AUTO_BACKUP_ATTEMPT_MS = 120_000;

export interface RunOptions {
  now?: Date;
  target?: AutoBackupTarget;
  // After a backup that succeeded: updates lastExportedAt and the ids of the logs in the file through the app state, or
  // directly without it.
  onSaved?: (at: string, logIds?: string[]) => unknown;
  // The limit for writing and for checking, and the one for the whole attempt.
  timeoutMs?: number;
  attemptMs?: number;
  // The pause between two checks (integrations/backupFolder.ts#verifySettled); zero in tests.
  verifyPauseMs?: number;
}

let running: Promise<AutoBackupOutcome> | undefined;
// Names the app wrote itself but could not check or remove, or that can still land after the time limit: the next
// attempt replaces them. Kept per folder (the text of `where`), because a name written in one folder never gives the
// right to replace a file in another. In memory only.
const halfWrittenByFolder = new Map<string, Set<string>>();

function halfWrittenIn(where: BackupWhere): Set<string> {
  const key = backupWhereText(where) ?? '';
  let names = halfWrittenByFolder.get(key);
  if (!names) {
    names = new Set<string>();
    halfWrittenByFolder.set(key, names);
  }
  return names;
}

/** For tests only. */
export function forgetHalfWritten(): void {
  halfWrittenByFolder.clear();
}

/**
 * Checks whether a backup is due and makes it when that can be done without a question. Two calls at the same time
 * share one attempt, and the time limit always ends it.
 */
export function runAutoBackupIfDue(options: RunOptions = {}): Promise<AutoBackupOutcome> {
  running ??= guarded(options).finally(() => {
    running = undefined;
  });
  return running;
}

interface Abort {
  aborted: boolean;
}

async function guarded(options: RunOptions): Promise<AutoBackupOutcome> {
  const abort: Abort = { aborted: false };
  try {
    return await withTimeout(attempt(options, abort), options.attemptMs ?? AUTO_BACKUP_ATTEMPT_MS);
  } catch (err) {
    abort.aborted = true;
    const failure: AutoBackupFailure = { at: (options.now ?? new Date()).toISOString(), reason: err instanceof TimeoutError ? 'timeout' : 'write' };
    try {
      const state = await withTimeout(readAutoBackupState(), 5_000);
      await withTimeout(writeState({ ...state, failure }), 5_000);
    } catch {
      // The line below still reaches the screen.
    }
    setStatus({ checked: true, outcome: 'failed', failure, platform: (options.target ?? autoBackupTarget()).platform });
    return 'failed';
  }
}

async function attempt({ now = new Date(), target = autoBackupTarget(), onSaved, timeoutMs = AUTO_BACKUP_WRITE_MS, verifyPauseMs }: RunOptions, abort: Abort): Promise<AutoBackupOutcome> {
  const done = (outcome: AutoBackupOutcome, failure?: AutoBackupFailure) => {
    if (!abort.aborted) setStatus({ checked: true, outcome, failure, platform: target.platform });
    return outcome;
  };
  const settings = await SettingsRepo.get();
  const frequency = resolveAutoBackup(settings.autoBackup);
  const state = await readAutoBackupState();
  if (frequency === 'off') return done('off', state.failure);
  // "Niet nu" on the card holds for the card only (Today.tsx); the silent attempt goes on.
  const due = (hasData: boolean) => isAutoBackupDue({ frequency, now, lastBackupAt: settings.lastExportedAt, hasData });
  if (!due(true)) return done('not-due', state.failure);
  const hasData = (await SessionLogsRepo.getAll()).length > 0 || (await PlannedSessionsRepo.getAll()).length > 0;
  if (!due(hasData)) return done('not-due', state.failure);
  // It failed a moment ago: not again at every return to the app, and the line stays.
  if (state.failure && !mayRetryAutoBackup(state.failure.at, now)) return done('failed', state.failure);

  const fail = async (reason: AutoBackupFailureReason) => {
    const failure = { at: now.toISOString(), reason };
    if (!abort.aborted) await writeState({ ...state, failure });
    return done('failed', failure);
  };

  const access = await target.access().catch(() => 'denied' as const);
  if (access === 'needs-tap') return done('needs-tap', state.failure);
  if (access === 'denied') return fail('permission');

  let name: string | undefined;
  let written: Written | void = undefined;
  let where: BackupWhere;
  let own: string[];
  let by: string | undefined;
  let logIds: string[] | undefined;
  let halfWritten = new Set<string>();
  let seen: Settled = 'unknown';
  try {
    // As "Back-up maken" does: summarise old proposals first, and go on when that fails.
    await tidyOldProposals().catch(() => 0);
    const envelope = await buildBackupEnvelope();
    logIds = logIdsInEnvelope(envelope);
    where = await target.where();
    halfWritten = halfWrittenIn(where);
    by = await target.installId().catch(() => undefined);
    // Own files: only the list of this installation and of this folder.
    own = by !== undefined && state.filesBy === by && state.filesIn === backupWhereText(where) ? state.files : [];
    // A free name, or a name of today that is its own: a foreign file is never overwritten. When a free name turns out
    // to be taken (a file the app cannot see), the next number follows.
    const day = toISODate(now);
    const text = backupFileText(envelope);
    const attemptId = newAttemptId(now);
    let taken = 0;
    for (let n = 1; n <= 99 && !name; n++) {
      const candidate = autoBackupFileName(day, n);
      // Only a name of its own may be replaced, also when something comes under a free name during the write.
      const mine = own.includes(candidate) || halfWritten.has(candidate);
      if (!mine && (await target.exists(candidate))) continue;
      // After the time limit, or once the whole attempt is given up, this write no longer counts: a late answer must
      // never push aside a newer backup under the same name.
      let wanted = true;
      try {
        written = await withTimeout(target.write(candidate, text, attemptId, { neverReplace: !mine, stillWanted: () => wanted && !abort.aborted }), timeoutMs);
        name = candidate;
      } catch (err) {
        wanted = false;
        // A time limit does not stop the write, so what still lands belongs to the app, and so does what stands there
        // unread or after a failed rename. The name was free or its own, so the next attempt may replace it instead of
        // adding a number. Once nothing stands there any more, the name is free for a file of someone else again.
        const step = err instanceof AutoBackupError ? err.step : undefined;
        if (err instanceof TimeoutError || ((step === 'unread' || step === 'rename') && (await withTimeout(target.exists(candidate), 5_000).catch(() => mine)))) halfWritten.add(candidate);
        else if (step === 'rename') halfWritten.delete(candidate);
        if (err instanceof NameTakenError && ++taken < MAX_TAKEN) continue;
        throw err instanceof NameTakenError ? new AutoBackupError('write') : err;
      }
    }
    if (!name) throw new AutoBackupError('write');
    // First check that the file is whole, only then tidy. A time limit or an error while checking is 'unknown': the
    // file can be whole and stays.
    seen = await verifySettled(target, name, new TextEncoder().encode(text).length, { pauseMs: verifyPauseMs, limitMs: timeoutMs });
    if (seen === 'broken' || seen === 'doubtful' || (seen === 'unknown' && !written?.proven)) {
      // Broken: leave no half file behind, and bring back the own file of today when this attempt replaced it. When the
      // file cannot be read or removed, the name is remembered and the next attempt replaces it.
      const made = name;
      if (seen === 'broken') await withTimeout(written ? written.undo() : target.remove(made), 5_000).catch(() => undefined);
      // Do not trust that `undo` finished: look at what stands under the name now. When something is still there, or
      // when in doubt, remember the name.
      if (await withTimeout(target.exists(made), 5_000).catch(() => true)) halfWritten.add(made);
      else halfWritten.delete(made);
      throw new AutoBackupError('write', seen === 'broken' ? 'verify' : 'unread');
    }
    // An earlier file stays when the new name cannot be read: a read error never removes anything.
    if (written && seen === 'ok') await withTimeout(written.keep(), 5_000).catch(() => undefined);
    // An attempt that was given up tidies nothing: a newer one can be busy with the same name.
    if (!abort.aborted && seen === 'ok') await withTimeout(Promise.resolve(target.tidy?.(name)), 5_000).catch(() => undefined);
  } catch (err) {
    if (err instanceof AutoBackupError) return fail(err.step === 'unread' ? 'unread' : err.reason);
    if (err instanceof TimeoutError) return fail('timeout');
    return fail('write');
  }
  if (abort.aborted) {
    // The whole attempt was given up, and yet the file is there. It belongs to the app, so the next one replaces it.
    halfWritten.add(name);
    return 'failed';
  }

  halfWritten.delete(name);
  // The file is there. What goes wrong from here (tidying, bookkeeping) does not make the backup a failure.
  const at = now.toISOString();
  const label = backupWhereText(where);
  let files = rememberFile(own, name);
  // Never a checked backup for one the app cannot see: older files go only once the new one was looked at.
  if (by !== undefined && seen === 'ok') {
    for (const old of filesToPrune(files, resolveAutoBackupKeep(settings.autoBackupKeep))) {
      await target.remove(old).catch(() => undefined);
      files = files.filter((f) => f !== old);
    }
  }
  try {
    await writeState({ lastAt: at, autoAt: at, where, files, ...(label ? { filesIn: label } : {}), ...(by !== undefined ? { filesBy: by } : {}) });
  } catch (err) {
    console.warn('Automatische back-up gemaakt, maar niet bijgehouden', err);
  }
  try {
    if (onSaved) await onSaved(at, logIds);
    else await SettingsRepo.set(backupMadeSettings(at, logIds));
  } catch (err) {
    console.warn('Automatische back-up gemaakt, maar Laatste back-up niet bijgewerkt', err);
  }
  return done('saved');
}
