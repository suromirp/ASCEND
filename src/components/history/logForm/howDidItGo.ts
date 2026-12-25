// The rules of the "Hoe ging het?" sheet, without React.

import type { SessionLog } from '../../../models/training';
import { FORM_SAVE_NOTE, STILL_WAITED_NOTE, STILL_WAITING_NOTE, type EarlierSaveOutcome } from '../../../state/logSave';

export const HOW_TEXT = {
  title: 'Hoe ging het?',
  // The row to step 2, and the heading of step 2.
  more: 'Afstand, hoogtemeters en notities',
  save: 'Opslaan',
  saving: 'Opslaan…',
  rest: 'Rustdag afvinken',
  restLine: 'Een echte rustdag. Er valt niets in te vullen.',
  confirm: 'Klopt dit?',
  adjust: 'Aanpassen',
  confirmSave: 'Ja, opslaan',
  close: 'Sluiten',
  cancel: 'Annuleren',
  // After the time limit: the save is still going, and you see that.
  slow: FORM_SAVE_NOTE.slow,
  slowLoose: FORM_SAVE_NOTE.slowLoose,
  // An earlier attempt for this training is still going. The same words as finishing in Forge. `waited`: it still goes
  // on after the limit, and Opslaan is on again.
  stillWaiting: STILL_WAITING_NOTE,
  waited: STILL_WAITED_NOTE,
  failed: FORM_SAVE_NOTE.failed,
  // A loose training has no planned training that stops a second log, so look first.
  failedLoose: FORM_SAVE_NOTE.failedLoose,
  already: FORM_SAVE_NOTE.already,
} as const;

// After this the sheet says that it takes long. For a loose training the button stays off until the save is done, so a
// second tap never makes a second log.
export const SAVE_LIMIT_MS = 10_000;

// The sheet then saves nothing: one log per planned training.
export function alreadyLogged(plannedSessionId: string | undefined, logs: readonly Pick<SessionLog, 'plannedSessionId'>[]): boolean {
  return !!plannedSessionId && logs.some((l) => l.plannedSessionId === plannedSessionId);
}

export type FootState = 'already' | 'confirm' | 'save';

export function footState({ alreadyDone, confirmLong }: { alreadyDone: boolean; confirmLong: boolean }): FootState {
  if (alreadyDone) return 'already';
  return confirmLong ? 'confirm' : 'save';
}

// After the time limit the button is on again for a planned training: a second tap makes no second log
// (SessionLogsRepo.add keeps one per planned training) and waits visibly for the first attempt. A loose training lacks
// that key, so there it stays off until the save is done.
export function saveButton({ saving, slow, still, loose, blocked }: { saving: boolean; slow: boolean; still: boolean; loose: boolean; blocked: boolean }): { on: boolean; busyLabel: boolean } {
  const afterSlow = saving && slow && !loose;
  return { on: (!saving || afterSlow) && !blocked && !still, busyLabel: saving && !afterSlow && !still };
}

// `onSlow` runs after `limitMs`; the outcome is always that of the save itself. True means the log is there, even when
// a step after it failed.
export async function saveWithLimit<T extends boolean | 'already'>(save: () => Promise<T>, onSlow: () => void, limitMs = SAVE_LIMIT_MS): Promise<T | false> {
  const timer = setTimeout(onSlow, limitMs);
  try {
    return await save();
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export type SubmitResult = 'saved' | 'already' | 'failed' | 'busy';

// Never two saves at once. 'already' means the log is certainly there, so that is no failure. On a failure the sheet
// stays open with everything you filled in.
export async function submitLog(deps: { busy: { current: boolean }; save: () => Promise<boolean | 'already'>; onSlow: () => void; onSaved: () => void; onAlready?: () => void; onFailed: () => void; limitMs?: number }): Promise<SubmitResult> {
  if (deps.busy.current) return 'busy';
  deps.busy.current = true;
  let result: boolean | 'already';
  try {
    result = await saveWithLimit(deps.save, deps.onSlow, deps.limitMs);
  } finally {
    deps.busy.current = false;
  }
  if (result === true) {
    deps.onSaved();
    return 'saved';
  }
  if (result === 'already' && deps.onAlready) {
    deps.onAlready();
    return 'already';
  }
  deps.onFailed();
  return 'failed';
}

// Only Annuleren clears a draft with something in it, because a tap beside the sheet happens easily. An empty draft
// may always go, and a training that is already done has nothing to keep.
export type CloseWay = 'cancel' | 'backdrop' | 'drag' | 'back' | 'cross' | 'already';

export function clearsDraft(way: CloseWay, filled: boolean): boolean {
  return way === 'cancel' || way === 'already' || !filled;
}

// After waiting for the earlier attempt: the log is there, nothing is there (Opslaan on again), or it is still going
// after the limit (Opslaan on again, look in your logbook).
export function afterEarlierSave(outcome: EarlierSaveOutcome): 'already' | 'failed' | 'waited' {
  return outcome === 'stored' ? 'already' : outcome === 'free' ? 'failed' : 'waited';
}
