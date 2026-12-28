// A time you gave at the start, from before the app knew you. It gives your paces and the expected time until your first
// test run counts, and stays apart from the log, because the app holds no run that belongs to it. Pure.

import type { TestResult } from './racePrediction';
import { inDutch } from '../../text/language';
import { startText } from '../../text/start';
import { formatDateNL } from '../../utils/dates';
import { parseRaceTime, raceTimeText } from '../goals/raceTimeInput';

export interface SaidRaceTime {
  /** The day you said it. */
  date: string;
  km: number;
  minutes: number;
}

/** The distances the question has. */
export const SAID_KM = [5, 10, 21.1] as const;

/** Undefined for anything a back-up damaged. */
export function readSaidRaceTime(raw: unknown): SaidRaceTime | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { date, km, minutes } = raw as Record<string, unknown>;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return undefined;
  if (typeof km !== 'number' || !SAID_KM.some((d) => d === km)) return undefined;
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || parseRaceTime(raceTimeText(minutes), km).minutes === undefined) return undefined;
  return { date, km, minutes };
}

/** Your tests, or without one the time you gave. */
export const testsOrSaid = (tests: TestResult[], said: SaidRaceTime | undefined, date?: string): TestResult[] =>
  (tests.length > 0 || !said || (date !== undefined && said.date > date) ? tests : [{ ...said, basis: 'said' }]);

/** Where a pace comes from, after "uit". Dutch, like the sentences around it. */
export const testSource = (test: Pick<TestResult, 'basis' | 'date'>, kind: 'run' | 'test'): string =>
  inDutch(() => (test.basis === 'said' ? startText.time.source.said : startText.time.source[kind](formatDateNL(test.date))));
