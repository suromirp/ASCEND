// What the app expects on race day, as a range, and whether the goal time fits it. The fast end is the outlook of the
// card (racePaces.ts#raceOutlook: average growth), for who does every run. The slow end grows at the low end of the band,
// for the share of the runs you really did. The goal time stays yours: this says something about it and asks nothing.
// That growth follows how often you run is an estimate, no study gives the share. Pure.

import type { SessionLog, PlannedSession, SessionTemplate } from '../../models/training';
import { GOAL_GROWTH, growthPer, type GrowthChoice } from '../../data/goalGrowth';
import { addDays, daysBetween, formatDateNL, mondayOfWeek } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { logSport } from '../history/sports';
import { raceForecastText } from '../../text/raceForecast';
import { startText } from '../../text/start';
import { inDutch } from '../../text/language';
import { runsInUsualWeek } from './raceLeadInOffer';
import { outlookWeeksSaid, raceOutlook } from './racePaces';
import { formatRaceTime, PREDICTION_SPREAD } from './racePrediction';

const HABIT_WEEKS = 8;
const HABIT_MIN_WEEKS = 3;
// Below this share of the runs in the plan, running more often is what helps most.
const ENOUGH_RUNS = 0.8;
// Below this share the app never says that the goal time comes by itself (estimate).
const TOO_FEW_RUNS = 0.5;
// Closer to the race than this, nothing you change still helps, and a test costs fresh legs (estimate).
const LAST_WEEKS = 3;
export const OLD_TEST_WEEKS = 8;
// Shorter races are said on the clock, because a whole minute is too coarse there.
const WHOLE_MINUTES_FROM_KM = 8;

export interface RunHabit {
  /** Runs a week over the last eight weeks, or since your first run. */
  done: number;
  /** Runs in a usual week of the plan. */
  planned: number;
}

/** Undefined with fewer than three weeks of runs, or without runs in the plan. */
export function runHabit(logs: readonly SessionLog[], planned: readonly PlannedSession[], templates: readonly SessionTemplate[], raceDate: string, today: string): RunHabit | undefined {
  const runs = logs.filter((l) => logSport(l) === 'running' && l.completedDate <= today).map((l) => l.completedDate).sort();
  if (runs.length === 0) return undefined;
  const weeks = Math.min(HABIT_WEEKS, (daysBetween(runs[0], today) + 1) / 7);
  const perWeek = runsInUsualWeek(planned, templates, mondayOfWeek(raceDate), today);
  if (weeks < HABIT_MIN_WEEKS || perWeek === 0) return undefined;
  const since = addDays(today, -7 * HABIT_WEEKS);
  return { done: runs.filter((d) => d > since).length / weeks, planned: perWeek };
}

type ForecastVerdict = 'beyond' | 'edge' | 'withAll' | 'solid';

export interface RaceForecast {
  fast: number;
  slow: number;
  verdict: ForecastVerdict;
  /** The same range in parts, for a screen that shows it large. */
  ends: RangeEnds;
  /** "Op 6 maart: ongeveer 51 tot 55 minuten." */
  range: string;
  /** Whether the goal time is realistic, with why. */
  goal: string;
  /** Range and answer in few words, for the card. */
  short: string;
  /** What the two ends stand for. */
  restsOn: string;
  habit?: RunHabit;
  /** What helps most now; absent while the app does not know how often you run, and in the last weeks. */
  help?: string;
}

export interface ForecastInput {
  expectedMinutes: number;
  targetMinutes: number;
  km: number;
  raceDate: string;
  today: string;
  testDate: string;
  /** The time you gave at the start, instead of a test. */
  said?: boolean;
  growth?: GrowthChoice;
  habit?: RunHabit;
}

interface RangeEnds { from: string; to: string; unit?: 'hours' | 'minutes' }

function rangeEnds(fast: number, slow: number, km: number): RangeEnds {
  if (km < WHOLE_MINUTES_FROM_KM) {
    const clock = (m: number) => formatRaceTime(Math.round(m * 6) / 6);
    return { from: clock(fast), to: clock(slow) };
  }
  const [from, to] = [Math.floor(fast), Math.ceil(slow)];
  if (fast < 60) return { from: String(from), to: String(to), unit: 'minutes' };
  const hours = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  return { from: hours(from), to: hours(to), unit: 'hours' };
}

export const testAgeWeeks = (testDate: string, today: string): number => Math.floor(daysBetween(testDate, today) / 7);

/** Undefined on race day and later: then there is nothing left to expect. */
export function raceForecast(i: ForecastInput): RaceForecast | undefined {
  const weeks = daysBetween(i.today, i.raceDate) / 7;
  if (weeks <= 0) return undefined;
  const outlook = raceOutlook(i.expectedMinutes, i.targetMinutes, weeks, i.growth);
  const share = i.habit ? Math.min(1, i.habit.done / i.habit.planned) : 1;
  const fast = outlook.atRaceDay;
  // Two tests differ this much by themselves, so the range is never narrower.
  const spread = fast * (1 + PREDICTION_SPREAD);
  const asNow = i.expectedMinutes * Math.pow(1 - growthPer(GOAL_GROWTH.run, 'careful') * share, weeks);
  const slow = Math.max(asNow, spread);
  const verdict: ForecastVerdict = !outlook.holds ? 'beyond' : i.targetMinutes < fast ? 'edge' : i.targetMinutes < slow || share < TOO_FEW_RUNS ? 'withAll' : 'solid';
  const goal = formatRaceTime(i.targetMinutes);
  const said = outlookWeeksSaid(outlook);
  const day = formatDateNL(i.raceDate).replace(/ \d{4}$/, '');
  const parts = rangeEnds(fast, slow, i.km);
  const ends = parts.unit === 'minutes' ? raceForecastText.minutes(Number(parts.from), Number(parts.to)) : raceForecastText[parts.unit ?? 'range'](parts.from, parts.to);
  const done = i.habit && formatNumberNL(i.habit.done, 1);
  const often = i.habit && share < ENOUGH_RUNS ? i.habit : undefined;
  return {
    fast, slow, verdict, ends: parts, ...(i.habit ? { habit: i.habit } : {}),
    range: raceForecastText.onDay(day, ends),
    goal: verdict === 'beyond' ? raceForecastText.verdict.beyond(goal, said.need, said.left)
      : verdict === 'solid' && !i.habit ? raceForecastText.short.solid(goal) : raceForecastText.verdict[verdict](goal),
    short: `${raceForecastText.onDayShort(day, ends)} ${raceForecastText.short[verdict](goal)}`,
    restsOn: asNow <= spread ? raceForecastText.restsOnSpread : often ? raceForecastText.restsOnRuns : raceForecastText.restsOnGrowth,
    help: weeks < LAST_WEEKS ? undefined
      : often && done ? raceForecastText.help.often(done, often.planned)
      : testAgeWeeks(i.testDate, i.today) >= OLD_TEST_WEEKS ? (i.said ? inDutch(() => startText.time.old) : raceForecastText.help.test)
      : i.habit ? raceForecastText.help.keep : undefined,
  };
}
