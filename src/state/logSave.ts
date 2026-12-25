// Reading the answer of logSession on a screen, with a time limit. One pattern for the old training screen, the
// watch card and the sport question. Decision: 2026-11-14-no-from-logsession.md.

import type { LogSessionInput } from './appDataTypes';
import { LogNotSaved, earlierPlannedWrite, logStoredFor, settleLogOutcome } from './logSession';
import { TimeoutError, withTimeout } from '../utils/withTimeout';
import { TickOffStillRunning } from '../storage/core/storageError';

type LogSessionFn = (input: LogSessionInput, opts?: { onWriteError?: (err: unknown) => void }) => Promise<boolean>;

// saved: written now. already: it was there, nothing written twice. failed: there is no log, all stays as it was.
export type LogSaveResult = 'saved' | 'already' | 'failed';
// slow: the limit passed and saving still runs. It may yet succeed, so discard nothing.
export type LogSaveOutcome = LogSaveResult | 'slow';

const LOG_SAVE_LIMIT_MS = 10_000;

// Which sentence a screen shows while there is no new log (yet).
export type SaveNoteKind = Exclude<LogSaveOutcome, 'saved'>;

// One sentence for "already there" on the watch card, the old training screen and the "Hoe ging het?" sheet.
export const ALREADY_LOGGED_NOTE = 'Deze training staat al als gedaan. Er komt geen tweede log bij.';

// One set of words for every screen that saves a log. Failed starts "Opslaan lukte niet.", slow with "Opslaan
// duurt langer dan verwacht.", then what you can do. The words of "Hoe ging het?" lead.
const FAILED = 'Opslaan lukte niet.';
const SLOW = 'Opslaan duurt langer dan verwacht.';

// A card or sheet where you may tap again after the limit: the watch card and the sport question.
export const LOG_SAVE_NOTE: Record<SaveNoteKind, string> = {
  failed: `${FAILED} Probeer het zo nog eens.`,
  slow: `${SLOW} Kijk zo in je logboek of hij er staat. Zo niet, probeer het nog eens.`,
  already: ALREADY_LOGGED_NOTE,
};

// Tapped again while an earlier attempt for the same still runs. It holds the training or activity until it
// answers, and if it never does, until the app restarts.
export const STILL_RUNNING_HELP = 'Kijk in je logboek of hij er staat. Staat hij er niet, sluit de app dan af en open hem opnieuw.';
export const LOG_STILL_RUNNING_NOTE = `${SLOW} ${STILL_RUNNING_HELP}`;

// Tapped again on a form while an earlier attempt still runs. The same way out in both places: Sluiten, your
// input is kept, and Opslaan comes back once the earlier attempt ends. No advice to close the app: the draft is in
// sessionStorage and would not survive that.
export const STILL_WAITING_NOTE = `${SLOW} Je invulling blijft bewaard; Opslaan gaat weer aan zodra het klaar is.`;
// The earlier attempt did not answer in time (or it is a loose training): Opslaan is on again. A new tap makes no
// second log (SessionLogsRepo.add) and gets a visible outcome of its own. Two lines at 360 px.
export const STILL_WAITED_NOTE = `${SLOW} Niet in je logboek? Probeer het opnieuw; je invulling blijft bewaard.`;

// The longest a form waits for the earlier attempt before Opslaan comes back.
const EARLIER_SAVE_LIMIT_MS = 30_000;

// stored: the log is there (the earlier attempt worked, or another screen was first). free: no log and nothing
// running, saving again is possible. slow: still running after the limit. unknown: a loose training with nothing
// to look up, so check your log. Never throws.
export type EarlierSaveOutcome = 'stored' | 'free' | 'slow' | 'unknown';

export async function waitForEarlierSave(input: Pick<LogSessionInput, 'plannedSessionId' | 'externalId'>, limitMs = EARLIER_SAVE_LIMIT_MS): Promise<EarlierSaveOutcome> {
  if (!input.plannedSessionId && !input.externalId) return 'unknown';
  const earlier = input.plannedSessionId ? earlierPlannedWrite(input.plannedSessionId) : undefined;
  try {
    return await withTimeout((async () => {
      if (earlier) await earlier;
      return (await logStoredFor(input)) ? 'stored' as const : 'free' as const;
    })(), limitMs);
  } catch {
    return 'slow';
  }
}

// A form with your own input. After the limit the button comes back for a planned training and a tap waits for
// the first attempt; a loose training stays off. `failedLoose`: a loose training has no planned training that
// blocks a second log, so look first.
export const FORM_SAVE_NOTE = {
  failed: `${FAILED} Je invulling staat er nog; probeer het opnieuw.`,
  failedLoose: `${FAILED} Kijk eerst in je logboek of hij er toch staat; je invulling staat er nog.`,
  slow: `${SLOW} Je invulling blijft staan.`,
  // A loose training: the button stays off, so the sentence names the way out, close and try again (a second
  // attempt waits for the first). No advice to close the app: the draft in sessionStorage survives reopening the
  // sheet but not closing the app. Two lines at 360 px.
  slowLoose: `${SLOW} Niet in je logboek? Sluit en probeer opnieuw; je invulling blijft bewaard.`,
  already: ALREADY_LOGGED_NOTE,
} as const;

// A screen that shows the outcome itself gets no notice at the top. What that notice knows (storage full, make a
// back-up) is not lost: on a second failed write in a row, the reason follows the screen's own sentence. "In a
// row" counts across screens without a time limit; only a successful save resets it.
let failedInARow = 0;
let lastWriteError: unknown;

type OnWriteError = (err: unknown) => void;

// Only a caller that passes `onWriteError` suppresses the notice at the top, so a screen that forgets it is never
// silent. True: saved. False: it was there. Throws LogNotSaved when there is no log.
export async function settleWithOwnNotice(logSession: LogSessionFn, input: LogSessionInput, onWriteError?: OnWriteError): Promise<boolean> {
  let writeError: unknown;
  const own = onWriteError ? { onWriteError: (err: unknown) => { writeError = err ?? new Error('Opslaan lukte niet.'); } } : undefined;
  try {
    const saved = await settleLogOutcome(await logSession(input, own), input);
    failedInARow = 0;
    lastWriteError = undefined;
    return saved;
  } catch (err) {
    failedInARow += 1;
    lastWriteError = writeError;
    if (writeError !== undefined) onWriteError?.(writeError);
    throw err;
  }
}

// A screen that passes `onWriteError` owns the outcome while in view. If it is gone when the no arrives, the
// error goes to the top after all. `inView` comes from a ref set on unmount. Automatic ticking is deliberately
// silent.
export function reportIfGone(inView: boolean, writeError: unknown, report: OnWriteError): void {
  if (!inView && writeError !== undefined) report(writeError);
}

const BACKUP_TIP = 'Lukt het weer niet, maak dan een back-up via Instellingen, De app.';
const STORAGE_FULL = 'De opslag op deze telefoon is vol. Maak een back-up en ruim ruimte op.';

// The failed sentence: `first` the first time; on a second write error in a row, with the reason appended.
export function failedNote(first: string): string {
  if (failedInARow < 2 || lastWriteError === undefined) return first;
  const full = (lastWriteError as { name?: unknown } | null)?.name === 'QuotaExceededError';
  return `${first} ${full ? STORAGE_FULL : BACKUP_TIP}`;
}

// The sport question saves the log first, then the choice. A failed choice is not a failed save.
export class ChoiceNotSaved extends Error {
  readonly logStored: boolean;
  constructor(logStored: boolean) {
    super('De keuze is niet bewaard.');
    this.name = 'ChoiceNotSaved';
    this.logStored = logStored;
  }
}

export const CHOICE_NOT_SAVED = {
  withLog: 'Je training staat in je logboek. Je keuze is nog niet bewaard; probeer het zo nog eens.',
  alone: 'Je keuze is nog niet bewaard. Probeer het zo nog eens.',
} as const;

// The sentence for what saveLogThenChoice throws. Only a write error is failed (amber). Too slow, or no because
// an earlier attempt runs, gets the slow sentence: the log may still land.
export function thrownSaveNote(err: unknown): { kind: 'slow' | 'failed' | 'choice'; text: string } {
  if (err instanceof ChoiceNotSaved) return { kind: 'choice', text: err.logStored ? CHOICE_NOT_SAVED.withLog : CHOICE_NOT_SAVED.alone };
  if (err instanceof TimeoutError) return { kind: 'slow', text: LOG_SAVE_NOTE.slow };
  if (err instanceof LogNotSaved && lastWriteError === undefined) return { kind: 'slow', text: LOG_STILL_RUNNING_NOTE };
  return { kind: 'failed', text: failedNote(LOG_SAVE_NOTE.failed) };
}

// Tests only: resets the failed-attempts counter.
export function resetFailedNotes(): void {
  failedInARow = 0;
  lastWriteError = undefined;
}

// The "Hoe ging het?" sheet reads yes, already or failed itself and shows its own sentence: no notice at the top,
// same counter. No time limit here (submitLog sets it). "No" counts as already only if the log is really there.
// `onWriteError` receives the error for reportIfGone; without it the error goes to the top.
export async function logOrAlready(logSession: LogSessionFn, input: LogSessionInput, onWriteError?: OnWriteError): Promise<boolean | 'already'> {
  try {
    return (await settleWithOwnNotice(logSession, input, onWriteError)) ? true : 'already';
  } catch {
    return false;
  }
}

// What the old training screen does per outcome. The draft is cleared and the screen closed only when the log is
// there. After the limit the button stays off: a loose training has no key that blocks a second log.
export interface FormAfterSave {
  clearDraft: boolean;
  close: boolean;
  buttonOff: boolean;
  note?: SaveNoteKind;
}

export function formAfterSave(outcome: LogSaveOutcome): FormAfterSave {
  if (outcome === 'saved') return { clearDraft: true, close: true, buttonOff: true };
  if (outcome === 'slow') return { clearDraft: false, close: false, buttonOff: true, note: 'slow' };
  return { clearDraft: false, close: false, buttonOff: false, note: outcome };
}

// Back or Annuleren on the old training screen clears the draft, except while saving: after the limit leaving is
// the only way out, and if the late answer is no your input must still be there.
export function closeClearsDraft(saving: boolean): boolean {
  return !saving;
}

// The sentence at the bottom of the old training screen. `loose`: no planned training that blocks a second log.
// Only failed is amber.
export function formNoteText(note: SaveNoteKind | 'stillRunning' | undefined, loose: boolean): ShownSaveNote | null {
  if (!note) return null;
  if (note === 'failed') return { text: failedNote(loose ? FORM_SAVE_NOTE.failedLoose : FORM_SAVE_NOTE.failed), warn: true };
  if (note === 'slow') return { text: loose ? FORM_SAVE_NOTE.slowLoose : FORM_SAVE_NOTE.slow, warn: false };
  // Your input is in sessionStorage here: no advice to close the app, the same way out as for a loose training.
  if (note === 'stillRunning') return { text: FORM_SAVE_NOTE.slowLoose, warn: false };
  return { text: FORM_SAVE_NOTE.already, warn: false };
}

// "Sluiten" replaces the watch or why button only after the limit: saving still runs, the button is off, and the
// sentence names Sluiten as the way out.
export function loggerShowsClose(saving: boolean, note: ShownSaveNote | null): boolean {
  return saving && !!note && !note.warn;
}

// On the old training screen, no without a write error on a planned training means an earlier attempt holds it
// (loggingInFlight), never failed, and not amber. A loose training waits for the first attempt; such a no is
// 2026-11-14-saving-remainder.md.
export function loggerNote(outcome: LogSaveOutcome, loose: boolean, writeError: unknown): SaveNoteKind | 'stillRunning' | undefined {
  const note = formAfterSave(outcome).note;
  if (note === 'failed' && !loose && writeError === undefined) return 'stillRunning';
  return note;
}

// What the old training screen supplies to save. `mounted`: the screen exists. `showing`: in view and not closing.
// `busy` follows the button. `clearDraft` also runs when the screen is gone, since the draft lives apart.
// `apply` only while the screen exists.
export interface LoggerSaveUi {
  loose: boolean;
  mounted: () => boolean;
  showing: () => boolean;
  busy: (on: boolean) => void;
  clearDraft: () => void;
  report: OnWriteError;
  apply: (next: { close: boolean; note: ShownSaveNote | null }) => void;
  limitMs?: number;
}

// Saving on the old training screen: one attempt, each outcome at most once on screen, late ones too. Draft and
// screen go only when the log is there. After the limit the button stays off until done. A write error nobody sees
// goes to the top.
export async function saveOnLogger(logSession: LogSessionFn, input: LogSessionInput, ui: LoggerSaveUi): Promise<LogSaveOutcome> {
  let settled = false;
  let writeError: unknown;
  const show = (outcome: LogSaveOutcome) => {
    if (settled) return;
    settled = outcome !== 'slow';
    const next = formAfterSave(outcome);
    ui.busy(next.buttonOff);
    if (next.clearDraft) ui.clearDraft();
    if (outcome === 'failed') reportIfGone(ui.mounted() && ui.showing(), writeError, ui.report);
    if (!ui.mounted()) return;
    // Already closing: useSheetClose closes itself, so not again.
    ui.apply({ close: next.close && ui.showing(), note: formNoteText(loggerNote(outcome, ui.loose, writeError), ui.loose) });
  };
  ui.busy(true);
  const outcome = await saveLogWithin(logSession, input, { limitMs: ui.limitMs, onLate: show, onWriteError: (err) => { writeError = err; } });
  show(outcome);
  return outcome;
}

// What the watch card does per outcome. The other-training sheet closes only when the log is there.
// `earlierStillRunning`: an earlier attempt is past the limit, so a second tap gets no without a log, yet it has
// not failed. The card says it is still saving.
export interface CardAfterSave {
  closeSheet: boolean;
  addDetail: boolean;
  refresh: boolean;
  // `stillRunning`: tapped again while the earlier attempt runs.
  note?: SaveNoteKind | 'stillRunning';
}

export function cardAfterSave(outcome: LogSaveOutcome, earlierStillRunning = false): CardAfterSave {
  if (outcome === 'saved') return { closeSheet: true, addDetail: true, refresh: false };
  // The log on screen was behind: read again and the proposal is right again.
  if (outcome === 'already') return { closeSheet: true, addDetail: false, refresh: true, note: 'already' };
  return { closeSheet: false, addDetail: false, refresh: false, note: outcome === 'slow' ? 'slow' : earlierStillRunning ? 'stillRunning' : 'failed' };
}

// Save a log and wait at most `limitMs`. Never throws. After the limit returns 'slow' and `onLate` reports the
// end, so the screen does not contradict a log that lands. `onWriteError` gets a write error just before
// 'failed' (late ones too); without it the error goes to the top.
export async function saveLogWithin(
  logSession: LogSessionFn,
  input: LogSessionInput,
  opts: { limitMs?: number; onLate?: (result: LogSaveResult) => void; onWriteError?: OnWriteError } = {},
): Promise<LogSaveOutcome> {
  const attempt: Promise<LogSaveResult> = (async () => {
    try {
      return (await settleWithOwnNotice(logSession, input, opts.onWriteError)) ? 'saved' : 'already';
    } catch {
      return 'failed';
    }
  })();
  try {
    return await withTimeout(attempt, opts.limitMs ?? LOG_SAVE_LIMIT_MS);
  } catch {
    // `attempt` never throws: this is the time limit.
    void attempt.then((result) => opts.onLate?.(result));
    return 'slow';
  }
}

// The sentence on the card or sheet for an outcome: only failed is amber.
export interface ShownSaveNote { text: string; warn: boolean }

function cardNoteText(note: CardAfterSave['note']): ShownSaveNote | undefined {
  if (!note) return undefined;
  if (note === 'failed') return { text: failedNote(LOG_SAVE_NOTE.failed), warn: true };
  return { text: note === 'stillRunning' ? LOG_STILL_RUNNING_NOTE : LOG_SAVE_NOTE[note], warn: false };
}

// What a card or sheet supplies to save an activity. `outstanding`: activities whose attempt is past the limit
// and lasts as long as the screen. `mounted`: the screen exists. `showing`: it still shows this activity.
export interface CardSaveUi {
  outstanding: Set<string>;
  mounted: () => boolean;
  showing: () => boolean;
  report: OnWriteError;
  onStored?: () => void;
  apply: (next: { closeSheet: boolean; refresh: boolean; note?: ShownSaveNote }) => void;
  limitMs?: number;
}

// Saving on the watch card and the training sheet (MacroFactor): one attempt, one sentence, each outcome at most
// once. A write error nobody sees goes to the top and leaves no sentence that shows up later. Tapping again is
// safe: logSession blocks a second log for the same activity.
export async function saveOnCard(logSession: LogSessionFn, input: LogSessionInput, id: string, ui: CardSaveUi): Promise<LogSaveOutcome> {
  let settled = false;
  let writeError: unknown;
  const show = (outcome: LogSaveOutcome, late = false) => {
    if (settled) return;
    settled = outcome !== 'slow';
    if (late) ui.outstanding.delete(id);
    const next = cardAfterSave(outcome, !late && ui.outstanding.has(id));
    if (outcome === 'slow') ui.outstanding.add(id);
    if (next.addDetail) ui.onStored?.();
    const seen = ui.mounted() && ui.showing();
    if (outcome === 'failed') reportIfGone(seen, writeError, ui.report);
    if (!ui.mounted()) return;
    const unseenError = outcome === 'failed' && !seen && writeError !== undefined;
    ui.apply({ closeSheet: next.closeSheet, refresh: next.refresh, note: unseenError ? undefined : cardNoteText(next.note) });
  };
  const outcome = await saveLogWithin(logSession, input, { limitMs: ui.limitMs, onLate: (result) => show(result, true), onWriteError: (err) => { writeError = err; } });
  show(outcome);
  return outcome;
}

// One-tap tick-off on Vandaag and Week: rest day, strength kept in MacroFactor, "Gedaan zoals gepland". No draft
// or sheet, but a visible outcome with a time limit, always in the top notice (`report`): a write error (late
// too) shows that error; no without a write error means an earlier tap still runs; past the limit likewise, and
// if the log lands later `withdraw` takes the notice back; already there means the screen was behind, so
// `refresh` reads again.
export interface TickOffNotice {
  report: OnWriteError;
  withdraw: OnWriteError;
  refresh?: () => unknown;
}

export async function tickOff(logSession: LogSessionFn, input: LogSessionInput, notice: TickOffNotice, limitMs?: number): Promise<LogSaveOutcome> {
  let writeError: unknown;
  const still = new TickOffStillRunning();
  const settled = (result: LogSaveResult, late: boolean) => {
    if (result === 'failed') return notice.report(writeError ?? still);
    if (late) notice.withdraw(still);
    if (result === 'already') void Promise.resolve(notice.refresh?.()).catch(() => undefined);
  };
  const outcome = await saveLogWithin(logSession, input, { limitMs, onWriteError: (err) => { writeError = err; }, onLate: (result) => settled(result, true) });
  if (outcome === 'slow') notice.report(still);
  else settled(outcome, false);
  return outcome;
}

// Automatic tick-off from the watch: `onStored` runs only for a log this attempt wrote, also after the limit. If
// it was there or failed, nothing happens and the activity stays a proposal, without a notice: you did nothing.
export async function autoTickLog(
  logSession: LogSessionFn,
  input: LogSessionInput,
  onStored: () => Promise<unknown>,
  opts: { limitMs?: number; onLate?: (result: LogSaveResult) => void } = {},
): Promise<LogSaveOutcome> {
  // If recording fails the log is still there; only the question after it is skipped.
  const stored = (result: LogSaveResult) => (result === 'saved' ? onStored().then(() => undefined, () => undefined) : Promise.resolve());
  // `onLate` gets the answer after the limit, a no too, so the caller knows this attempt ended. A write error is
  // silent on purpose: the empty `onWriteError` keeps the top notice away.
  const outcome = await saveLogWithin(logSession, input, { limitMs: opts.limitMs, onWriteError: () => undefined, onLate: (result) => { opts.onLate?.(result); void stored(result); } });
  if (outcome !== 'slow') await stored(outcome);
  return outcome;
}

// The sport question: log first, then the choice. If the log fails or is too slow this throws and the choice is
// not set, even if the log lands later. Without a log (Negeren) only the choice. A failed choice throws
// ChoiceNotSaved: the log is there.
export async function saveLogThenChoice(
  logSession: LogSessionFn,
  input: LogSessionInput | undefined,
  choose: () => Promise<unknown>,
  limitMs: number,
  // `late`: the write error came after the limit. The sheet no longer listens, so the caller always reports it at
  // the top.
  onWriteError?: (err: unknown, late: boolean) => void,
): Promise<void> {
  let cancelled = false;
  try {
    await withTimeout((async () => {
      // Throws when there is no log; "already there" counts as success.
      if (input) await settleWithOwnNotice(logSession, input, onWriteError && ((err) => onWriteError(err, cancelled)));
      if (cancelled) return;
      try {
        await choose();
      } catch {
        throw new ChoiceNotSaved(!!input);
      }
    })(), limitMs);
  } catch (err) {
    cancelled = true;
    throw err;
  }
}
