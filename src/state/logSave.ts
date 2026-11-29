// ASCEND: het antwoord van logSession lezen op een scherm, met een grens in tijd. Eén patroon voor het oude
// trainingsscherm, de kaart Van je horloge en de sportvraag. Besluit docs/beslissingen/2026-11-14-nee-van-logsession.md.

import type { LogSessionInput } from './appDataTypes';
import { LogNotSaved, earlierPlannedWrite, logStoredFor, settleLogOutcome } from './logSession';
import { TimeoutError, withTimeout } from '../utils/withTimeout';
import { TickOffStillRunning } from '../storage/storageError';

type LogSessionFn = (input: LogSessionInput, opts?: { onWriteError?: (err: unknown) => void }) => Promise<boolean>;

// saved: het log is nu geschreven. already: het stond er al, er is niets dubbel geschreven. failed: er staat
// geen log; alles blijft zoals het was.
export type LogSaveResult = 'saved' | 'already' | 'failed';
// slow: de grens is voorbij en het opslaan loopt nog. Het kan alsnog lukken: gooi dan niets weg.
export type LogSaveOutcome = LogSaveResult | 'slow';

export const LOG_SAVE_LIMIT_MS = 10_000;

// Welke zin een scherm toont als er (nog) geen nieuw log staat.
export type SaveNoteKind = Exclude<LogSaveOutcome, 'saved'>;

// "Stond er al": één zin voor de kaart Van je horloge, het oude trainingsscherm en het blad Hoe ging het?
// (components/logForm/howDidItGo.ts#HOW_TEXT leest hem hier).
export const ALREADY_LOGGED_NOTE = 'Deze training staat al als gedaan. Er komt geen tweede log bij.';

// Eén woordenset voor elk scherm dat een log opslaat. Mislukt begint met "Opslaan lukte niet.", traag met
// "Opslaan duurt langer dan verwacht.", en daarna wat je kunt doen. De woorden van het blad Hoe ging het? zijn
// leidend (components/logForm/howDidItGo.ts#HOW_TEXT leest FORM_SAVE_NOTE).
const FAILED = 'Opslaan lukte niet.';
const SLOW = 'Opslaan duurt langer dan verwacht.';

// Een kaart of blad waar je na de grens opnieuw mag tikken: Van je horloge en de sportvraag (thrownSaveNote).
export const LOG_SAVE_NOTE: Record<SaveNoteKind, string> = {
  failed: `${FAILED} Probeer het zo nog eens.`,
  slow: `${SLOW} Kijk zo in je logboek of hij er staat. Zo niet, probeer het nog eens.`,
  already: ALREADY_LOGGED_NOTE,
};

// Opnieuw getikt terwijl een eerdere poging voor hetzelfde nog loopt. Nog eens tikken helpt dan niet: de eerste
// houdt de training of activiteit vast tot ze antwoordt, en antwoordt ze nooit, dan tot de app opnieuw start.
export const STILL_RUNNING_HELP = 'Kijk in je logboek of hij er staat. Staat hij er niet, sluit de app dan af en open hem opnieuw.';
export const LOG_STILL_RUNNING_NOTE = `${SLOW} ${STILL_RUNNING_HELP}`;

// Opnieuw getikt op een formulier (Hoe ging het? en Afronden in Forge) terwijl een eerdere poging voor deze training
// nog loopt. Eén uitweg met dezelfde woorden op beide plekken: Sluiten, je invulling blijft bewaard, en Opslaan gaat
// vanzelf weer aan zodra de eerdere poging klaar is of faalt (waitForEarlierSave, I-135). Geen advies om de app af te
// sluiten: het concept staat in sessionStorage en overleeft dat niet.
export const STILL_WAITING_NOTE = `${SLOW} Je invulling blijft bewaard; Opslaan gaat weer aan zodra het klaar is.`;
// De eerdere poging antwoordde niet binnen EARLIER_SAVE_LIMIT_MS (of het is een losse training): Opslaan staat weer aan. Een nieuwe tik maakt geen
// tweede log (één log per geplande training, SessionLogsRepo.add) en krijgt zelf weer een zichtbare uitkomst.
// Twee regels op 360 px, dezelfde vorm als FORM_SAVE_NOTE.slowLoose (I-30).
export const STILL_WAITED_NOTE = `${SLOW} Niet in je logboek? Probeer het opnieuw; je invulling blijft bewaard.`;

// Hoe lang een formulier hoogstens wacht op de eerdere poging voordat Opslaan weer aan gaat.
export const EARLIER_SAVE_LIMIT_MS = 30_000;

// stored: het log staat er (de eerdere poging lukte, of een ander scherm was eerder). free: er staat geen log en er
// loopt niets meer; opnieuw opslaan kan. slow: de eerdere poging loopt na de grens nog. unknown: een losse training,
// zonder geplande training of activiteit om op te zoeken; kijk zelf in je logboek. Gooit nooit.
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

// Een formulier met je eigen invulling. Na de grens gaat de knop bij een geplande training weer aan en wacht een tik op de eerste poging (I-140); een losse training blijft uit.
// `failedLoose`: een losse training heeft geen geplande training die een tweede log tegenhoudt, dus eerst kijken.
export const FORM_SAVE_NOTE = {
  failed: `${FAILED} Je invulling staat er nog; probeer het opnieuw.`,
  failedLoose: `${FAILED} Kijk eerst in je logboek of hij er toch staat; je invulling staat er nog.`,
  slow: `${SLOW} Je invulling blijft staan.`,
  // Een losse training, op het blad Hoe ging het? en het oude trainingsscherm. De knop blijft uit, dus de zin noemt
  // de uitweg: sluiten en opnieuw proberen (een tweede poging wacht op de eerste, besluit 2026-11-14-opslaan-rest.md).
  // Geen advies om de app af te sluiten: het concept staat in sessionStorage (utils/loggerDraft.ts) en overleeft dat
  // niet. Sluiten en opnieuw openen houdt het wel. Kort genoeg voor twee regels op 360 px (I-30).
  slowLoose: `${SLOW} Niet in je logboek? Sluit en probeer opnieuw; je invulling blijft bewaard.`,
  already: ALREADY_LOGGED_NOTE,
} as const;

// Een scherm dat de uitkomst zelf toont krijgt de melding bovenin niet meer (logSession, `onWriteError`). Wat die
// melding wist (de opslag is vol, maak een back-up) gaat niet verloren: mislukt het schrijven een tweede keer op
// rij, dan komt de reden achter de eigen zin van het scherm. "Op rij" telt over schermen heen en zonder grens in
// tijd: de teller staat hier, en alleen een geslaagde opslag zet hem terug.
let failedInARow = 0;
let lastWriteError: unknown;

type OnWriteError = (err: unknown) => void;

// Alleen een aanroeper die zelf `onWriteError` geeft houdt de melding bovenin tegen. Een scherm dat het vergeet
// is zo nooit stil: zijn schrijffout gaat gewoon naar reportStorageError. Ja: opgeslagen. Nee: stond er al.
// Gooit LogNotSaved als er geen log is. Forge (forge/ForgeSheets.tsx) leest het zo, met zijn eigen woorden.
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

// Een scherm dat `onWriteError` meegeeft is zelf verantwoordelijk voor de uitkomst zolang het in beeld is. Is het
// weg als het nee komt (na de grens is weggaan de uitweg), dan gaat de schrijffout alsnog naar de melding bovenin.
// `inView` komt uit een ref die bij unmount omgaat. Alleen vanzelf afvinken is bewust stil.
export function reportIfGone(inView: boolean, writeError: unknown, report: OnWriteError): void {
  if (!inView && writeError !== undefined) report(writeError);
}

const BACKUP_TIP = 'Lukt het weer niet, maak dan een back-up via Instellingen, Gegevens en back-up.';
const STORAGE_FULL = 'De opslag op deze telefoon is vol. Maak een back-up en ruim ruimte op.';

// De zin bij mislukt: `first` de eerste keer; bij een tweede schrijffout op rij dezelfde zin met de reden erachter.
export function failedNote(first: string): string {
  if (failedInARow < 2 || lastWriteError === undefined) return first;
  const full = (lastWriteError as { name?: unknown } | null)?.name === 'QuotaExceededError';
  return `${first} ${full ? STORAGE_FULL : BACKUP_TIP}`;
}

// De sportvraag: eerst het log, dan de keuze. Faalt de keuze, dan zegt het blad dat, niet "Opslaan lukte niet".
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

// De zin van de sportvraag bij wat saveLogThenChoice gooit, uit LOG_SAVE_NOTE. Mislukt (amber) is alleen een
// schrijffout. Te lang, of nee omdat een eerdere poging nog loopt: de zin van de grens, het log kan nog landen.
export function thrownSaveNote(err: unknown): { kind: 'slow' | 'failed' | 'choice'; text: string } {
  if (err instanceof ChoiceNotSaved) return { kind: 'choice', text: err.logStored ? CHOICE_NOT_SAVED.withLog : CHOICE_NOT_SAVED.alone };
  if (err instanceof TimeoutError) return { kind: 'slow', text: LOG_SAVE_NOTE.slow };
  if (err instanceof LogNotSaved && lastWriteError === undefined) return { kind: 'slow', text: LOG_STILL_RUNNING_NOTE };
  return { kind: 'failed', text: failedNote(LOG_SAVE_NOTE.failed) };
}

// Alleen voor tests: de teller van mislukte pogingen op rij.
export function resetFailedNotes(): void {
  failedInARow = 0;
  lastWriteError = undefined;
}

// Het blad Hoe ging het? leest ja, stond er al of mislukt zelf (logForm/howDidItGo.ts#submitLog) en toont zijn
// eigen zin: ook daar geen melding bovenin, en dezelfde teller. Zonder grens (die zet submitLog). "Nee" is pas
// "stond er al" als het log er echt staat (settleLogOutcome); anders mislukt. `onWriteError`: de fout, voor
// reportIfGone. Zonder `onWriteError` gaat de fout gewoon bovenin: wie het vergeet is nooit stil.
export async function logOrAlready(logSession: LogSessionFn, input: LogSessionInput, onWriteError?: OnWriteError): Promise<boolean | 'already'> {
  try {
    return (await settleWithOwnNotice(logSession, input, onWriteError)) ? true : 'already';
  } catch {
    return false;
  }
}

// Wat het oude trainingsscherm doet bij welke uitkomst. Het concept gaat alleen weg en het scherm sluit alleen
// als het log er staat. Na de grens (slow) blijft de knop uit tot het opslaan klaar is: een losse training
// heeft geen sleutel die een tweede log tegenhoudt.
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

// Terug of Annuleren op het oude trainingsscherm wist het concept, behalve zolang er opgeslagen wordt: na de
// grens is weggaan de enige uitweg, en als het late antwoord nee is moet je invulling er nog staan. Lukt het
// alsnog, dan wist die uitkomst het concept zelf.
export function closeClearsDraft(saving: boolean): boolean {
  return !saving;
}

// De zin onderaan het oude trainingsscherm bij een uitkomst van formAfterSave. `loose`: een losse training, zonder
// geplande training die een tweede log tegenhoudt. Alleen mislukt is amber.
export function formNoteText(note: SaveNoteKind | 'stillRunning' | undefined, loose: boolean): ShownSaveNote | null {
  if (!note) return null;
  if (note === 'failed') return { text: failedNote(loose ? FORM_SAVE_NOTE.failedLoose : FORM_SAVE_NOTE.failed), warn: true };
  if (note === 'slow') return { text: loose ? FORM_SAVE_NOTE.slowLoose : FORM_SAVE_NOTE.slow, warn: false };
  // Op dit scherm staat je invulling in sessionStorage: geen advies om de app af te sluiten (Pathfinder 15 november),
  // dezelfde uitweg als bij een losse training.
  if (note === 'stillRunning') return { text: FORM_SAVE_NOTE.slowLoose, warn: false };
  return { text: FORM_SAVE_NOTE.already, warn: false };
}

// Staat links onderaan Sluiten in plaats van Horloge of Waarom deze training? Alleen na de grens: het opslaan loopt
// nog (knop uit) en de zin is de wachtzin, niet mislukt. Sluiten is dan de uitweg die de zin noemt.
export function loggerShowsClose(saving: boolean, note: ShownSaveNote | null): boolean {
  return saving && !!note && !note.warn;
}

// De zin bij een uitkomst op het oude trainingsscherm. Nee zonder schrijffout bij een geplande training is "loopt
// nog" (een eerdere poging houdt hem vast, loggingInFlight), nooit mislukt: LOG_STILL_RUNNING_NOTE, niet amber, zoals
// de kaart Van je horloge (Warden M2). Een losse training wacht op de eerste poging; daar is zo'n nee het besluit
// 2026-11-14-opslaan-rest.md ("kijk eerst in je logboek").
export function loggerNote(outcome: LogSaveOutcome, loose: boolean, writeError: unknown): SaveNoteKind | 'stillRunning' | undefined {
  const note = formAfterSave(outcome).note;
  if (note === 'failed' && !loose && writeError === undefined) return 'stillRunning';
  return note;
}

// Wat het oude trainingsscherm aanlevert om op te slaan (saveOnLogger). `mounted`: het scherm bestaat nog.
// `showing`: het is in beeld, dus niet aan het sluiten (`onLeave` van useSheetClose). `busy` volgt de knop (uit
// zolang er opgeslagen wordt, ook na de grens); `clearDraft` loopt ook als het scherm al weg is, want het concept
// staat los van het scherm. `apply` alleen zolang het scherm bestaat.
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

// Opslaan op het oude trainingsscherm (ExerciseLogger.tsx): een poging, elke uitkomst hoogstens een keer op het
// scherm, ook de late. Het concept gaat alleen weg en het scherm sluit alleen als het log er staat. Na de grens
// blijft de knop uit tot het opslaan klaar is. Een schrijffout die niemand ziet (scherm weg of aan het sluiten)
// gaat naar de melding bovenin.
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
    // Al aan het sluiten: useSheetClose sluit zelf, dus niet nog eens (Warden).
    ui.apply({ close: next.close && ui.showing(), note: formNoteText(loggerNote(outcome, ui.loose, writeError), ui.loose) });
  };
  ui.busy(true);
  const outcome = await saveLogWithin(logSession, input, { limitMs: ui.limitMs, onLate: show, onWriteError: (err) => { writeError = err; } });
  show(outcome);
  return outcome;
}

// Wat de kaart Van je horloge doet bij welke uitkomst. Het blad Andere training gaat alleen dicht als het log
// er staat. `earlierStillRunning`: een eerdere poging voor dezelfde activiteit is na de grens nog onderweg; een
// tweede tik krijgt dan nee zonder log, maar mislukt is het niet. De kaart zegt dan dat het opslaan nog loopt en
// wat helpt, in plaats van nog eens "probeer het nog eens".
export interface CardAfterSave {
  closeSheet: boolean;
  addDetail: boolean;
  refresh: boolean;
  // `stillRunning`: opnieuw getikt terwijl de eerdere poging nog loopt (LOG_STILL_RUNNING_NOTE).
  note?: SaveNoteKind | 'stillRunning';
}

export function cardAfterSave(outcome: LogSaveOutcome, earlierStillRunning = false): CardAfterSave {
  if (outcome === 'saved') return { closeSheet: true, addDetail: true, refresh: false };
  // Het logboek op het scherm liep achter: opnieuw lezen, dan klopt het voorstel weer.
  if (outcome === 'already') return { closeSheet: true, addDetail: false, refresh: true, note: 'already' };
  return { closeSheet: false, addDetail: false, refresh: false, note: outcome === 'slow' ? 'slow' : earlierStillRunning ? 'stillRunning' : 'failed' };
}

// Een log opslaan en hoogstens `limitMs` wachten. Gooit nooit. Na de grens komt 'slow' terug en meldt `onLate`
// later hoe het afliep, zodat het scherm een log dat alsnog landt niet tegenspreekt. `onWriteError` krijgt een
// schrijffout vlak voor de uitkomst 'failed' (ook de late), voor reportIfGone; zonder gaat de fout bovenin.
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
    // `attempt` gooit zelf nooit: dit is de grens in tijd.
    void attempt.then((result) => opts.onLate?.(result));
    return 'slow';
  }
}

// De zin op de kaart of het blad bij een uitkomst van cardAfterSave: alleen mislukt is amber.
export interface ShownSaveNote { text: string; warn: boolean }

export function cardNoteText(note: CardAfterSave['note']): ShownSaveNote | undefined {
  if (!note) return undefined;
  if (note === 'failed') return { text: failedNote(LOG_SAVE_NOTE.failed), warn: true };
  return { text: note === 'stillRunning' ? LOG_STILL_RUNNING_NOTE : LOG_SAVE_NOTE[note], warn: false };
}

// Wat een kaart of blad aanlevert om een activiteit op te slaan (saveOnCard). `outstanding`: de activiteiten
// waarvan een poging na de grens nog loopt; blijft bestaan zolang het scherm bestaat. `mounted`: het scherm
// bestaat nog. `showing`: het toont deze activiteit nog (niet intussen een ander voorstel, niet aan het sluiten).
export interface CardSaveUi {
  outstanding: Set<string>;
  mounted: () => boolean;
  showing: () => boolean;
  report: OnWriteError;
  onStored?: () => void;
  apply: (next: { closeSheet: boolean; refresh: boolean; note?: ShownSaveNote }) => void;
  limitMs?: number;
}

// Opslaan op de kaart Van je horloge en op het blad van een training (MacroFactor): een poging, een zin. Elke
// uitkomst komt hoogstens een keer op het scherm, ook de late. Een schrijffout die niemand ziet (scherm weg, of
// het toont intussen iets anders) gaat naar de melding bovenin en laat geen zin achter die later nog opduikt.
// Opnieuw tikken kan: dezelfde activiteit komt nooit twee keer in je logboek (logSession houdt haar tegen).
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

// Afvinken met één tik op Vandaag en Week: een rustdag, een krachttraining die je in MacroFactor bijhoudt en Gedaan
// zoals gepland (I-32). Er is geen concept en geen blad, dus niets om weg te gooien of te sluiten. Wel een zichtbare
// uitkomst met een grens in tijd, steeds in de melding bovenin (`report`):
// - een schrijffout (ook een late): die fout;
// - nee zonder schrijffout: een eerdere tik loopt nog (loggingInFlight), dus TickOffStillRunning, nooit stil (Warden M1);
// - na de grens: TickOffStillRunning; landt het log daarna toch (ja of stond er al), dan trekt `withdraw` die
//   melding in als hij er nog staat;
// - stond er al: het logboek op het scherm liep achter, `refresh` leest het opnieuw.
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

// Vanzelf afvinken van het horloge: `onStored` (noteren dat ASCEND dit log zelf maakte) loopt alleen voor een
// log dat deze poging schreef, ook als dat pas na de grens lukte. Stond het er al of lukte het niet, dan
// gebeurt er niets en blijft de activiteit een gewoon voorstel. Er komt dan ook geen melding: je deed zelf niets,
// en Opslaan op het voorstel zegt wat er is.
export async function autoTickLog(
  logSession: LogSessionFn,
  input: LogSessionInput,
  onStored: () => Promise<unknown>,
  opts: { limitMs?: number; onLate?: (result: LogSaveResult) => void } = {},
): Promise<LogSaveOutcome> {
  // Lukt het noteren niet, dan staat het log er nog steeds; alleen de vraag erna blijft weg.
  const stored = (result: LogSaveResult) => (result === 'saved' ? onStored().then(() => undefined, () => undefined) : Promise.resolve());
  // `onLate`: het antwoord na de grens, ook een nee, zodat de aanroeper weet dat deze poging niet meer loopt.
  // Bewust stil bij een schrijffout: de lege `onWriteError` houdt de melding bovenin tegen.
  const outcome = await saveLogWithin(logSession, input, { limitMs: opts.limitMs, onWriteError: () => undefined, onLate: (result) => { opts.onLate?.(result); void stored(result); } });
  if (outcome !== 'slow') await stored(outcome);
  return outcome;
}

// De sportvraag: eerst het log, dan de keuze. Lukt het log niet of duurt het te lang, dan gooit dit en wordt
// de keuze niet gezet, ook niet als het log daarna alsnog landt. Zonder log (Negeren) alleen de keuze. Faalt de
// keuze zelf, dan gooit dit ChoiceNotSaved: het log staat er dan wel.
export async function saveLogThenChoice(
  logSession: LogSessionFn,
  input: LogSessionInput | undefined,
  choose: () => Promise<unknown>,
  limitMs: number,
  // `late`: de schrijffout kwam na de grens. Het blad zei toen al "duurt langer" en hoort dit nee niet meer:
  // de aanroeper meldt het dan altijd bovenin (reportIfGone met inView false).
  onWriteError?: (err: unknown, late: boolean) => void,
): Promise<void> {
  let cancelled = false;
  try {
    await withTimeout((async () => {
      // Gooit als er geen log staat; "staat er al" telt als gelukt.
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
