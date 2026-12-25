// The folder of the backup in the Android app: Documents/ASCEND on the phone, through Capacitor's Filesystem plugin.
// Every file manager shows it. Permission is asked only after a tap, and only on Android 10 and older; from Android 11
// on an app needs none for files it made itself. In the browser there is no such folder and
// storage/integrations/autoBackup.ts uses the browser's fixed folder.

import { Capacitor } from '@capacitor/core';
import { withTimeout } from '../utils/withTimeout';
import { AutoBackupError, NameTakenError, type BackupWhere, type BackupWriteStep } from '../engine/integrations/autoBackup';

const APP_BACKUP_DIR = 'ASCEND';
/** As the file manager shows it. */
export const APP_BACKUP_LABEL = 'Interne opslag > Documents > ASCEND';

export type FolderAccess = 'ready' | 'needs-tap' | 'denied';
type Verified = 'ok' | 'broken' | 'unknown';
/** 'doubtful': read once and wrong, then not readable any more. Never a success, and never a reason to remove it. */
export type Settled = Verified | 'doubtful';

/** The file stands under its name but is not checked yet. */
export interface Written {
  /** Checked and whole: the file that was set aside may go. */
  keep(): Promise<void>;
  /** Checked and broken: the new file goes and the file that was set aside comes back. */
  undo(): Promise<void>;
  /**
   * The whole text was read back: under the temporary name with a rename that reported no error, or under the name
   * itself. So the file is whole even when the phone does not let the app look at the new name.
   */
  proven: boolean;
}

export interface AutoBackupTarget {
  platform: 'app' | 'browser';
  /** 'ready': write without a tap; 'needs-tap': only after a tap (the card on Vandaag); 'denied': no access. */
  access(): Promise<FolderAccess>;
  where(): Promise<BackupWhere>;
  /** The caller never writes over a file that is not from the automatic backup. */
  exists(name: string): Promise<boolean>;
  /**
   * The name is free or belongs to the automatic backup itself. `attemptId` is unique per attempt, so that the
   * temporary files of a broken-off attempt never touch a new one. Throws an AutoBackupError, or a NameTakenError when
   * the name turns out to be taken; with `neverReplace` an existing name always is. `stillWanted` asks whether this
   * attempt still counts: after a time limit it does not, and a late answer of the phone then never touches the name.
   * Where the folder can do it, the result says how to finish: a file that was set aside stays until the new one is
   * checked.
   */
  write(name: string, text: string, attemptId: string, opts?: WriteOptions): Promise<void | Written>;
  /** After a backup that succeeded: removes its own leftovers of earlier attempts on this name. */
  tidy?(name: string): Promise<void>;
  /**
   * 'ok': whole. 'broken': read, but the size or the content is wrong. 'unknown': looking or reading failed, so it can
   * be the whole backup, which is never a reason to remove it. True and false count as 'ok' and 'broken'.
   */
  verify(name: string, bytes: number): Promise<Verified | boolean>;
  remove(name: string): Promise<void>;
  /**
   * An id of this installation that does not travel in Android's own backup. Tidying happens only when this
   * installation made the list of own files.
   */
  installId(): Promise<string>;
}

export interface AppBackupFolder extends AutoBackupTarget {
  platform: 'app';
  /** Only after a tap of the user. */
  requestAccess(): Promise<boolean>;
}

type FilesystemModule = typeof import('@capacitor/filesystem');

// In the app's own folder (files/), which Android's backup leaves out (res/xml/backup_rules.xml and
// data_extraction_rules.xml take only app_webview/). A new phone therefore gets a new id.
const INSTALL_FILE = 'ascend-installatie.txt';

export interface WriteOptions {
  neverReplace?: boolean;
  stillWanted?: () => boolean;
}

export interface TempFs {
  /** False only when the file is certainly not there; an error while looking throws or gives true. */
  exists(name: string): Promise<boolean>;
  writeFile(name: string, text: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  remove(name: string): Promise<void>;
  /**
   * Compares what stands under this name with this text, for a rename that reports an error while the file is there. A
   * read error is 'unknown' or throws, never 'different' or 'absent'.
   */
  holds?(name: string, text: string): Promise<Held>;
  /** The wait before the second attempt to rename; zero in tests. */
  pauseMs?: number;
}

function asBackupError(err: unknown, step: BackupWriteStep): AutoBackupError {
  if (err instanceof AutoBackupError) return err;
  const message = err instanceof Error ? err.message.toLowerCase() : '';
  // The phone's own message, for debugging; never on the screen.
  console.warn(`Back-up: stap ${step} mislukte`, err);
  return message.includes('permission') || message.includes('denied') ? new AutoBackupError('permission') : new AutoBackupError('write', step);
}

const RENAME_PAUSE_MS = 250;
const STAT_PAUSE_MS = 300;
// A leftover of an attempt is <name>.<attempt id>.tmp or .old, and the id always begins with ATTEMPT_PREFIX. A file
// someone renamed does not match. Leftovers of an older app, without that beginning, stay: better one file too many
// than a file of the user gone.
const ATTEMPT_PREFIX = 'ascpoging';
const ATTEMPT_REST = new RegExp(`^\\.${ATTEMPT_PREFIX}[a-z0-9]{8,}\\.(tmp|old)$`);

// The id of an attempt starts with its time in base 36, so a copy of an attempt that still runs is left alone.
const STAGED_REST = new RegExp(`\\.${ATTEMPT_PREFIX}([a-z0-9]{8})[a-z0-9]*\\.tmp$`);
const STAGED_OLD_MS = 10 * 60_000;
const isStagedRest = (fileName: string, now: number) => {
  const time = STAGED_REST.exec(fileName)?.[1];
  return time !== undefined && now - parseInt(time, 36) > STAGED_OLD_MS;
};
// Reading back beforehand is extra: when the phone hangs on it, the backup goes on as it did without.
const STAGED_READ_MS = 5_000;

export function newAttemptId(now: Date = new Date()): string {
  return `${ATTEMPT_PREFIX}${now.getTime().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

export function isAttemptRest(fileName: string, name: string): boolean {
  return fileName.startsWith(`${name}.`) && ATTEMPT_REST.test(fileName.slice(name.length));
}
const pause = (ms: number) => (ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve());

const VERIFY_TRIES = 3;
const VERIFY_PAUSE_MS = 300;

/**
 * Does not give up too soon: a file that just got its name was observed to be readable only a moment later. An error
 * while checking is 'unknown', never 'broken'. With `limitMs` all looks together get that long, and what an earlier
 * look saw still counts then.
 */
export async function verifySettled(
  target: Pick<AutoBackupTarget, 'verify'>,
  name: string,
  bytes: number,
  { tries = VERIFY_TRIES, pauseMs = VERIFY_PAUSE_MS, limitMs }: { tries?: number; pauseMs?: number; limitMs?: number } = {},
): Promise<Settled> {
  const end = limitMs === undefined ? undefined : Date.now() + limitMs;
  let last: Verified = 'unknown';
  let wrong = false;
  for (let i = 0; i < tries; i++) {
    if (i > 0) await pause(pauseMs);
    const left = end === undefined ? undefined : end - Date.now();
    if (left !== undefined && left <= 0) {
      last = 'unknown';
      break;
    }
    const look = target.verify(name, bytes);
    const seen = await (left === undefined ? look : withTimeout(look, left)).catch(() => 'unknown' as const);
    last = seen === true ? 'ok' : seen === false ? 'broken' : seen;
    if (last === 'ok') return last;
    wrong ||= last === 'broken';
  }
  return last === 'unknown' && wrong ? 'doubtful' : last;
}

/** 'unknown': reading failed, which never means "not ours" and is never a reason to remove something. */
export type Held = 'same' | 'different' | 'absent' | 'unknown';

const HOLDS_TRIES = 3;

// A few looks, for the same reason as verifySettled.
async function holdsSettled(fs: TempFs, name: string, text: string): Promise<Held> {
  for (let i = 0; i < HOLDS_TRIES; i++) {
    if (i > 0) await pause(fs.pauseMs ?? RENAME_PAUSE_MS);
    const held: Held = fs.holds
      ? await fs.holds(name, text).catch(() => 'unknown' as const)
      : await fs.exists(name).then((there) => (there ? 'unknown' : 'absent') as Held, () => 'unknown' as const);
    if (held !== 'unknown') return held;
  }
  return 'unknown';
}

/**
 * A temporary file first and then a rename, so that half a file never gets the real name. An own file under that name
 * is set aside as `.old` first, comes back when the rename fails, and stays until the caller has checked the new file.
 *
 * The plugin (ionfilesystem `renameFile`) removes the target first, then renames, and on failure falls back to copying
 * and deleting the temporary file. So only `exists` says whether a name is free, and an error there counts as taken.
 * When the rename reports an error, `holds` tells what stands there now: this text means it worked; nothing means try
 * again; something else is a half copy of this attempt and goes; unreadable stays and gives an error with step
 * `unread`. When the name still fails after two tries and nothing ever stood there, a file the app cannot see holds it
 * (NameTakenError).
 *
 * With `neverReplace` an existing file is never set aside and nothing is written. With `stillWanted` the attempt is
 * checked right before the name is touched; when it no longer counts, the temporary file goes and the name stays as it
 * is.
 */
export async function writeThroughTemp(fs: TempFs, name: string, text: string, attemptId: string, opts: WriteOptions = {}): Promise<Written> {
  const taken = () => fs.exists(name).catch(() => true);
  if (opts.neverReplace && (await taken())) throw new NameTakenError(name);
  const tmp = `${name}.${attemptId}.tmp`;
  const old = `${name}.${attemptId}.old`;
  try {
    await fs.writeFile(tmp, text);
  } catch (err) {
    await fs.remove(tmp).catch(() => undefined);
    throw asBackupError(err, 'temp');
  }
  // Read back before the rename: Android can hide the new name from the app while the file is whole (see `stage`).
  const staged = fs.holds ? await withTimeout(holdsSettled(fs, tmp, text), STAGED_READ_MS).catch(() => 'unknown' as const) : 'unknown';
  if (staged === 'different') {
    // Damaged on the way: stop before the name or an earlier file is touched.
    await fs.remove(tmp).catch(() => undefined);
    throw new AutoBackupError('write', 'verify');
  }
  let proven = false;
  let moved = false;
  const isTaken = await taken();
  // A newer attempt can hold the name already.
  const unwanted = () => opts.stillWanted !== undefined && !opts.stillWanted();
  const giveUp = async (): Promise<never> => {
    await fs.remove(tmp).catch(() => undefined);
    throw new AutoBackupError('write', 'temp');
  };
  if (unwanted()) await giveUp();
  if (isTaken) {
    // Something came under the name since the first look, or the look failed: never replace it.
    if (opts.neverReplace) {
      await fs.remove(tmp).catch(() => undefined);
      throw new NameTakenError(name);
    }
    try {
      await fs.rename(name, old);
      moved = true;
    } catch (err) {
      await fs.remove(tmp).catch(() => undefined);
      throw asBackupError(err, 'rename');
    }
  }
  let failure: unknown;
  let done = false;
  let sawHalf = false;
  for (let attempt = 0; attempt < 2 && !done; attempt++) {
    if (attempt > 0) await pause(fs.pauseMs ?? RENAME_PAUSE_MS);
    try {
      await fs.rename(tmp, name);
      done = true;
      proven = staged === 'same';
    } catch (err) {
      failure = err;
      const held = await holdsSettled(fs, name, text);
      // A rename that reports an error late: what stands there now can be a newer backup, so remove nothing and do not
      // put `.old` back.
      if (unwanted()) await giveUp();
      if (held === 'same') {
        done = true;
        proven = true;
      } else if (held === 'unknown') {
        // What stands there cannot be read and can be the whole backup, so remove nothing, `.old` neither.
        await fs.remove(tmp).catch(() => undefined);
        console.warn('Back-up: na een fout bij de naam is het bestand niet te lezen', failure);
        throw new AutoBackupError('write', 'unread');
      } else if (held === 'different') {
        // The name was free or its own file was set aside, so this is a half copy of this attempt.
        sawHalf = true;
        await fs.remove(name).catch(() => undefined);
      }
      // The temporary file is gone, so there is nothing left to rename.
      if (!done && !(await fs.exists(tmp).catch(() => true))) break;
    }
  }
  await fs.remove(tmp).catch(() => undefined);
  if (!done) {
    if (unwanted()) await giveUp();
    if (moved) await fs.rename(old, name).catch(() => undefined);
    if (moved || sawHalf) throw asBackupError(failure, 'rename');
    console.warn('Back-up: de naam lukte niet, het volgende volgnummer', failure);
    throw new NameTakenError(name);
  }
  // The old file goes only once the new one is checked; otherwise a broken new file can cost a good backup.
  return {
    proven,
    keep: async () => {
      if (moved) await fs.remove(old).catch(() => undefined);
    },
    undo: async () => {
      await fs.remove(name).catch(() => undefined);
      // What stands under the name now was read and is broken, or is gone. So the old file always comes back, also when
      // removing failed: the rename removes the target itself.
      if (moved) await fs.rename(old, name).catch(() => undefined);
    },
  };
}

function androidFolder(): AppBackupFolder {
  let plugin: Promise<FilesystemModule> | undefined;
  const load = () => (plugin ??= import('@capacitor/filesystem'));
  const path = (name: string) => `${APP_BACKUP_DIR}/${name}`;
  const state = (s: { publicStorage?: string }) => s.publicStorage;
  let install: Promise<string> | undefined;

  // The plugin's text for a file that is not there is "... does not exist." (FilesystemErrors.doesNotExist).
  const missing = (err: unknown) => err instanceof Error && err.message.toLowerCase().includes('does not exist');

  // Only "does not exist" counts as free, because the plugin removes the target when it renames. A look that fails is
  // tried once more after a short pause; otherwise a backup in an empty folder gets a number.
  const exists = async (name: string) => {
    const fs = await load();
    for (let look = 0; ; look++) {
      try {
        await fs.Filesystem.stat({ path: path(name), directory: fs.Directory.Documents });
        return true;
      } catch (err) {
        if (missing(err)) return false;
        if (look > 0) return true;
        await pause(STAT_PAUSE_MS);
      }
    }
  };

  // Writes in the app's own cache and copies that to the folder. After a write straight into Documents the plugin asks
  // Android to index that file, and the rename right after it can probably overtake that: on some phones the
  // index kept the temporary name of two whole files that the app could not read back. A copy does not ask for
  // that. False when it did not work; then the file is written straight into the folder.
  const stage = async (fs: FilesystemModule, name: string, data: string): Promise<boolean> => {
    const { Filesystem, Directory, Encoding } = fs;
    try {
      await Filesystem.writeFile({ path: name, data, directory: Directory.Cache, encoding: Encoding.UTF8 });
      // An existing folder gives an error, and a missing one shows in the copy.
      await Filesystem.mkdir({ path: APP_BACKUP_DIR, directory: Directory.Documents, recursive: true }).catch(() => undefined);
      await Filesystem.copy({ from: name, to: path(name), directory: Directory.Cache, toDirectory: Directory.Documents });
      return true;
    } catch (err) {
      console.warn('Back-up: kopiëren naar de map mislukte, rechtstreeks schrijven', err);
      return false;
    } finally {
      await Filesystem.deleteFile({ path: name, directory: Directory.Cache }).catch(() => undefined);
    }
  };

  return {
    platform: 'app',
    async access() {
      try {
        const { Filesystem } = await load();
        const s = state(await Filesystem.checkPermissions());
        // Android 10 and older, never asked: the card on Vandaag offers the tap, not an amber line.
        if (s === 'granted') return 'ready';
        return s === 'prompt' || s === 'prompt-with-rationale' ? 'needs-tap' : 'denied';
      } catch {
        return 'denied';
      }
    },
    async where() {
      return { kind: 'folder', label: APP_BACKUP_LABEL };
    },
    exists,
    async write(name, text, attemptId, opts) {
      const fs = await load().catch(() => {
        throw new AutoBackupError('folder');
      });
      const dir = fs.Directory.Documents;
      return writeThroughTemp({
        exists,
        writeFile: async (n, data) => {
          if (await stage(fs, n, data)) return;
          await fs.Filesystem.writeFile({ path: path(n), data, directory: dir, encoding: fs.Encoding.UTF8, recursive: true });
        },
        rename: async (from, to) => {
          await fs.Filesystem.rename({ from: path(from), to: path(to), directory: dir, toDirectory: dir });
        },
        remove: async (n) => {
          await fs.Filesystem.deleteFile({ path: path(n), directory: dir });
        },
        holds: async (n, expected): Promise<Held> => {
          try {
            const read = await fs.Filesystem.readFile({ path: path(n), directory: dir, encoding: fs.Encoding.UTF8 });
            return (typeof read.data === 'string' ? read.data : await read.data.text()) === expected ? 'same' : 'different';
          } catch (err) {
            return missing(err) ? 'absent' : 'unknown';
          }
        },
      }, name, text, attemptId, opts);
    },
    async verify(name, bytes): Promise<Verified> {
      const fs = await load();
      const dir = fs.Directory.Documents;
      let text: string;
      try {
        const info = await fs.Filesystem.stat({ path: path(name), directory: dir });
        if (info.size !== bytes) return 'broken';
        const read = await fs.Filesystem.readFile({ path: path(name), directory: dir, encoding: fs.Encoding.UTF8 });
        text = typeof read.data === 'string' ? read.data : await read.data.text();
      } catch {
        // Looking or reading failed, which says nothing about the file.
        return 'unknown';
      }
      try {
        const parsed = JSON.parse(text) as { backupSchemaVersion?: unknown };
        return typeof parsed.backupSchemaVersion === 'number' ? 'ok' : 'broken';
      } catch {
        return 'broken';
      }
    },
    async tidy(name) {
      const fs = await load();
      const dir = fs.Directory.Documents;
      const listed = await fs.Filesystem.readdir({ path: APP_BACKUP_DIR, directory: dir });
      for (const file of listed.files) {
        if (!isAttemptRest(file.name, name)) continue;
        await fs.Filesystem.deleteFile({ path: path(file.name), directory: dir }).catch(() => undefined);
      }
      // What `stage` left when the app was closed halfway, of any name: the cache is the app's own.
      const cached = await fs.Filesystem.readdir({ path: '', directory: fs.Directory.Cache });
      for (const file of cached.files) {
        if (!isStagedRest(file.name, Date.now())) continue;
        await fs.Filesystem.deleteFile({ path: file.name, directory: fs.Directory.Cache }).catch(() => undefined);
      }
    },
    async remove(name) {
      const fs = await load();
      await fs.Filesystem.deleteFile({ path: path(name), directory: fs.Directory.Documents });
    },
    installId() {
      install ??= (async () => {
        const fs = await load();
        try {
          const read = await fs.Filesystem.readFile({ path: INSTALL_FILE, directory: fs.Directory.Data, encoding: fs.Encoding.UTF8 });
          const id = typeof read.data === 'string' ? read.data.trim() : '';
          if (id) return id;
        } catch (err) {
          // A new id only when the file is not there; a read error never writes over it.
          if (!missing(err)) throw err;
        }
        const id = crypto.randomUUID();
        await fs.Filesystem.writeFile({ path: INSTALL_FILE, data: id, directory: fs.Directory.Data, encoding: fs.Encoding.UTF8 });
        return id;
      })();
      install.catch(() => {
        install = undefined;
      });
      return install;
    },
    async requestAccess() {
      try {
        const { Filesystem } = await load();
        return state(await Filesystem.requestPermissions()) === 'granted';
      } catch {
        return false;
      }
    },
  };
}

let current: AppBackupFolder | null | undefined;

/** Null in the browser. */
export function appBackupFolder(): AppBackupFolder | null {
  if (current === undefined) current = Capacitor.getPlatform() === 'android' ? androidFolder() : null;
  return current;
}
