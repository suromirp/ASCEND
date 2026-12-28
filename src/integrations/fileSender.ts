// Offers a file to another app, without a key, an account or a network; the user picks the app. In the Android app the
// file goes into the app's cache folder and FileOpenPlugin.java shows Android's chooser, because the Android webview
// cannot share from the browser. In the browser it is the share sheet, only when that takes this file. Otherwise null,
// and the caller falls back on saving. Throws on an error; closing the chooser is no error ('cancelled').

import { Capacitor, registerPlugin } from '@capacitor/core';
import { newAttemptId, writeThroughTemp, type TempFs } from './backupFolder';

/**
 * 'offered': the chooser was open, and what the user picked is unknown. 'shared': the browser reports that it was
 * shared. 'cancelled': the chooser was closed.
 */
export type SendResult = 'offered' | 'shared' | 'cancelled';

export interface FileSender {
  platform: 'app' | 'browser';
  /** `signal` is the limit of the caller: once it is over, no chooser opens any more. */
  send(name: string, text: string, mimeType: string, title: string, signal?: AbortSignal): Promise<SendResult>;
}

const SHARE_DIR = 'delen';

// The caller does not wait any more (time limit), so nothing was offered.
class SendStoppedError extends Error {
  constructor() {
    super('Aanbieden gestopt');
    this.name = 'SendStoppedError';
  }
}

export interface CacheShare {
  fs: TempFs;
  /** Removes earlier files from the folder, so that there is never more than one. */
  clear(): Promise<void>;
  open(name: string, mimeType: string, title: string): Promise<void>;
}

/**
 * A temporary file first and then a rename (writeThroughTemp), so that half a file is never offered. When writing
 * fails, the chooser does not open.
 */
export function cacheSender(share: CacheShare): FileSender {
  return {
    platform: 'app',
    async send(name, text, mimeType, title, signal) {
      await share.clear().catch(() => undefined);
      const attemptId = newAttemptId();
      await writeThroughTemp(share.fs, name, text, attemptId);
      // A time limit also stops what comes after it: the chooser does not open late.
      if (signal?.aborted) throw new SendStoppedError();
      await share.open(name, mimeType, title);
      return 'offered';
    },
  };
}

interface FileOpenPlugin {
  open(options: { path: string; mimeType: string; title: string }): Promise<void>;
}

// Registered once for the whole app; a second time gives a warning from Capacitor.
let opener: FileOpenPlugin | undefined;

function androidSender(): FileSender {
  const load = () => import('@capacitor/filesystem');
  const path = (name: string) => `${SHARE_DIR}/${name}`;
  return cacheSender({
    fs: {
      async exists(name) {
        const fs = await load();
        try {
          await fs.Filesystem.stat({ path: path(name), directory: fs.Directory.Cache });
          return true;
        } catch {
          return false;
        }
      },
      async writeFile(name, data) {
        const fs = await load();
        await fs.Filesystem.writeFile({ path: path(name), data, directory: fs.Directory.Cache, encoding: fs.Encoding.UTF8, recursive: true });
      },
      async rename(from, to) {
        const fs = await load();
        await fs.Filesystem.rename({ from: path(from), to: path(to), directory: fs.Directory.Cache, toDirectory: fs.Directory.Cache });
      },
      async remove(name) {
        const fs = await load();
        await fs.Filesystem.deleteFile({ path: path(name), directory: fs.Directory.Cache });
      },
    },
    async clear() {
      const fs = await load();
      await fs.Filesystem.rmdir({ path: SHARE_DIR, directory: fs.Directory.Cache, recursive: true });
    },
    async open(name, mimeType, title) {
      opener ??= registerPlugin<FileOpenPlugin>('FileOpen');
      await opener.open({ path: path(name), mimeType, title });
    },
  });
}

interface ShareNavigator { share?: (data: { files: File[]; title?: string }) => Promise<void>; canShare?: (data: { files: File[] }) => boolean }

/** Chrome refuses a type it does not know; then there is no way and the download stays. */
export function browserSender(nav: ShareNavigator | undefined, probe: { name: string; mimeType: string }): FileSender | null {
  if (!nav || typeof nav.share !== 'function' || typeof nav.canShare !== 'function' || typeof File === 'undefined') return null;
  try {
    if (!nav.canShare({ files: [new File(['x'], probe.name, { type: probe.mimeType })] })) return null;
  } catch {
    return null;
  }
  const share = nav.share.bind(nav);
  return {
    platform: 'browser',
    async send(name, text, mimeType, title) {
      try {
        await share({ files: [new File([text], name, { type: mimeType })], ...(title ? { title } : {}) });
        return 'shared';
      } catch (err) {
        // Closing the share sheet is no error.
        if (typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'AbortError') return 'cancelled';
        throw err;
      }
    },
  };
}

/** Null when this device has no way for this kind of file. */
export function fileSender(probe: { name: string; mimeType: string }): FileSender | null {
  if (Capacitor.isNativePlatform()) return Capacitor.isPluginAvailable('FileOpen') ? androidSender() : null;
  return browserSender(typeof navigator === 'undefined' ? undefined : (navigator as ShareNavigator), probe);
}
