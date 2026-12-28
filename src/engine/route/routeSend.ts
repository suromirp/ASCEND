// Texts for the button that shares a proposed loop. Pure. ASCEND sends nothing itself: the phone
// shows its list of apps and the user picks one, so the button names no app.

import { phoneText } from '../../text/phone';
import { routeWayText } from '../../text/routeWay';
import { watchText } from '../../text/watch';
import type { WatchBrand } from '../integrations/watchBrand';

export const GPX_MIME = 'application/gpx+xml';

// Title of the Android chooser and the share sheet.
export const SEND_TITLE = routeWayText.send.title;
// What happens after a tap, and which app puts it on a Garmin.
export const SEND_HINT = routeWayText.send.hint;
// Where sharing is not possible: open the file.
export const SAVE_HINT = routeWayText.send.saveHint;

export type RouteSendOutcome =
  // The sheet was open; ASCEND does not know what was chosen.
  | { kind: 'offered' }
  | { kind: 'shared' }
  // Dismissed: not an error.
  | { kind: 'cancelled' }
  // The sheet stayed open beyond the limit; the button is free again.
  | { kind: 'waiting' }
  // No way to offer on this device (any more): the download remains.
  | { kind: 'unavailable' }
  // 'file': preparing failed, nothing offered. 'slow': preparing or opening took longer than the
  // limit; no sheet opens after that.
  | { kind: 'failed'; step: 'file' | 'open' | 'slow' };

export interface SendLine {
  text: string;
  warn: boolean;
}

// The visible outcome of the tap. A dismissed sheet is not an error.
export function sendLine(outcome: RouteSendOutcome, brand: WatchBrand = 'garmin'): SendLine {
  if (brand !== 'garmin' && (outcome.kind === 'offered' || outcome.kind === 'waiting')) return { text: watchText.route.offered, warn: false };
  if (brand !== 'garmin' && outcome.kind === 'shared') return { text: watchText.route.shared, warn: false };
  switch (outcome.kind) {
    case 'offered':
    case 'waiting':
      return { text: routeWayText.send.offered, warn: false };
    case 'shared':
      return { text: routeWayText.send.shared, warn: false };
    case 'cancelled':
      return { text: routeWayText.send.cancelled, warn: false };
    case 'unavailable':
      return { text: routeWayText.send.unavailable, warn: true };
    case 'failed':
      if (outcome.step === 'file') return { text: routeWayText.send.fileFailed, warn: true };
      if (outcome.step === 'slow') return { text: routeWayText.send.slow, warn: true };
      return { text: routeWayText.send.openFailed, warn: true };
  }
}

// From Garmin Connect to the watch. Names in Garmin Connect can differ by version, so this says
// what you do rather than every button.
export const WATCH_STEPS_TITLE = routeWayText.send.stepsTitle;
export const WATCH_STEPS: string[] = [
  routeWayText.send.stepSave,
  routeWayText.send.stepSync,
  routeWayText.send.stepWatch,
];

// What a saved file returns (storage/route/routeFile.ts): in a folder, downloaded, or not. On an iPhone 'shared'
// through the share sheet, or 'files': downloaded, but only Bestanden can tell whether it arrived. `sheet`: you closed
// the share sheet, or it is still open after the limit; neither is an error.
export type RouteFileLine = { ok: true; where: 'download' | 'folder' | 'shared' | 'files'; name: string; label?: string } | { ok: false; sheet?: 'closed' | 'open' };

type SavedFile = Extract<RouteFileLine, { ok: true }>;
export function savedFileText(file: SavedFile): string {
  if (file.where === 'folder') return routeWayText.send.inFolder(file.name, file.label ?? '');
  if (file.where === 'shared') return routeWayText.send.fileShared;
  const downloaded = routeWayText.send.downloaded(file.name);
  return file.where === 'files' ? phoneText.backupInFiles(downloaded) : downloaded;
}

// The one line under the two buttons: before a tap what you do, after it the outcome in the same
// place.
export function routeActionLine(hasSender: boolean, done?: { send: RouteSendOutcome } | { file: RouteFileLine }, brand?: WatchBrand): SendLine {
  if (!done) return { text: hasSender ? SEND_HINT : SAVE_HINT, warn: false };
  if ('send' in done) return sendLine(done.send, brand);
  if (!done.file.ok) {
    if (done.file.sheet === 'closed') return { text: routeWayText.send.cancelled, warn: false };
    return done.file.sheet === 'open' ? { text: routeWayText.send.fileOpen, warn: false } : { text: routeWayText.send.saveLost, warn: true };
  }
  return { text: `${savedFileText(done.file)} ${SAVE_HINT}`, warn: false };
}

/**
 * The steps behind the i. Step 1 says how the file gets into Garmin Connect, so the explanation
 * appears once.
 */
export function watchSteps(hasSender: boolean): string[] {
  return [`${hasSender ? SEND_HINT : SAVE_HINT} ${routeWayText.send.needsNet}`, ...WATCH_STEPS.slice(1)];
}
