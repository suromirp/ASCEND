// "Back-up maken" in the Android app, by the same safe way as the automatic backup (integrations/backupFolder.ts: a
// temporary file, then a rename). An existing file is never overwritten: the name gets a number. An error is never
// reported while the file is there, and one backup never gives two files. "Laatste back-up" is updated only after a
// write that succeeded (markMade).

import { AutoBackupError, NameTakenError } from '../../engine/integrations/autoBackup';
import { failedBackupText, manualBackupLimitMs, manualBackupName, type BackupOutcome } from '../../engine/integrations/manualBackup';
import type { BackupFileAdapter } from './backupTypes';
import { newAttemptId, verifySettled, type AppBackupFolder, type Written } from '../../integrations/backupFolder';
import { storageWrites } from '../core/databaseSchema';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

// For who names no limit; "Back-up maken" passes on what is left of its own (runManualBackup).
const WRITE_LIMIT_MS = 20_000;
// Counting only decides how long the backup may take; without an answer the shortest limit holds.
const COUNT_LIMIT_MS = 2_000;
const MAX_NAMES = 20;

// An attempt that has run this long, and longer than its own limit, does not answer any more, so a new tap starts again.
const STALE_WRITE_MS = 60_000;
// The limit for `keep`, `tidy` and "Laatste back-up" after a backup that succeeded: the file is there already.
const AFTERCARE_MS = 5_000;

interface SavedBackup {
  name: string;
  /** The logs in the file that was written: a second tap joins the write of the first, with its older text. */
  logIds?: string[];
}

interface Running {
  promise: Promise<SavedBackup>;
  startedAt: number;
  limitMs: number;
  // The attempt was given up: it does not start on a next name. What it wrote stays.
  abort: Abort;
}

interface Abort {
  aborted: boolean;
  // The name the attempt writes to now. A time limit does not stop the write: what lands later belongs to the app, so a
  // new attempt may replace that name.
  writing?: string;
}

// At most one attempt per folder at a time. A second tap waits for the running one, also when that already reported a
// time limit and the phone still answers later: one file.
const running = new Map<AppBackupFolder, Running>();
// Names the app wrote itself but could not check or remove. A next attempt may replace such a name instead of adding a
// number. In memory only.
const orphans = new Map<AppBackupFolder, Set<string>>();

interface PreparedBackup {
  text: string;
  fileName: string;
  logIds?: string[];
  /** `storageWrites()` just before the data was read. Without it the file never waits for a tap. */
  writes?: number;
}

// The file that waits for one more tap (SaveResult.needsTap), for a short while and only as long as nothing was written
// since: what you entered after it is not in it. In memory only.
const WAITING_TAP_MS = 2 * 60_000;
let waiting: { prepared: PreparedBackup; at: string; until: number } | undefined;

/** `asked`: a tap was asked for shortly before, so asking again would go on for ever. */
function takeWaiting(): { asked: boolean; held?: { prepared: PreparedBackup; at: string } } {
  const last = waiting;
  waiting = undefined;
  if (!last || Date.now() >= last.until) return { asked: false };
  return { asked: true, held: last.prepared.writes === storageWrites() ? last : undefined };
}

/** For tests only: forgets running attempts and remembered names. */
export function forgetManualBackupAttempts(): void {
  for (const r of running.values()) r.abort.aborted = true;
  running.clear();
  orphans.clear();
  waiting = undefined;
}

export async function saveManualBackup(
  folder: AppBackupFolder,
  text: string,
  { now = new Date(), limitMs = WRITE_LIMIT_MS, staleMs, verifyPauseMs, aftercareMs = AFTERCARE_MS, logIds }: { logIds?: string[]; now?: Date; limitMs?: number; staleMs?: number; verifyPauseMs?: number; aftercareMs?: number } = {},
): Promise<SavedBackup> {
  let current = running.get(folder);
  if (current && Date.now() - current.startedAt >= (staleMs ?? Math.max(STALE_WRITE_MS, current.limitMs))) {
    current.abort.aborted = true;
    // What the attempt that was given up still writes belongs to the app, so the new one replaces it.
    if (current.abort.writing) ownNames(folder).add(current.abort.writing);
    current = undefined;
  }
  if (!current) {
    const abort: Abort = { aborted: false };
    const started: Running = { promise: write(folder, text, now, abort, verifyPauseMs, aftercareMs).then(({ name }) => ({ name, logIds })), startedAt: Date.now(), limitMs, abort };
    const clear = () => {
      if (running.get(folder) === started) running.delete(folder);
    };
    started.promise.then(clear, clear);
    running.set(folder, started);
    current = started;
  }
  try {
    return await withTimeout(current.promise, limitMs, 'Back-up');
  } catch (err) {
    if (err instanceof TimeoutError) throw new AutoBackupError('timeout');
    throw err;
  }
}

function ownNames(folder: AppBackupFolder): Set<string> {
  const own = orphans.get(folder) ?? new Set<string>();
  orphans.set(folder, own);
  return own;
}

async function write(folder: AppBackupFolder, text: string, now: Date, abort: Abort, verifyPauseMs: number | undefined, aftercareMs: number): Promise<SavedBackup> {
  // Android 10 and older need a permission, and the tap of the user is the moment to ask for it.
  if ((await folder.access()) !== 'ready' && !(await folder.requestAccess())) throw new AutoBackupError('permission');
  const attemptId = newAttemptId(now);
  const own = ownNames(folder);
  for (let n = 1; n <= MAX_NAMES; n++) {
    if (abort.aborted) throw new AutoBackupError('timeout');
    const name = manualBackupName(now, n);
    // A taken name gets a number, except the app's own half file of a failed attempt.
    const mine = own.has(name);
    if (!mine && (await folder.exists(name))) continue;
    let written: Written | void;
    abort.writing = name;
    try {
      written = await folder.write(name, text, attemptId, { neverReplace: !mine, stillWanted: () => !abort.aborted });
    } catch (err) {
      // Taken by another file: that name never belongs to the app.
      abort.writing = undefined;
      if (err instanceof NameTakenError) continue;
      // The name was free, so what stands there after a failed rename, or cannot be read after one (step unread), is
      // from this attempt and the next one may replace it.
      if (err instanceof AutoBackupError && (err.step === 'rename' || err.step === 'unread') && !mine && (await folder.exists(name).catch(() => false))) own.add(name);
      throw err instanceof AutoBackupError ? err : new AutoBackupError('write', 'temp');
    }
    // Checking does not give up too soon. A broken file is removed; when that fails the app remembers the name. A file
    // that cannot be read stays, because it can be the whole backup, and its name is remembered too.
    // Already read back once: then a phone that hangs here does not make it a failure.
    const seen = await verifySettled(folder, name, new TextEncoder().encode(text).length, { pauseMs: verifyPauseMs, ...(written?.proven ? { limitMs: aftercareMs } : {}) });
    if (seen === 'doubtful' || (seen === 'unknown' && !written?.proven)) {
      own.add(name);
      throw new AutoBackupError('write', 'unread');
    }
    if (seen === 'broken') {
      // When this attempt replaced an earlier file of the app, that one comes back: a broken new file never costs a
      // backup that was already there.
      await (written ? written.undo() : folder.remove(name)).catch(() => undefined);
      if (await folder.exists(name).catch(() => true)) own.add(name);
      else own.delete(name);
      throw new AutoBackupError('write', 'verify');
    }
    // A limit of its own: a folder that hangs here does not hold the button, because the file is there already.
    // An earlier file stays when the new name cannot be read: a read error never removes anything.
    if (written && seen === 'ok') await withTimeout(written.keep(), aftercareMs).catch(() => undefined);
    if (abort.aborted) {
      // Given up, and yet it succeeded. A newer attempt can be busy with this name, so tidy nothing. The name stays the
      // app's, so that a next tap replaces it.
      own.add(name);
      return { name };
    }
    if (seen === 'ok') await withTimeout(Promise.resolve(folder.tidy?.(name)), aftercareMs).catch(() => undefined);
    own.delete(name);
    return { name };
  }
  throw new AutoBackupError('write', 'names');
}

// How long an open share sheet may stay without an answer before the button gives up.
const SHARE_SHEET_LIMIT_MS = 5 * 60_000;

/**
 * The whole way of "Back-up maken". Does not throw: every outcome is a BackupOutcome that the caller shows. The whole
 * has a time limit. A backup that succeeded is never reported as failed, also not when updating "Laatste back-up" goes
 * wrong.
 */
export async function runManualBackup(deps: {
  // `logIds`: the logs in this file, for the count since the last backup (engine/integrations/backupSince.ts).
  prepare: () => Promise<PreparedBackup>;
  adapter: Pick<BackupFileAdapter, 'saveBackup'>;
  markMade: (at: string, where: { kind: 'folder'; label: string } | { kind: 'download' } | { kind: 'file' }, logIds?: string[]) => Promise<void>;
  // How many runs have watch series: preparing takes longer with each (manualBackupLimitMs).
  runsWithSeries?: () => Promise<number>;
  limitMs?: number;
}): Promise<BackupOutcome> {
  // The second tap shares at once: any wait before it and the phone refuses again.
  const { asked, held } = takeWaiting();
  const limitMs = deps.limitMs ?? manualBackupLimitMs(held ? 0 : await withTimeout(deps.runsWithSeries?.() ?? Promise.resolve(0), COUNT_LIMIT_MS).catch(() => 0));
  const until = Date.now() + limitMs;
  let abandoned = false;
  // Set once the file is there: from then on nothing makes the outcome a failure.
  let made: BackupOutcome | undefined;
  const work = async (): Promise<BackupOutcome> => {
    const startedAt = new Date().toISOString();
    const prepared = held?.prepared ?? (await deps.prepare());
    const { text, fileName, logIds } = prepared;
    // The screen already says it failed; a download or a dialog after that is wrong.
    if (abandoned) return { status: 'cancelled' };
    const result = await deps.adapter.saveBackup(new Blob([text], { type: 'application/json' }), fileName, {
      limitMs: Math.max(0, until - Date.now()), logIds, onAwaitingUser: () => restartLimit(SHARE_SHEET_LIMIT_MS), stillWanted: () => !abandoned,
      // Refused twice, then it is not the time it took: take the download.
      canAskTap: !asked,
    });
    if (result.needsTap && !abandoned) {
      waiting = { prepared, at: startedAt, until: Date.now() + WAITING_TAP_MS };
      return { status: 'ready' };
    }
    if (!result.success) return { status: 'cancelled' };
    made = result.shared ? { status: 'shared' }
      : result.viaDownload ? { status: 'downloaded', ...(result.inFiles ? { inFiles: true as const } : {}) }
      : { status: 'saved', name: result.savedTo ?? '', folder: result.folder ?? '' };
    if (!abandoned) {
      try {
        const where = result.folder ? { kind: 'folder' as const, label: result.folder } : { kind: result.viaDownload ? 'download' as const : 'file' as const };
        await withTimeout(deps.markMade(held?.at ?? new Date().toISOString(), where, 'logIds' in result ? result.logIds : logIds), AFTERCARE_MS);
      } catch (err) {
        console.warn('Back-up gemaakt, maar Laatste back-up niet bijgewerkt', err);
      }
    }
    return made;
  };
  // Like withTimeout, but the limit can start again: choosing in the share sheet is your time, not the app's.
  let restartLimit: (ms: number) => void = () => undefined;
  const limited = () => new Promise<BackupOutcome>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    restartLimit = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(() => reject(new TimeoutError('Back-up')), ms);
    };
    restartLimit(limitMs);
    void work().then(resolve, reject).finally(() => clearTimeout(timer));
  });
  try {
    return await limited();
  } catch (err) {
    abandoned = true;
    if (made) return made;
    if (err instanceof TimeoutError) return { status: 'failed', message: failedBackupText('timeout') };
    return { status: 'failed', message: err instanceof AutoBackupError ? failedBackupText(err.reason, err.step) : failedBackupText('unknown') };
  }
}
