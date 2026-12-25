// Offers a loop to your watch app: ASCEND sends nothing itself, the GPX goes to the phone's
// share sheet. A time limit per step, always an outcome, never throws. The file is that of the
// GPX download, without time, place name or your name.

import { fileSender, type FileSender } from '../../integrations/fileSender';
import { gpxFileName } from '../../engine/route/gpx';
import { GPX_MIME, SEND_TITLE, type RouteSendOutcome } from '../../engine/route/routeSend';
import { AutoBackupError, NameTakenError } from '../../engine/integrations/autoBackup';
import type { RouteStyle } from '../../models/route';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

// In the app: preparing the file and opening the chooser; slower counts as failed.
export const APP_LIMIT_MS = 15_000;
// In the browser the promise stays open while the share sheet is open; after this limit the
// button is free again, without an error.
export const BROWSER_LIMIT_MS = 60_000;

const PROBE = { name: gpxFileName('adventure', '2026-01-01'), mimeType: GPX_MIME };

// The way on this device, or null: then only GPX download shows.
export function routeSender(): FileSender | null {
  try {
    return fileSender(PROBE);
  } catch {
    return null;
  }
}

export async function sendRouteGpx(text: string, style: RouteStyle, date: string, sender: FileSender | null = routeSender()): Promise<RouteSendOutcome> {
  if (!sender) return { kind: 'unavailable' };
  const app = sender.platform === 'app';
  // After the limit no chooser opens in the app any more.
  const stop = new AbortController();
  try {
    const result = await withTimeout(sender.send(gpxFileName(style, date), text, GPX_MIME, SEND_TITLE, stop.signal), app ? APP_LIMIT_MS : BROWSER_LIMIT_MS);
    return { kind: result };
  } catch (err) {
    if (err instanceof TimeoutError) {
      stop.abort();
      return app ? { kind: 'failed', step: 'slow' } : { kind: 'waiting' };
    }
    // Writing failed, also halfway: nothing was offered.
    if (err instanceof AutoBackupError || err instanceof NameTakenError) return { kind: 'failed', step: 'file' };
    return { kind: 'failed', step: 'open' };
  }
}
