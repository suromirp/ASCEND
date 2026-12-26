// Texts for the button that shares a proposed loop. Pure. ASCEND sends nothing itself: the phone
// shows its list of apps and the user picks one, so the button names no app.

import { watchText } from '../../text/watch';
import type { WatchBrand } from '../integrations/watchBrand';

export const GPX_MIME = 'application/gpx+xml';

// Title of the Android chooser and the share sheet.
export const SEND_TITLE = 'Route openen met';
// What happens after a tap, and which app puts it on a Garmin.
export const SEND_HINT = 'Tik op Route delen, kies Garmin Connect in de lijst met apps en sla de route op als koers.';
// Where sharing is not possible: open the file.
export const SAVE_HINT = 'Open het bestand met Garmin Connect en sla de lus op als koers.';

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
      return { text: 'De lijst met apps is geopend. Voor je horloge kies je Garmin Connect; staat die er niet bij, download dan het GPX-bestand.', warn: false };
    case 'shared':
      return { text: 'Gedeeld. Koos je Garmin Connect, sla de lus daar dan op als koers.', warn: false };
    case 'cancelled':
      return { text: 'Niets gedeeld.', warn: false };
    case 'unavailable':
      return { text: 'Delen kan hier niet. Kies GPX downloaden.', warn: true };
    case 'failed':
      if (outcome.step === 'file') return { text: 'Het bestand klaarzetten lukte niet. Probeer het nog eens.', warn: true };
      if (outcome.step === 'slow') return { text: 'Het duurde te lang. Probeer het nog eens of kies GPX downloaden.', warn: true };
      return { text: 'Het venster openen lukte niet. Kies GPX downloaden.', warn: true };
  }
}

// From Garmin Connect to the watch. Names in Garmin Connect can differ by version, so this says
// what you do rather than every button.
export const WATCH_STEPS_TITLE = 'Zo komt hij op je horloge';
export const WATCH_STEPS: string[] = [
  'Sla de lus in Garmin Connect op als koers. Dat vraagt internet.',
  'Stuur de koers in Garmin Connect naar je horloge en synchroniseer.',
  'Op je horloge: kies Hardlopen, dan Navigatie, Koersen.',
];

// What a saved file returns (storage/route/routeFile.ts): in a folder, downloaded, or not.
export type RouteFileLine = { ok: true; where: 'download' | 'folder'; name: string; label?: string } | { ok: false };

// The one line under the two buttons: before a tap what you do, after it the outcome in the same
// place.
export function routeActionLine(hasSender: boolean, done?: { send: RouteSendOutcome } | { file: RouteFileLine }, brand?: WatchBrand): SendLine {
  if (!done) return { text: hasSender ? SEND_HINT : SAVE_HINT, warn: false };
  if ('send' in done) return sendLine(done.send, brand);
  if (!done.file.ok) return { text: 'Opslaan lukte niet. Probeer het nog eens.', warn: true };
  const saved = done.file.where === 'folder' ? `Opgeslagen als ${done.file.name} in ${done.file.label}.` : `Gedownload als ${done.file.name}.`;
  return { text: `${saved} ${SAVE_HINT}`, warn: false };
}

/**
 * The steps behind the i. Step 1 says how the file gets into Garmin Connect, so the explanation
 * appears once.
 */
export function watchSteps(hasSender: boolean): string[] {
  return [`${hasSender ? SEND_HINT : SAVE_HINT} Dat vraagt internet.`, ...WATCH_STEPS.slice(1)];
}
