// ASCEND: een log schrijven na Gedaan, zonder React (de hook in logActions.ts geeft het door).
// Besluit docs/beslissingen/2026-11-12-dubbel-log.md.

import { recordPainComplaints } from '../storage/painComplaints';
import type { SessionLog } from '../models/training';
import { complaintsFromLog } from '../engine/painComplaint';
import { PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SessionLogsRepo, SettingsRepo, MetaRepo, InjuryNotesRepo, type AppSettings } from '../storage/database';
import { isRestLog, type SavedMoment } from '../engine/savedMoments';
import { recordClearedMilestones } from '../storage/milestoneClearing';
import { MILESTONES_AFTER_MS, milestoneLinesWithin, recordMilestonesAfter } from '../storage/strengthMilestonesRun';
import { LogStoredFollowUpFailed } from '../storage/storageError';
import { todayISO } from '../utils/dates';
import { makeId } from '../utils/id';
import { excludedLogIds } from '../engine/influence';
import { sportOfLog } from '../engine/sportOfLog';
import { sportRole } from '../engine/sportRole';
import { withCountingSports } from '../engine/sportTemplate';
import { coachReaction } from '../engine/coach';
import { aerobicTrend, celebratedChange, progressMoment, tempoPiecesOn, type ProgressCelebrated } from '../engine/aerobicTrend';
import type { LogSessionInput } from './appDataTypes';

// `batch`: het moment na Gedaan gaat in de lijst van de aanroeper. `onWriteError`: het scherm toont zelf dat het
// schrijven mislukte (state/logSave.ts) en krijgt de fout hier; de melding bovenin blijft dan weg, ook als het
// antwoord pas na de grens in tijd komt. Een fout na het schrijven (LogStoredFollowUpFailed) gaat altijd bovenin.
export interface LogSessionOpts {
  batch?: SavedMoment[];
  onWriteError?: (err: unknown) => void;
}

export interface LogSessionDeps {
  settings: Pick<AppSettings, 'heartRate' | 'tempoStablePieces'>;
  loggingInFlight: { current: Set<string> };
  reportStorageError: (err: unknown) => void;
  refresh: () => Promise<void>;
  announceSaved: (batch: SavedMoment[]) => void;
  // Hoe lang Gedaan op de krachtmijlpalen wacht; alleen de tests geven een kortere tijd.
  milestonesWithinMs?: number;
}

// Een losse training die nog onderweg is: een tweede tik met precies dezelfde invulling wacht op de eerste
// en krijgt haar uitkomst, in plaats van een tweede log te schrijven. Een geplande training die nog onderweg
// is (loggingInFlight) geeft de tweede nee.
const pending = new Map<string, Promise<boolean>>();

// Dezelfde losse training met een andere invulling (scherm dicht en weer open terwijl de eerste opslag hangt):
// "dezelfde" is dezelfde training op dezelfde dag, zolang de eerste poging loopt. De tweede wacht op de eerste.
// Staat dat log er, dan krijgt ze nee en komt er geen tweede bij; mislukte de eerste, dan schrijft ze zelf.
// De belofte zegt of er in deze rij al een log geschreven is. Besluit 2026-11-14-opslaan-rest.md.
const looseInFlight = new Map<string, Promise<boolean>>();

// Een horloge-activiteit die nog onderweg is, met of zonder geplande training erbij: elke volgende poging met
// dezelfde externalId krijgt nee, ook met een andere keuze (gepland of los, of een andere geplande training).
// Kijken en schrijven is sinds I-54 één transactie (SessionLogsRepo.add); dit houdt binnen één tabblad
// een tweede poging tegen voordat ze de opslag raakt.
const externalInFlight = new Set<string>();

// De poging die een geplande training nu vasthoudt (loggingInFlight), zodat een scherm dat nee kreeg omdat ze nog
// loopt kan wachten tot ze klaar is of faalt (earlierPlannedWrite, state/logSave.ts#waitForEarlierSave, I-135).
// Alleen de eerste poging komt erin: een tweede die meteen nee krijgt overschrijft haar niet.
const plannedWrites = new Map<string, Promise<boolean>>();

function trackPlanned(input: LogSessionInput, write: Promise<boolean>): Promise<boolean> {
  const id = input.plannedSessionId;
  if (!id || plannedWrites.has(id)) return write;
  plannedWrites.set(id, write);
  void write.finally(() => { if (plannedWrites.get(id) === write) plannedWrites.delete(id); });
  return write;
}

// De lopende poging voor deze geplande training, of niets. Gooit nooit: writeLog vangt zijn eigen fouten.
export function earlierPlannedWrite(plannedSessionId: string): Promise<boolean> | undefined {
  return plannedWrites.get(plannedSessionId);
}

function pendingKey(input: LogSessionInput): string | undefined {
  if (input.plannedSessionId || input.externalId) return undefined;
  return `loose:${JSON.stringify(input)}`;
}

function looseKey(input: LogSessionInput): string {
  return `${input.templateId}|${input.completedDate ?? todayISO()}`;
}

// Ja betekent: het log staat in de opslag. Nee: er is niets geschreven (het schrijven mislukte, of deze
// geplande training of horloge-activiteit had al een log). Faalt een stap na het schrijven (mijlpalen,
// opnieuw lezen, het moment na Gedaan), dan blijft het ja en gaat de fout apart naar de melding bovenin
// (LogStoredFollowUpFailed), zodat geen scherm opnieuw laat opslaan.
export function runLogSession(input: LogSessionInput, opts: LogSessionOpts | undefined, deps: LogSessionDeps): Promise<boolean> {
  const externalId = input.externalId;
  if (externalId) {
    // Al onderweg: nee, zoals wanneer haar log er al staat (de aanroeper doet dan niets dubbel).
    if (externalInFlight.has(externalId)) return Promise.resolve(false);
    externalInFlight.add(externalId);
    return trackPlanned(input, writeLog(input, opts, deps).finally(() => externalInFlight.delete(externalId)));
  }
  const key = pendingKey(input);
  if (!key) return trackPlanned(input, writeLog(input, opts, deps));
  const running = pending.get(key);
  if (running) return running;
  const day = looseKey(input);
  const earlier = looseInFlight.get(day);
  const mine = (earlier ? earlier.then((stored) => (stored ? false : writeLog(input, opts, deps))) : writeLog(input, opts, deps)).finally(() => pending.delete(key));
  pending.set(key, mine);
  // `mine` gooit nooit: writeLog vangt zijn eigen fouten en geeft dan nee.
  const row = earlier ? Promise.all([earlier, mine]).then(([before, now]) => before || now) : mine;
  looseInFlight.set(day, row);
  void row.then(() => { if (looseInFlight.get(day) === row) looseInFlight.delete(day); });
  return mine;
}

async function writeLog(input: LogSessionInput, opts: LogSessionOpts | undefined, deps: LogSessionDeps): Promise<boolean> {
  const { settings, loggingInFlight, reportStorageError, refresh, announceSaved } = deps;
  const plannedId = input.plannedSessionId;
  if (plannedId) {
    if (loggingInFlight.current.has(plannedId)) return false;
    loggingInFlight.current.add(plannedId);
  }
  try {
    const log: SessionLog = {
      id: makeId('log'),
      plannedSessionId: input.plannedSessionId,
      templateId: input.templateId,
      type: input.type,
      sport: input.sport,
      ...(input.countedSport ? { countedSport: input.countedSport } : {}),
      ...(input.customSport ? { customSport: input.customSport } : {}),
      completedDate: input.completedDate ?? todayISO(),
      completedAt: input.completedAt ?? new Date().toISOString(),
      variant: input.variant,
      durationMinutes: input.durationMinutes,
      rpe: input.rpe,
      ...(input.rpeAssumed && input.rpe !== undefined ? { rpeAssumed: true as const } : {}),
      notes: input.notes,
      strengthData: input.strengthData,
      cardioData: input.cardioData,
      outdoorData: input.outdoorData,
      subjectiveFeel: input.subjectiveFeel,
      painAreas: input.painAreas && input.painAreas.length > 0 ? input.painAreas : undefined,
      painReports: input.painReports && input.painReports.length > 0 ? input.painReports : undefined,
      workout: input.workout,
      strengthRir: input.strengthRir,
      ...(input.gymProfileId ? { gymProfileId: input.gymProfileId } : {}),
      ...(input.fileDurationMinutes ? { fileDurationMinutes: input.fileDurationMinutes } : {}),
      ...(input.forgeLog && input.forgeLog.length > 0 ? { forgeLog: input.forgeLog } : {}),
      legsAtStart: input.legsAtStart,
      externalId: input.externalId,
      sourceSync: input.sourceSync,
      source: input.source ?? 'manual',
    };
    // Een geplande training of horloge-activiteit krijgt nooit twee logs, ook niet uit twee tabbladen tegelijk:
    // kijken en schrijven gaan in één transactie (I-54). Stond er al een log, dan nee zonder iets te schrijven.
    if (!(await SessionLogsRepo.add(log))) return false;
    // Vanaf hier staat het log er: wat nu nog faalt maakt de uitkomst geen nee meer.
    // Hooguit één melding per log, ook als een fout pas na de tijdsgrens van de mijlpalen komt (Warden fase 4).
    let failed = false;
    const followUpFailed = (err: unknown) => {
      if (failed) return;
      failed = true;
      reportStorageError(new LogStoredFollowUpFailed(err));
    };

    // If this log satisfies the current front-of-ladder milestone on any
    // goal, record the historical moment it was cleared. Progress and logs
    // are read fresh from storage: a copy from the closure would let a log
    // ticked off right after another clear the same milestone twice.
    let clearedTitle: string | undefined;
    try {
      clearedTitle = await recordClearedMilestones(log);
    } catch (err) {
      followUpFailed(err);
    }
    // Pijn op een plek wordt een open klacht op Lichaam (I-243); het log blijft zoals het is.
    try {
      await recordPainComplaints(log);
    } catch (err) {
      followUpFailed(err);
    }

    // Krachtmijlpalen (fase 4): wat dit log haalde komt bij de afronding; de lijst zelf wordt alleen aangevuld.
    // Met een eigen tijdsgrens: daarna verder zonder regels, het schrijven loopt op de achtergrond af. Een fout of
    // traagheid breekt of vertraagt het afronden nooit.
    const milestoneLines = await milestoneLinesWithin(recordMilestonesAfter(log), deps.milestonesWithinMs ?? MILESTONES_AFTER_MS, followUpFailed);

    try {
      await refresh();
    } catch (err) {
      // Het scherm kon niet opnieuw lezen: geen moment na Gedaan over een log dat je nog niet ziet.
      // Hooguit één melding per log.
      followUpFailed(err);
      return true;
    }
    try {
      // Ticked off by itself from the watch (engine/autoTick.ts): no moment
      // after Gedaan, unless it cleared a milestone.
      if (input.quiet && !clearedTitle) return true;
      // Every completion gets a quote: a regular session a lighter one, a
      // milestone clear (if this same log happened to satisfy one) the
      // bigger victory-tier treatment with the milestone's title attached.
      // The coach reacts in one line to what you filled in (engine/coach.ts).
      const allTemplates = await SessionTemplatesRepo.getAll();
      const currentProgram = (await ProgramsRepo.getAll())[0] ?? null;
      const allLogs = await SessionLogsRepo.getAll();
      // De geplande duur van de sessie zelf, zoals de kaart Van je horloge hem leest.
      const sessionMinutes = log.plannedSessionId ? (await PlannedSessionsRepo.getAll()).find((s) => s.id === log.plannedSessionId)?.plannedMinutes : undefined;
      // Het afgeleide sjabloon van een sport die meetelt staat nooit in de opslag (engine/sportTemplate.ts).
      const storedSettings = await SettingsRepo.get();
      const coachTemplates = withCountingSports(allTemplates, storedSettings);
      const logSport = sportOfLog(log).countedSport;
      // De klachten op Lichaam, met wat dit log er zelf aan toevoegt (storage/painComplaints.ts schrijft ze na dit log).
      const madeNotes = await InjuryNotesRepo.getAll();
      const complaints = complaintsFromLog(log, madeNotes);
      const injuries = [...madeNotes.map((n) => complaints.raise.find((r) => r.id === n.id) ?? n), ...complaints.add];
      let coachNote = coachReaction(log, coachTemplates.find((t) => t.id === log.templateId), currentProgram, allLogs, { hr: settings.heartRate, sessionMinutes, sportOff: logSport !== undefined && sportRole(storedSettings, logSport) === 'off', injuries });
      // Faster at the same heart rate over weeks: said once, right after
      // an easy run (engine/aerobicTrend.ts#progressMoment).
      // A training set to "Niet meetellen voor hartslag" stays out of the trend (engine/influence.ts).
      const excluded = excludedLogIds(storedSettings.influences);
      const pieces = { pieces: tempoPiecesOn({ tempoStablePieces: settings.tempoStablePieces }) };
      const trend = aerobicTrend(allLogs, allTemplates, currentProgram, settings.heartRate, log.completedDate, excluded, pieces);
      const lastProgress = await MetaRepo.get<ProgressCelebrated>('aerobicProgressCelebrated');
      const counted = trend.runs > aerobicTrend(allLogs.filter((l) => l.id !== log.id), allTemplates, currentProgram, settings.heartRate, log.completedDate, excluded, pieces).runs;
      const progress = counted ? progressMoment(trend, lastProgress, log.completedDate) : undefined;
      const near = celebratedChange(trend);
      if (progress && near !== undefined) {
        coachNote = `${coachNote} ${progress}`;
        await MetaRepo.set('aerobicProgressCelebrated', { date: log.completedDate, changeSec: near });
      }
      const moment: SavedMoment = { logId: log.id, recovery: isRestLog(log, allTemplates), clearedTitle, coachNote, ...(milestoneLines.length > 0 ? { milestoneLines } : {}), auto: input.quiet };
      if (opts?.batch) opts.batch.push(moment);
      else announceSaved([moment]);
    } catch (err) {
      // Een melding is genoeg: een fout bij de mijlpalen is al gemeld.
      followUpFailed(err);
    }
    return true;
  } catch (err) {
    if (opts?.onWriteError) opts.onWriteError(err);
    else reportStorageError(err);
    return false;
  } finally {
    if (plannedId) loggingInFlight.current.delete(plannedId);
  }
}

// Nee van logSession is niet altijd "niet opgeslagen": een geplande training of horloge-activiteit die al een log
// had geeft ook nee. Wie bij nee iets weggooit of vastlegt (een concept, een sportkeuze) vraagt dit eerst.
export class LogNotSaved extends Error {
  constructor() {
    super('Opslaan lukte niet.');
    this.name = 'LogNotSaved';
  }
}

export async function logStoredFor(input: Pick<LogSessionInput, 'plannedSessionId' | 'externalId'>): Promise<boolean> {
  if (!input.plannedSessionId && !input.externalId) return false;
  try {
    const logs = await SessionLogsRepo.getAll();
    return logs.some((l) => (input.plannedSessionId && l.plannedSessionId === input.plannedSessionId) || (input.externalId && l.externalId === input.externalId));
  } catch {
    return false;
  }
}

// Ja: opgeslagen. Nee: het log stond er al (er is niets dubbel geschreven). Gooit LogNotSaved als er geen log is:
// dan blijft alles zoals het was en kan de aanroeper opnieuw proberen.
export async function settleLogOutcome(saved: boolean, input: Pick<LogSessionInput, 'plannedSessionId' | 'externalId'>): Promise<boolean> {
  if (saved) return true;
  if (await logStoredFor(input)) return false;
  throw new LogNotSaved();
}
