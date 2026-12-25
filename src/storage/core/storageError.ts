// An AbortError is usually no broken or blocked storage: a transaction still open when Chrome froze the app is broken
// off to free the storage for another window. Trying again then helps, and the text about a private window would send
// you the wrong way.

import { BOOT_LOCK_BUSY_TEXT } from '../../engine/core/bootWatch';
import { weekText } from '../../text/week';

export const ABORTED_WHILE_SAVING = 'Weggelegd tijdens het opslaan. Probeer het opnieuw.';

function errorName(err: unknown): string {
  return err instanceof DOMException || err instanceof Error ? err.name : '';
}

// While opening: the storage does not open, or a step fails.
export function describeStorageError(err: unknown): string {
  const name = errorName(err);
  if (name === 'BootLockBusy') return BOOT_LOCK_BUSY_TEXT;
  // Another window took the opening over with "Toch openen".
  if (name === 'BootLockStolen') return 'Al geopend in een ander venster.';
  if (name === 'AbortError') return ABORTED_WHILE_SAVING;
  if (name === 'QuotaExceededError') return 'De opslag op deze telefoon is vol. Maak ruimte vrij en open ASCEND opnieuw.';
  if (name === 'VersionError') return 'Deze versie is ouder dan je gegevens. De nieuwste versie wordt gezocht en geïnstalleerd. Tik anders op Bijwerken zodra die knop verschijnt.';
  return 'Opslaan op deze telefoon lukt niet. Gebruik je een privévenster of is opslag voor deze site geblokkeerd? Open de app dan in een normaal venster.';
}

// The log is written, but a step after it failed. The notice must then never say that nothing was saved.
export const LOG_STORED_FOLLOW_UP_FAILED = 'Je training is opgeslagen. Het bijwerken daarna lukte niet; open ASCEND opnieuw als je hem niet ziet staan.';

export class LogStoredFollowUpFailed extends Error {
  readonly cause: unknown;
  constructor(cause: unknown) {
    super('Het log is geschreven; een stap erna faalde.');
    this.name = 'LogStoredFollowUpFailed';
    this.cause = cause;
  }
}

// The same for a change of the plan.
export class PlanStoredFollowUpFailed extends Error {
  readonly cause: unknown;
  constructor(cause: unknown) {
    super('De planning is geschreven; een stap erna faalde.');
    this.name = 'PlanStoredFollowUpFailed';
    this.cause = cause;
  }
}

// Ticking off with one tap takes longer than the limit, or a second tap comes while the first still runs. There is no
// sheet to put a sentence on, so the notice at the top says it. The log can still land, so it never says "mislukt"
// and never asks to tick again. The words after the first sentence are those of `STILL_RUNNING_HELP`; a test keeps
// them the same.
export const TICK_OFF_STILL_RUNNING = 'Afvinken duurt langer dan verwacht. Kijk in je logboek of hij er staat. Staat hij er niet, sluit de app dan af en open hem opnieuw.';

export class TickOffStillRunning extends Error {
  constructor() {
    super('Afvinken loopt nog na de grens in tijd.');
    this.name = 'TickOffStillRunning';
  }
}

// During use: a save that did not work.
export function describeWriteError(err: unknown): string {
  const name = errorName(err);
  // A screen that is gone already made its own sentence; it is shown as it is.
  if (name === 'ShownSaveNote') return (err as Error).message;
  if (name === 'LogStoredFollowUpFailed') return LOG_STORED_FOLLOW_UP_FAILED;
  if (name === 'PlanStoredFollowUpFailed') return weekText.planStored;
  if (name === 'TickOffStillRunning') return TICK_OFF_STILL_RUNNING;
  if (name === 'QuotaExceededError') return 'Opslaan lukt niet: de opslag op deze telefoon is vol. Maak een back-up en ruim ruimte op.';
  if (name === 'AbortError') return ABORTED_WHILE_SAVING;
  return 'Opslaan is niet gelukt. Probeer het opnieuw; lukt het niet, maak dan een back-up via Instellingen, De app.';
}
