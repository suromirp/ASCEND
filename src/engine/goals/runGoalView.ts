// What the screen of a running goal shows: the expected time, the road to the race, the calmer days before it and what
// Akkoord changes. It reads the proposal, so every number is one that is stored after Akkoord. The goal time is yours:
// the app only says how realistic it is. Decision: ascend-admin/docs/decisions/2026-12-24-one-screen-for-a-running-goal.md. Pure.

import { buildWeeksFor, RACE_KM } from '../../data/goalKinds';
import { resolveGrowthChoice } from '../../data/goalGrowth';
import type { GoalDetails, GoalMilestone, TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { raceForecastText } from '../../text/raceForecast';
import { runGoalText } from '../../text/runGoal';
import { addDays, daysBetween, formatDayMonthNL, formatWeekdayDateNL, formatWeekdayDayMonthNL, isoWeekday } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { raceLadderOf, type LadderSettings } from '../running/ladderRaces';
import { plannedRaceMinutes } from '../running/raceMinutes';
import { raceBlocks } from '../running/raceBlock';
import { raceForecast, runHabit, type RaceForecast } from '../running/raceForecast';
import { formatRaceTime } from '../running/racePrediction';
import { calmFrom } from '../running/raceRoad';
import type { RunRoad } from '../running/runRoad';
import { judgmentOptions, type TestJudgmentSettings } from '../running/testJudgment';
import type { ChangeCounts } from '../planning/changeCounts';
import { resolveGapMoments } from '../planning/gapMoments';
import { conflictsForGoals } from './goalConflicts';
import { buildGoalDraft, suggestPriority } from './goalDraft';
import { mainGoal } from './mainGoal';
import { expectedRaceTime } from './raceReadiness';

// So far past the advised weeks a new goal looks for a day that fits beside the others.
const LATER_WEEKS = 26;

/**
 * The first Sunday that leaves the advised weeks and fits beside your other goals: the day a new goal opens on. It stays
 * yours to change. Without such a day it is the first one, and the screen says what clashes.
 */
export function firstRaceDay(details: GoalDetails, today: string, others: readonly TrainingGoal[] = [], milestoneGoalIds: ReadonlySet<string> = new Set()): string {
  const day = addDays(today, 7 * buildWeeksFor('run_race', details).recommended.value);
  const first = addDays(day, 7 - isoWeekday(day));
  const main = mainGoal([...others], milestoneGoalIds)?.id;
  const order = others.reduce((most, g, i) => Math.max(most, (g.order ?? i) + 1), 0);
  const fits = (date: string) => {
    const priority = suggestPriority(others, date, main, { tile: 'run_race', details });
    const goal = buildGoalDraft({ id: NEW_GOAL, now: today, tile: 'run_race', details, date, name: '', priority, order });
    // Not on a day that leaves no room for a build-up.
    return priority !== 'verkenning' && !conflictsForGoals([...others, goal], milestoneGoalIds, today).some((c) => c.goalId === NEW_GOAL || c.otherGoalId === NEW_GOAL);
  };
  return Array.from({ length: LATER_WEEKS + 1 }, (_, n) => addDays(first, 7 * n)).find(fits) ?? first;
}
const NEW_GOAL = 'new';

export const raceKm = (details: GoalDetails): number | undefined => (details.variant && RACE_KM[details.variant]) || details.distanceKm;

export interface RunGoalFacts {
  details: GoalDetails;
  date: string | undefined;
  today: string;
  logs: SessionLog[];
  plannedSessions: readonly PlannedSession[];
  templates: SessionTemplate[];
  settings: TestJudgmentSettings & { goalGrowth?: unknown; gapMoments?: unknown };
  /** You said that you hardly trained lately: an older test says nothing about now. */
  beginner?: boolean;
  /** You walk and jog until the race: no test run comes before it. */
  noTestAhead?: boolean;
}

export interface ExpectedTime {
  status: 'ok' | 'none' | 'waiting' | 'other';
  forecast?: RaceForecast;
  /** What the time rests on. */
  test?: { km: number; minutes: number };
}

// The distances the goal page gives a time for too (raceReadiness.ts).
const TIMED = new Set([RACE_KM['5k'], RACE_KM['10k'], RACE_KM.half]);

export function expectedTime(f: RunGoalFacts): ExpectedTime {
  const km = raceKm(f.details);
  if (!km || !f.date || f.beginner) return { status: 'none' };
  if (!TIMED.has(km)) return { status: 'other' };
  const time = expectedRaceTime(f.logs, f.today, km, judgmentOptions(f.settings, f.templates));
  if (time.status !== 'ok') return { status: time.status };
  const { paces, minutes } = time;
  if (paces.doubtful) return { status: 'none' };
  // Without a goal time only the range is read, and that does not depend on it.
  const forecast = raceForecast({
    expectedMinutes: minutes, targetMinutes: f.details.targetMinutes ?? minutes, km, raceDate: f.date, today: f.today, testDate: paces.test.date,
    growth: resolveGrowthChoice(f.settings.goalGrowth), habit: runHabit(f.logs, f.plannedSessions, f.templates, f.date, f.today),
  });
  return forecast ? { status: 'ok', forecast, test: { km: paces.test.km, minutes: paces.test.minutes } } : { status: 'none' };
}

export interface RunHero {
  label: string;
  value: { number: string | number; unit?: string } | { word: string } | { state: string };
  caption?: string;
}

const kmText = (km: number) => formatNumberNL(km, Number.isInteger(km) ? 0 : 1);

export function runGoalHero(f: RunGoalFacts): RunHero {
  const text = runGoalText.hero;
  const { date, today, details } = f;
  if (!date) return { label: text.race, value: { state: text.noDay }, caption: text.pickDay };
  const day = `${formatWeekdayDateNL(date)}.`;
  const onDay = day.charAt(0).toUpperCase() + day.slice(1);
  if (date < today) return { label: text.race, value: { state: text.past }, caption: onDay };
  const time = expectedTime(f);
  if (time.forecast && time.test) {
    const { ends, verdict } = time.forecast;
    return {
      label: text.expected,
      value: { number: ends.from, unit: text.to[ends.unit ?? 'clock'](ends.to) },
      caption: details.targetMinutes && resolveGapMoments(f.settings.gapMoments) !== 'never' ? raceForecastText.short[verdict](formatRaceTime(details.targetMinutes)) : `${text.fromTest(kmText(time.test.km), formatRaceTime(time.test.minutes))} ${onDay}`,
    };
  }
  const days = daysBetween(today, date);
  const weeks = Math.ceil(days / 7);
  const why = time.status === 'waiting' ? text.waiting : time.status === 'other' ? text.otherDistance : f.beginner || f.noTestAhead ? undefined : text.noTest;
  return {
    label: text.toGo,
    value: days === 0 ? { word: text.today } : days < 14 ? { number: days, unit: text.days(days) } : { number: weeks, unit: text.weeks(weeks) },
    caption: why ? `${onDay} ${why}` : onDay,
  };
}

interface RoadChart {
  label: string;
  values: (number | null)[];
  startLabel: string;
  endLabel: string;
  axis: { start: string; end: string };
  goal?: number;
  lead: number;
  /** The easier weeks: dots beside the line, so the line shows how it builds up. */
  light: number[];
  planned: number;
  peak: { index: number; label: string };
  caption: string;
}

export interface RoadView {
  chart: RoadChart;
  longest: { minutes: number; day: string };
}

// A week clearly shorter than one of the three before it.
const LIGHT_SHARE = 0.9;
const LIGHT_LOOK_BACK = 3;
export const lightWeeks = (minutes: readonly (number | null)[]): number[] => minutes.flatMap((m, i) => {
  const before = Math.max(0, ...minutes.slice(Math.max(0, i - LIGHT_LOOK_BACK), i).map((v) => v ?? 0));
  return m !== null && m < LIGHT_SHARE * before ? [i] : [];
});

/** Walking and jogging up to the race. */
export const walksToRace = (road: RunRoad | undefined): boolean => !!road && !road.stops && road.weeks.at(-1)?.walkJog === true;

export function roadView(road: RunRoad, details: GoalDetails, forecast?: RaceForecast): RoadView | undefined {
  const text = runGoalText.road;
  const measured = road.weeks.filter((w): w is typeof w & { minutes: number; date: string } => w.minutes !== null);
  const first = measured.at(0);
  if (!first) return undefined;
  const top = measured.reduce((a, b) => (b.minutes > a.minutes ? b : a));
  const km = raceKm(details);
  const lastWalk = road.weeks.findLastIndex((w) => w.walkJog);
  const lead = lastWalk >= 1 ? lastWalk + 1 : 0;
  const lastWeek = road.weeks[road.weeks.length - 1].monday;
  const { stops } = road;
  const raceMinutes = forecast ? (forecast.fast + forecast.slow) / 2 : plannedRaceMinutes({ distanceKm: km, targetMinutes: details.targetMinutes });
  const later = road.planned < road.weeks.length;
  const light = lightWeeks(road.weeks.map((w) => w.minutes));
  const last = road.weeks.findLast((w, i): w is (typeof measured)[number] => w.minutes !== null && !light.includes(i)) ?? first;
  return {
    chart: {
      label: text.label(first.minutes, top.minutes, formatWeekdayDayMonthNL(road.raceDate)),
      values: road.weeks.map((w) => w.minutes),
      startLabel: `${first.minutes} min`,
      endLabel: stops || !km ? `${last.minutes} min` : text.race,
      axis: { start: text.now, end: formatDayMonthNL(stops ? addDays(lastWeek, 6) : road.raceDate) },
      ...(stops ? {} : { goal: raceMinutes }),
      lead,
      light,
      planned: road.planned,
      peak: { index: road.weeks.indexOf(top), label: `${top.minutes} min` },
      caption: [
        ...(lead > 0 ? [lead === road.weeks.length ? text.walkAll : text.walk(lead)] : []),
        ...(later && light.length > 0 ? [text.laterAndLight] : later ? [text.later] : light.length > 0 ? [text.light] : []),
      ].join(' '),
    },
    longest: { minutes: top.minutes, day: formatWeekdayDayMonthNL(top.date) },
  };
}

/** The days before the race in which the plan asks less. 0 for a race you just take part in, undefined when the race has no weeks of its own. */
export function calmerDays(goalId: string, facts: { goals: TrainingGoal[]; milestones: readonly Pick<GoalMilestone, 'goalId'>[]; settings: LadderSettings & { raceBuildUp?: unknown }; logs: readonly SessionLog[]; today: string }): number | undefined {
  const { goals, milestones, settings, logs, today } = facts;
  const main = mainGoal(goals, new Set(milestones.map((m) => m.goalId)))?.id;
  const block = raceBlocks(goals, main, undefined, today, { raceBuildUp: settings.raceBuildUp }).find((b) => b.goalId === goalId);
  if (!block) return undefined;
  if (block.priority === 'verkenning') return 0;
  return Math.max(0, daysBetween(calmFrom(block, !!raceLadderOf(settings, goals, logs, today)), block.raceDate));
}

/** Above the buttons: what Akkoord does. `lengths`: something gets another length that is not in the counts. `hikes`: hikes that stay on their day change too, `only` when nothing else does. */
export function afterAgreeLine({ near, later, onlyLengths }: ChangeCounts, { lengths, hikes }: { lengths: boolean; hikes?: 'only' | 'too' }): string {
  const text = runGoalText.bar;
  if (hikes === 'only') return text.hikes;
  if (near + later === 0) return lengths ? text.lengths : text.stays;
  if (onlyLengths && !hikes) return near === 0 ? text.lengthLater(later) : later === 0 ? text.lengthNear(near) : text.lengthBoth(near, later);
  return near === 0 ? text.later(later) : later === 0 ? text.near(near) : text.both(near, later);
}

const distanceKey = (details: GoalDetails) => `${details.variant} ${raceKm(details)}`;

/**
 * Your own changes to the goal. A goal time belongs to its distance: another distance empties it, and back on the
 * distance that is stored it is your stored time again.
 */
export function changedDetails(details: GoalDetails, patch: Partial<GoalDetails>, stored?: GoalDetails): GoalDetails {
  const next = { ...details, ...patch };
  if (distanceKey(next) === distanceKey(details)) return next;
  return { ...next, targetMinutes: stored && distanceKey(next) === distanceKey(stored) ? stored.targetMinutes : undefined };
}
