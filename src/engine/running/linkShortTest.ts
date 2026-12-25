// What linking a loose run afterwards does to the short test of its week: the earliest valid one counts
// (2026-11-20-short-test-remainder.md). Read and count are those of the log sheet, once without and once with
// the link (missedTraining.ts#linkLog). Nothing changes or is stored. Pure.

import type { SessionLog, PlannedSession } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import type { ShortTestSeries } from '../../models/shortTest';
import type { NoStrapChoice } from '../body/thresholdEstimate';
import { countedShortTests, shortTestLogIds, shortTestsFound } from './shortTestOutcome';
import { seriesPace, shortTestDone, shortTestSessionIds } from './shortTest';
import { linkLog, nearDay } from '../week/missedTraining';
import { mondayOfWeek } from '../../utils/dates';

export interface LinkShortTestInput {
  // The loose log of the proposal and the planned training it will hang on.
  log: SessionLog;
  sessionId: string;
  logs: readonly SessionLog[];
  series: ShortTestSeries | undefined;
}

// The logs as they are after "Akkoord", only those of the week of the loose run.
function weekAfterLink(input: LinkShortTestInput): { after: SessionLog[]; ids: string[] } | undefined {
  if (seriesPace(input.series) === undefined) return undefined;
  const linked = linkLog(input.log, input.sessionId, input.log.completedAt || input.log.completedDate);
  if (!linked) return undefined;
  const week = mondayOfWeek(input.log.completedDate);
  const after = input.logs.filter((l) => mondayOfWeek(l.completedDate) === week).map((l) => (l.id === linked.id ? linked : l));
  const ids = shortTestLogIds(after, input.series);
  // The loose run itself cannot hold a short test: not an easy run, cut short, or from before the series.
  const at = ids.indexOf(linked.id);
  if (at < 0) return undefined;
  // Without a linked easy run later in the week nothing can shift, so there is nothing to read or wait for.
  return at < ids.length - 1 ? { after, ids } : undefined;
}

/** The logs whose series must be read; empty when nothing can shift. Only then the link card waits. */
export function linkShortTestLogIds(input: LinkShortTestInput): string[] {
  return weekAfterLink(input)?.ids ?? [];
}

// The test that counts now and not after the link.
export interface LinkShortTestShift {
  logId: string;
  date: string;
  // Same day as the loose run, later on the clock.
  sameDay: boolean;
}

/** Undefined when nothing shifts, also without series: then there is no test piece to see. */
export function linkShortTestShift(input: LinkShortTestInput & { streams: ReadonlyMap<string, StreamSet>; noStrap?: NoStrapChoice; strapWorn?: readonly string[] }): LinkShortTestShift | undefined {
  const week = weekAfterLink(input);
  if (!week) return undefined;
  const found = shortTestsFound(week.after, week.ids, input.streams, { paceSecKm: seriesPace(input.series)!, noStrap: input.noStrap, strapWorn: input.strapWorn });
  // All in one week, so at most one test counts.
  const counts = (logs: readonly SessionLog[]) => countedShortTests(found, logs).find((r) => r.valid);
  const now = counts(input.logs);
  const then = counts(week.after);
  if (!now || !then || then.logId !== input.log.id || now.logId === input.log.id) return undefined;
  return { logId: now.logId, date: now.date, sameDay: now.date === input.log.completedDate };
}

/** `busy`: the series are being read and the buttons are off. After the read never `busy`, also not when
 * it failed or hit its time limit. */
export type LinkShortTestState = { state: 'busy' } | { state: 'line'; line: string } | { state: 'none' };

// Undefined while reading; `complete` is false after a failure or the time limit.
export interface LinkShortTestRead {
  streams: ReadonlyMap<string, StreamSet>;
  complete: boolean;
}

// The run that gets the short test of its week can change after "Akkoord", since a linked run counts on the
// day it was run. Only a run still to come.
export interface LinkShortTestLostRun {
  sessionId: string;
  date: string;
}

export interface LinkShortTestPlanInput extends LinkShortTestInput {
  sessions: readonly PlannedSession[];
  today: string;
  // Setting `shortTest` on.
  on: boolean;
}

export function linkShortTestLostRun(input: LinkShortTestPlanInput): LinkShortTestLostRun | undefined {
  const linked = linkLog(input.log, input.sessionId, input.log.completedAt || input.log.completedDate);
  if (!linked) return undefined;
  const after = input.logs.map((l) => (l.id === linked.id ? linked : l));
  const before = shortTestSessionIds(input.sessions, input.series, input.on, shortTestDone(input.today, input.logs));
  const now = shortTestSessionIds(input.sessions, input.series, input.on, shortTestDone(input.today, after));
  const ranBefore = shortTestDone(input.today, input.logs).logged;
  const week = mondayOfWeek(input.log.completedDate);
  for (const s of input.sessions) {
    if (!before.has(s.id) || now.has(s.id) || s.id === input.sessionId || ranBefore.has(s.id)) continue;
    // A missed run has nothing left to lose.
    if (mondayOfWeek(s.scheduledDate) !== week || s.scheduledDate < input.today) continue;
    return { sessionId: s.id, date: s.scheduledDate };
  }
  return undefined;
}

export function linkShortTestLostRunLine(lost: LinkShortTestLostRun | undefined, name: string, today: string): string | undefined {
  if (!lost) return undefined;
  const day = lost.date === today ? 'vandaag' : nearDay(lost.date, today);
  return `Je ${name.charAt(0).toLowerCase() + name.slice(1)} van ${day} krijgt dan geen korte test meer.`;
}

// What the link card knows about the short test.
export interface LinkShortTestPlan {
  sessions: readonly PlannedSession[];
  name: string;
  on: boolean;
}

export function linkShortTestState(
  input: (LinkShortTestInput & { noStrap?: NoStrapChoice; strapWorn?: readonly string[]; plan?: LinkShortTestPlan }) | undefined,
  read: LinkShortTestRead | undefined,
  today: string,
): LinkShortTestState {
  if (!input) return { state: 'none' };
  // A later run that loses its test is certain from the plan: no series needed, no waiting.
  const planLine = input.plan ? linkShortTestLostRunLine(linkShortTestLostRun({ ...input, ...input.plan, today }), input.plan.name, today) : undefined;
  if (linkShortTestLogIds(input).length === 0) return planLine ? { state: 'line', line: planLine } : { state: 'none' };
  if (!read) return { state: 'busy' };
  // Not everything read: say nothing about a test piece that cannot be seen.
  const line = read.complete ? linkShortTestLine(linkShortTestShift({ ...input, streams: read.streams }), today) : undefined;
  const lines = [line, planLine].filter((l): l is string => !!l);
  return lines.length ? { state: 'line', line: lines.join(' ') } : { state: 'none' };
}

/** The one sentence in the link proposal. */
export function linkShortTestLine(shift: LinkShortTestShift | undefined, today: string): string | undefined {
  if (!shift) return undefined;
  const day = shift.date === today ? 'vandaag' : nearDay(shift.date, today);
  return `Je ${shift.sameDay ? 'latere ' : ''}korte test van ${day} telt dan niet meer, die uit deze loop wel.`;
}
