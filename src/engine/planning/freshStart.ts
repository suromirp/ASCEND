// A wiped browser or a reinstalled app leaves an empty database. In the first days after that, Today offers to
// restore a backup, until there is something of your own or you choose to start fresh.

import { startText } from '../../text/start';
import { daysBetween, localDateOf, longDayNL } from '../../utils/dates';

const FRESH_START_DAYS = 14;

export function shouldOfferRestore(input: {
  seededAt: string | undefined;
  today: string;
  logCount: number;
  lastExportedAt?: string;
  dismissedAt?: string;
}): boolean {
  const { seededAt, today, logCount, lastExportedAt, dismissedAt } = input;
  if (!seededAt || dismissedAt || lastExportedAt || logCount > 0) return false;
  return daysBetween(localDateOf(seededAt), today) < FRESH_START_DAYS;
}

/**
 * Derived from the data and never from a flag that can drift. Whatever you or a backup put in makes it not empty,
 * so an existing installation can never end up here.
 */

export interface StartFacts {
  programs: number;
  plannedSessions: number;
  sessionLogs: number;
  trainingGoals: number;
}

export function isEmptyStart(facts: StartFacts): boolean {
  return facts.programs === 0 && facts.plannedSessions === 0 && facts.sessionLogs === 0 && facts.trainingGoals === 0;
}

/**
 * Whether Today has to ask before it can plan. Other data may be there already (a goal, a loose training); the
 * questions then only add what is missing. Never true for an installation that has a program.
 */
export function needsFirstPlan(facts: Pick<StartFacts, 'programs' | 'plannedSessions'>): boolean {
  return facts.programs === 0 && facts.plannedSessions === 0;
}

/**
 * The plan begins on a later Monday: what Today, Week and "Je week" say until then. Only for who has nothing before
 * that day: a running plan that starts again next week keeps the trainings and the minutes of this one.
 */
export function notStartedYet(
  program: { startDate: string } | null | undefined, today: string, planned: readonly { scheduledDate: string }[], logs: readonly { completedDate: string }[],
): { from: string; title: string; body: string; week: string } | undefined {
  if (!program || program.startDate <= today) return undefined;
  if (planned.some((s) => s.scheduledDate < program.startDate) || logs.some((l) => l.completedDate < program.startDate)) return undefined;
  const day = longDayNL(program.startDate);
  return { from: program.startDate, title: startText.begin.todayTitle, body: startText.begin.todayBody(day), week: startText.begin.nextNote(day) };
}

/** With an empty device there is nothing to lose and nothing to copy, so the summary gives no warning about removal. */
export function restoreSafetyLines(deviceEmpty: boolean): string[] {
  if (deviceEmpty) return ['Er staat nog niets op deze telefoon. Alles uit je back-up komt erbij.'];
  return [
    'Vlak voor het importeren staat er een kopie van je huidige gegevens klaar. Daarmee kun je de import ongedaan maken.',
    'Trainingen worden bij importeren nooit verwijderd.',
  ];
}
