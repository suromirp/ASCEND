// Saves the GPX file of a loop: a download in the browser, the share sheet on an iPhone, Documenten/ASCEND
// in the Android app, where downloads do not exist. An existing file is never replaced; the name gets a
// number. Time limit, never throws.

import { appBackupFolder, APP_BACKUP_LABEL, newAttemptId, type AppBackupFolder } from '../../integrations/backupFolder';
import { NameTakenError } from '../../engine/integrations/autoBackup';
import { gpxFileName } from '../../engine/route/gpx';
import { GPX_MIME, type RouteFileLine } from '../../engine/route/routeSend';
import { browserSender } from '../../integrations/fileSender';
import type { RouteStyle } from '../../models/route';
import { isAppleMobile } from '../../utils/applePhone';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { BROWSER_LIMIT_MS } from './routeSend';

const SAVE_LIMIT_MS = 15_000;
const MAX_NAMES = 20;
// Safari reads the address after the click returns; revoking at once can leave nothing to save.
const REVOKE_AFTER_MS = 60_000;

export type RouteFileResult = RouteFileLine;

async function toFolder(folder: AppBackupFolder, text: string, style: RouteStyle, date: string): Promise<RouteFileResult> {
  if ((await folder.access()) !== 'ready' && !(await folder.requestAccess())) return { ok: false };
  const attemptId = newAttemptId();
  for (let n = 1; n <= MAX_NAMES; n++) {
    const name = gpxFileName(style, date, n);
    if (await folder.exists(name)) continue;
    try {
      await folder.write(name, text, attemptId, { neverReplace: true });
    } catch (err) {
      if (err instanceof NameTakenError) continue;
      return { ok: false };
    }
    return { ok: true, where: 'folder', name, label: APP_BACKUP_LABEL };
  }
  return { ok: false };
}

function toDownload(text: string, name: string): RouteFileResult {
  const url = URL.createObjectURL(new Blob([text], { type: GPX_MIME }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
  return { ok: true, where: 'download', name };
}

// A home screen app on an iPhone can hang on a download link or save nothing, so there the share sheet comes first; it
// has "Bewaar in Bestanden". The sheet needs the tap: no await before it. The file goes alone, without a title, as the
// back-up does.
async function toShareSheet(text: string, name: string): Promise<RouteFileResult> {
  const sender = browserSender(navigator, { name, mimeType: GPX_MIME });
  if (sender) {
    try {
      const result = await withTimeout(sender.send(name, text, GPX_MIME, ''), BROWSER_LIMIT_MS);
      return result === 'cancelled' ? { ok: false, sheet: 'closed' } : { ok: true, where: 'shared', name };
    } catch (err) {
      if (err instanceof TimeoutError) return { ok: false, sheet: 'open' };
      // The tap was too long ago: a new tap works, a download would not start either.
      const name = (err as { name?: unknown } | null)?.name;
      if (name === 'NotAllowedError') return { ok: false };
      // An earlier sheet is still pending; that is no reason to download.
      if (name === 'InvalidStateError') return { ok: false, sheet: 'open' };
    }
  }
  toDownload(text, name);
  return { ok: true, where: 'files', name };
}

export async function saveRouteGpx(text: string, style: RouteStyle, date: string, folder: AppBackupFolder | null = appBackupFolder()): Promise<RouteFileResult> {
  try {
    if (folder) return await withTimeout(toFolder(folder, text, style, date), SAVE_LIMIT_MS);
    const name = gpxFileName(style, date);
    return isAppleMobile() ? await toShareSheet(text, name) : toDownload(text, name);
  } catch {
    return { ok: false };
  }
}
