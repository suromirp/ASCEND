// The browser's way to save and open a backup. Chromium has the File System Access API, so a backup can go straight
// into a folder the user picked once. Firefox and iOS Safari do not have it: there it is a download link and a file
// input, and on an iPhone first the share sheet. Only this file knows the difference; other code calls the BackupFileAdapter interface.

import { MetaRepo } from '../core/database';
import type { BackupFileAdapter, PickedBackupFile, SaveOptions, SaveResult } from './backupTypes';
import { AutoBackupError } from '../../engine/integrations/autoBackup';
import { APP_BACKUP_LABEL, appBackupFolder, type AutoBackupTarget } from '../../integrations/backupFolder';
import { saveManualBackup } from './manualBackup';
import { isAppleMobile } from '../../utils/applePhone';

const DIRECTORY_HANDLE_KEY = 'backupDirectoryHandle';
const INSTALL_ID_KEY = 'autoBackupInstallId';

// The part of the File System Access API used here. Not from the global DOM types, because whether those exist depends
// on the TypeScript version.
interface FSFileHandleLike {
  createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }>;
  getFile(): Promise<File>;
}

interface FSDirectoryHandleLike {
  name?: string;
  removeEntry?(name: string): Promise<void>;
  queryPermission?(opts: { mode: 'readwrite' }): Promise<string>;
  requestPermission?(opts: { mode: 'readwrite' }): Promise<string>;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<FSFileHandleLike>;
}

type FSWindow = Window & {
  showSaveFilePicker(opts: unknown): Promise<FSFileHandleLike>;
  showOpenFilePicker(opts: unknown): Promise<FSFileHandleLike[]>;
  showDirectoryPicker(opts: unknown): Promise<FSDirectoryHandleLike>;
};

function hasFileSystemAccess(): boolean {
  return typeof window !== 'undefined' && 'showSaveFilePicker' in window && 'showDirectoryPicker' in window;
}

function fsWindow(): FSWindow {
  return window as unknown as FSWindow;
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

async function getStoredDirectoryHandle(): Promise<FSDirectoryHandleLike | undefined> {
  return MetaRepo.get<FSDirectoryHandleLike>(DIRECTORY_HANDLE_KEY);
}

async function ensureReadWritePermission(handle: FSDirectoryHandleLike): Promise<boolean> {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  const opts = { mode: 'readwrite' as const };
  if ((await handle.queryPermission(opts)) === 'granted') return true;
  return (await handle.requestPermission(opts)) === 'granted';
}

async function saveViaFileSystemAccess(data: Blob, suggestedName: string): Promise<SaveResult> {
  const dirHandle = await getStoredDirectoryHandle();
  if (dirHandle && (await ensureReadWritePermission(dirHandle))) {
    try {
      const fileHandle = await dirHandle.getFileHandle(suggestedName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(data);
      await writable.close();
      return { success: true, savedTo: suggestedName, folder: dirHandle.name ?? 'je vaste map' };
    } catch {
      // The remembered folder can be moved, deleted or revoked: fall through to a one-off file picker instead of
      // failing.
    }
  }

  try {
    const handle = await fsWindow().showSaveFilePicker({
      suggestedName,
      types: [{ description: 'ASCEND back-up', accept: { 'application/json': ['.json'] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(data);
    await writable.close();
    return { success: true, savedTo: suggestedName };
  } catch (err) {
    if (isAbort(err)) return { success: false };
    throw err;
  }
}

const REVOKE_AFTER_MS = 60_000;

function saveViaDownload(data: Blob, suggestedName: string): SaveResult {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari reads the address after the click returns; revoking at once can leave nothing to save.
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
  return { success: true, viaDownload: true };
}

// The share sheet of an iPhone has "Bewaar in Bestanden". Undefined means: take the download. It needs the tap that
// started this, and Safari refuses (NotAllowedError) when preparing the file took too long; with the file ready, a second
// tap is in time.
async function saveViaShare(data: Blob, suggestedName: string, options?: SaveOptions): Promise<SaveResult | undefined> {
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return undefined;
  const files = [new File([data], suggestedName, { type: 'application/json' })];
  if (!navigator.canShare({ files })) return undefined;
  options?.onAwaitingUser?.();
  try {
    await navigator.share({ files });
    return { success: true, shared: true };
  } catch (err) {
    if (isAbort(err) || options?.stillWanted?.() === false) return { success: false };
    if (options?.canAskTap && err instanceof DOMException && err.name === 'NotAllowedError') return { success: false, needsTap: true };
    console.warn('Delen lukte niet, de back-up wordt gedownload', err);
    return undefined;
  }
}

function pickViaInput(): Promise<PickedBackupFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.className = 'hidden';
    input.onchange = () => {
      const file = input.files?.[0];
      input.remove();
      resolve(file ? { name: file.name, readText: () => file.text() } : null);
    };
    // Closing the picker without a file gives only this event.
    input.oncancel = () => {
      input.remove();
      resolve(null);
    };
    document.body.appendChild(input);
    input.click();
  });
}

export const webBackupFileAdapter: BackupFileAdapter = {
  async saveBackup(data, suggestedName, options) {
    // In the webview of the Android app a download link does nothing, so the file is written to the app folder
    // (storage/integrations/manualBackup.ts). A failure is thrown, never swallowed.
    const folder = appBackupFolder();
    if (folder) {
      const { name, logIds } = await saveManualBackup(folder, await data.text(), options);
      return { success: true, savedTo: name, folder: APP_BACKUP_LABEL, logIds };
    }
    if (hasFileSystemAccess()) return saveViaFileSystemAccess(data, suggestedName);
    if (!isAppleMobile()) return saveViaDownload(data, suggestedName);
    return (await saveViaShare(data, suggestedName, options)) ?? { ...saveViaDownload(data, suggestedName), inFiles: true };
  },

  async pickBackupFile() {
    if (hasFileSystemAccess()) {
      try {
        const [handle] = await fsWindow().showOpenFilePicker({
          types: [{ description: 'ASCEND back-up', accept: { 'application/json': ['.json'] } }],
        });
        if (!handle) return null;
        const file = await handle.getFile();
        return { name: file.name, readText: () => file.text() };
      } catch (err) {
        if (isAbort(err)) return null;
        throw err;
      }
    }
    return pickViaInput();
  },

  supportsPreferredDirectory() {
    return hasFileSystemAccess();
  },

  async choosePreferredDirectory() {
    if (!hasFileSystemAccess()) return false;
    try {
      const handle = await fsWindow().showDirectoryPicker({ mode: 'readwrite' });
      await MetaRepo.set(DIRECTORY_HANDLE_KEY, handle);
      return true;
    } catch (err) {
      if (!isAbort(err)) throw err;
      return false;
    }
  },

  async hasPreferredDirectory() {
    return (await getStoredDirectoryHandle()) !== undefined;
  },
};

// The automatic backup in the browser. A browser may not save a file by itself without a tap, so ASCEND writes only
// when the fixed folder is chosen and still open without a question (queryPermission 'granted'). It never asks for
// permission here: that takes a tap, which "Back-up maken" on the card of Vandaag gives.

function domReason(err: unknown): 'folder' | 'permission' | 'write' {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotFoundError' || name === 'InvalidStateError') return 'folder';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'permission';
  return 'write';
}

export const webFolderTarget: AutoBackupTarget = {
  platform: 'browser',
  async access() {
    if (!hasFileSystemAccess()) return 'needs-tap';
    const handle = await getStoredDirectoryHandle().catch(() => undefined);
    if (!handle) return 'needs-tap';
    if (!handle.queryPermission) return 'ready';
    try {
      const state = await handle.queryPermission({ mode: 'readwrite' });
      return state === 'granted' ? 'ready' : state === 'denied' ? 'denied' : 'needs-tap';
    } catch {
      return 'needs-tap';
    }
  },
  async where() {
    const handle = await getStoredDirectoryHandle().catch(() => undefined);
    return { kind: 'folder', label: handle?.name ?? 'je vaste map' };
  },
  async write(name, text, _attemptId, opts) {
    const handle = await getStoredDirectoryHandle().catch(() => undefined);
    if (!handle) throw new AutoBackupError('folder');
    try {
      const file = await handle.getFileHandle(name, { create: true });
      const writable = await file.createWritable();
      await writable.write(new Blob([text], { type: 'application/json' }));
      // The file gets the new text only at close. When this attempt no longer counts (time limit), abort: a late answer
      // must never overwrite a newer backup.
      if (opts?.stillWanted && !opts.stillWanted()) {
        await writable.abort?.().catch(() => undefined);
        throw new AutoBackupError('write');
      }
      await writable.close();
    } catch (err) {
      if (err instanceof AutoBackupError) throw err;
      throw new AutoBackupError(domReason(err));
    }
  },
  async exists(name) {
    const handle = await getStoredDirectoryHandle().catch(() => undefined);
    if (!handle) return false;
    try {
      await handle.getFileHandle(name);
      return true;
    } catch (err) {
      // Only "not found" is free. Any other error counts as taken, because writing replaces the file.
      return !(err instanceof DOMException && err.name === 'NotFoundError');
    }
  },
  async verify(name, bytes) {
    const handle = await getStoredDirectoryHandle().catch(() => undefined);
    if (!handle) return 'unknown';
    try {
      return (await (await handle.getFileHandle(name)).getFile()).size === bytes ? 'ok' : 'broken';
    } catch {
      // Reading failed, which says nothing about the file, so it stays.
      return 'unknown';
    }
  },
  async remove(name) {
    const handle = await getStoredDirectoryHandle();
    await handle?.removeEntry?.(name);
  },
  // In the browser the storage does not travel along with Android's backup, so one id per storage is enough.
  async installId() {
    const known = await MetaRepo.get<string>(INSTALL_ID_KEY).catch(() => undefined);
    if (typeof known === 'string' && known) return known;
    const id = crypto.randomUUID();
    await MetaRepo.set(INSTALL_ID_KEY, id);
    return id;
  },
};
