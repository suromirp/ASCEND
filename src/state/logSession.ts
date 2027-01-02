// Writing a log after "Gedaan", without React (the hook in logActions.ts passes it through). Decision:
// 2026-11-12-double-log.md.

import { heartRateByDay } from '../engine/body/heartAnchors';
import { measureOf } from '../engine/planning/passedLengths';
import { recordPainComplaints } from '../storage/body/painComplaints';
import type { SessionLog } from '../models/training';
import { complaintsFromLog } from '../engine/body/painComplaint';
import { PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, SessionLogsRepo, SettingsRepo, MetaRepo, InjuryNotesRepo, type AppSettings } from '../storage/core/database';
import { isRestLog, type SavedMoment } from '../engine/history/savedMoments';
import { recordClearedMilestones } from '../storage/goals/milestoneClearing';
import { MILESTONES_AFTER_MS, milestoneLinesWithin, recordMilestonesAfter } from '../storage/forge/strengthMilestonesRun';
import { LogStoredFollowUpFailed } from '../storage/core/storageError';
import { todayISO } from '../utils/dates';
import { makeId } from '../utils/id';
import { excludedLogIds } from '../engine/planning/influence';
import { sportOfLog } from '../engine/history/sportOfLog';
import { sportRole } from '../engine/history/sportRole';
import { withCountingSports } from '../engine/history/sportTemplate';
import { coachReaction } from '../engine/today/coach';
import { aerobicTrend, celebratedChange, progressMoment, tempoPiecesOn, type ProgressCelebrated } from '../engine/running/aerobicTrend';
import { leftOutAfter, takeBack } from './leftOutBack';
import type { LogSessionInput } from './appDataTypes';

// `batch`: the moment goes into the caller's list. `onWriteError`: the screen shows the failed write itself, so
// the top notice stays away, also after the limit. A failure after writing (LogStoredFollowUpFailed) always goes
// to the top.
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
  // How long "Gedaan" waits for the strength milestones; only tests shorten it.
  milestonesWithinMs?: number;
}

// A loose training still running: a second tap with the same input waits for the first and gets its outcome
// instead of writing a second log. A planned training still running gives the second a no.
const pending = new Map<string, Promise<boolean>>();

// The same loose training with other input (screen closed and reopened while saving hangs): "same" is the same
// training on the same day while the first attempt runs. The second waits; if that log is there it gets no, if
// the first failed it writes itself. The promise says whether a log was written in this row.
// Decision: 2026-11-14-saving-remainder.md.
const looseInFlight = new Map<string, Promise<boolean>>();

// A watch activity still running: every next attempt with the same externalId gets no, also with another choice.
// Check and write are one transaction (SessionLogsRepo.add); this stops a second attempt in the same tab before
// it reaches storage.
const externalInFlight = new Set<string>();

// The attempt now holding a planned training, so a screen that got no can wait until it ends or fails.
// Only the first goes in: a second that gets no at once does not overwrite it.
const plannedWrites = new Map<string, Promise<boolean>>();

function trackPlanned(input: LogSessionInput, write: Promise<boolean>): Promise<boolean> {
  const id = input.plannedSessionId;
  if (!id || plannedWrites.has(id)) return write;
  plannedWrites.set(id, write);
  void write.finally(() => { if (plannedWrites.get(id) === write) plannedWrites.delete(id); });
  return write;
}

// The running attempt for this planned training, or nothing. Never throws: writeLog catches its own errors.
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

// Yes: the log is in storage. No: nothing was written (write failed, or this planned training or watch activity
// already had a log). A failure after writing (milestones, reread, the moment after "Gedaan") keeps yes and is
// reported to the top notice apart (LogStoredFollowUpFailed), so no screen offers to save again.
export function runLogSession(input: LogSessionInput, opts: LogSessionOpts | undefined, deps: LogSessionDeps): Promise<boolean> {
  const externalId = input.externalId;
  if (externalId) {
    // Already on its way: no, as when its log is already there.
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
  // `mine` never throws: writeLog catches its own errors and gives no.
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
      ...(input.leftOut && input.leftOut.length > 0 ? { leftOut: input.leftOut } : {}),
      ...(input.trailRun ? { trailRun: true as const } : {}),
      legsAtStart: input.legsAtStart,
      externalId: input.externalId,
      sourceSync: input.sourceSync,
      ...(input.dayCorrection ? { dayCorrection: input.dayCorrection } : {}),
      source: input.source ?? 'manual',
    };
    // A planned training or watch activity never gets two logs, also from two tabs: check and write are one
    // transaction.
    if (!(await SessionLogsRepo.add(log))) return false;
    // From here the log is there: a later failure no longer turns it into no. At most one notice per log, also when a
    // failure comes after the milestones' time limit.
    let failed = false;
    const followUpFailed = (err: unknown) => {
      if (failed) return;
      failed = true;
      reportStorageError(new LogStoredFollowUpFailed(err));
    };

    // If this log clears the front milestone of a goal's ladder, record the moment. Progress and logs are read fresh:
    // a copy from the closure would let two quick logs clear the same milestone twice.
    let clearedTitle: string | undefined;
    try {
      clearedTitle = await recordClearedMilestones(log);
    } catch (err) {
      followUpFailed(err);
    }
    // Pain at a spot becomes an open complaint on Lichaam; the log stays as is.
    try {
      await recordPainComplaints(log);
    } catch (err) {
      followUpFailed(err);
    }

    // Strength milestones: what this log achieved goes with the finishing; the list is only appended. With its own
    // time limit: after it continue without them, the write finishes in the background. A failure or slowness never
    // breaks or delays finishing.
    const milestoneLines = await milestoneLinesWithin(recordMilestonesAfter(log), deps.milestonesWithinMs ?? MILESTONES_AFTER_MS, followUpFailed);

    // An exercise you left out can go to a later training. Before the reread, so that Week shows it at once.
    const leftOut = await leftOutAfter(log, followUpFailed);

    try {
      await refresh();
    } catch (err) {
      // The screen could not reread: no moment after "Gedaan" for a log you cannot see yet. At most one notice per log.
      followUpFailed(err);
      await takeBack(leftOut, followUpFailed);
      return true;
    }
    let told = false;
    try {
      // Ticked off by itself from the watch: no moment after "Gedaan", unless it cleared a milestone.
      if (input.quiet && !clearedTitle) return true;
      // Every completion gets a quote: a lighter one for a regular session, the bigger victory style with the
      // milestone's title when this log cleared one. The coach reacts in one line to what you filled in.
      const allTemplates = await SessionTemplatesRepo.getAll();
      const currentProgram = (await ProgramsRepo.getAll())[0] ?? null;
      const allLogs = await SessionLogsRepo.getAll();
      // The planned duration of the session itself, as the watch card reads it.
      const sessionMinutes = log.plannedSessionId ? measureOf((await PlannedSessionsRepo.getAll()).find((s) => s.id === log.plannedSessionId)) : undefined;
      // The derived template of a counted sport is never stored (engine/history/sportTemplate.ts).
      const storedSettings = await SettingsRepo.get();
      const coachTemplates = withCountingSports(allTemplates, storedSettings);
      const logSport = sportOfLog(log).countedSport;
      // The complaints on Lichaam with what this log adds (storage/body/painComplaints.ts writes them after it).
      const madeNotes = await InjuryNotesRepo.getAll();
      const complaints = complaintsFromLog(log, madeNotes);
      const injuries = [...madeNotes.map((n) => complaints.raise.find((r) => r.id === n.id) ?? n), ...complaints.add];
      let coachNote = coachReaction(log, coachTemplates.find((t) => t.id === log.templateId), currentProgram, allLogs, { hr: heartRateByDay(storedSettings), sessionMinutes, sportOff: logSport !== undefined && sportRole(storedSettings, logSport) === 'off', injuries });
      // Faster at the same heart rate over weeks, said once after an easy run. Logs set to "Niet meetellen voor
      // hartslag" stay out of the trend.
      const excluded = excludedLogIds(storedSettings.influences);
      const pieces = { pieces: tempoPiecesOn({ tempoStablePieces: settings.tempoStablePieces }) };
      const trend = aerobicTrend(allLogs, allTemplates, currentProgram, settings.heartRate, log.completedDate, excluded, pieces);
      const lastProgress = await MetaRepo.get<ProgressCelebrated>('aerobicProgressCelebrated');
      // The surface of this run comes from the map later, so an unknown one may tell it too: the trend rests on the
      // road runs before it.
      const counted = trend.measurements.some((m) => m.logId === log.id && (m.counts || m.ground === 'unknown'));
      const progress = counted ? progressMoment(trend, lastProgress, log.completedDate) : undefined;
      const near = celebratedChange(trend);
      if (progress && near !== undefined) {
        coachNote = `${coachNote} ${progress}`;
        await MetaRepo.set('aerobicProgressCelebrated', { date: log.completedDate, changeSec: near });
      }
      const moment: SavedMoment = { logId: log.id, recovery: isRestLog(log, allTemplates), clearedTitle, coachNote, ...(milestoneLines.length > 0 ? { milestoneLines } : {}), ...(leftOut ? { leftOut } : {}), auto: input.quiet };
      if (opts?.batch) opts.batch.push(moment);
      else announceSaved([moment]);
      told = true;
    } catch (err) {
      // One notice is enough: a milestone failure is already reported.
      followUpFailed(err);
      if (leftOut && !told) {
        await takeBack(leftOut, followUpFailed);
        await refresh().catch(followUpFailed);
      }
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

// A no from logSession is not always "not saved": a training or activity that already had a log also gives no.
// Whoever discards or records something on no (a draft, a sport choice) asks this first.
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

// Yes: saved. No: the log was there, nothing written twice. Throws LogNotSaved when there is no log, so all stays
// as it was and the caller can retry.
export async function settleLogOutcome(saved: boolean, input: Pick<LogSessionInput, 'plannedSessionId' | 'externalId'>): Promise<boolean> {
  if (saved) return true;
  if (await logStoredFor(input)) return false;
  throw new LogNotSaved();
}
