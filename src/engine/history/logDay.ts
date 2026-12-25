// The day a log counts on when it is shown (row, chart, calendar). A MacroFactor training that starts before midnight
// and ends after it carries the date of the file, but belongs to the planned training of the day after. Every other
// log keeps its own date. This only reads: planning, the leg index, load and readiness stay on `completedDate`.

import type { PlannedSession, SessionLog } from '../../models/training';
import { daysBetween } from '../../utils/dates';

export type PlannedById = ReadonlyMap<string, Pick<PlannedSession, 'scheduledDate'>>;

// The one limit for `logDay` and for the choice "Welke dag?".
const isNextDay = (fileDay: string, plannedDay: string): boolean => daysBetween(fileDay, plannedDay) === 1;

export function logDay(log: Pick<SessionLog, 'completedDate' | 'plannedSessionId' | 'source' | 'dayCorrection'>, plannedById: PlannedById): string {
  // A day you chose yourself always counts.
  if (log.dayCorrection || !log.plannedSessionId || log.source !== 'macrofactor') return log.completedDate;
  const planned = plannedById.get(log.plannedSessionId);
  if (!planned) return log.completedDate;
  return isNextDay(log.completedDate, planned.scheduledDate) ? planned.scheduledDate : log.completedDate;
}

export function plannedByIdOf(sessions: readonly Pick<PlannedSession, 'id' | 'scheduledDate'>[]): Map<string, Pick<PlannedSession, 'scheduledDate'>> {
  return new Map(sessions.map((s) => [s.id, s]));
}

// `from` and `to` are both included.
export function logsInRange<L extends Pick<SessionLog, 'completedDate' | 'plannedSessionId' | 'source'>>(logs: readonly L[], plannedById: PlannedById, from: string, to: string): L[] {
  return logs.filter((l) => {
    const day = logDay(l, plannedById);
    return day >= from && day <= to;
  });
}

// A session with a log is done; done is never a flag.
export function withoutLog<S extends Pick<PlannedSession, 'id'>>(sessions: readonly S[], logs: readonly Pick<SessionLog, 'plannedSessionId'>[]): S[] {
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  return sessions.filter((s) => !logged.has(s.id));
}
