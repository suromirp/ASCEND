// Readiness with a time limit (a day hike) or a cutoff (an ultra): what your own long days predict, against the limit
// minus a margin. Within it is 100%, otherwise the gap counts in weeks of work (goalGap.ts). Both predictions are
// weaker than a test run, and the sentence says so. There is no growth band up to the goal day on top, because that
// would be false precision. Without enough days of your own there is one honest line and no meter.

import type { TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { GOAL_GROWTH, LIMIT_MARGINS, growthPer, type GrowthChoice, type LimitMarginChoice } from '../../data/goalGrowth';
import { addDays, localDateOf } from '../../utils/dates';
import { computeGoalReadiness, readinessInputOf, type ExternalValue, type GoalReadiness } from './goalReadiness';
import { fillFromWeeks, weeksOfWork } from './goalGap';
import { estimatedHikingMinutes } from './goalRoute';
import { logSport } from '../history/sports';
import { descentOf } from './standing';
import { hoursMinutes } from '../../utils/hoursMinutes';

const LIMIT_WINDOW_DAYS = 56;
const LIMIT_MIN_MINUTES = 90;
const LIMIT_MIN_HIKES = 3;
// Riegel exponents for a trail run: up to three hours (Vickers and Vertosick 2016, moderate evidence) and above
// (derived, weak evidence).
const TRAIL_EXPONENT = 1.06;
const TRAIL_EXPONENT_LONG = 1.15;
const TRAIL_LONG_MINUTES = 180;

export const NEED_HIKES_LINE = 'Na drie lange wandelingen is je tempo te schatten.';
export const NEED_LONG_RUN_LINE = 'Na een lange loop of wandeling van minstens anderhalf uur is je tempo te schatten.';

const dataOf = (l: SessionLog) => l.outdoorData ?? l.cardioData;
const kmOf = (l: SessionLog): number => dataOf(l)?.distanceKm ?? 0;
const gainOf = (l: SessionLog): number => {
  const d = dataOf(l);
  return d && !d.estimatedElevation ? d.elevationGainM ?? 0 : 0;
};
const isHike = (l: SessionLog): boolean => {
  const sport = logSport(l);
  return sport === 'hiking' || (sport === undefined && (l.type === 'hiking' || l.type === 'adventure'));
};
const isRun = (l: SessionLog): boolean => logSport(l) === 'running';

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// The median of your own time over the DIN time, or undefined with too few hikes.
function dinFactor(logs: SessionLog[], date: string): number | undefined {
  const since = addDays(date, -LIMIT_WINDOW_DAYS);
  const ratios = logs
    .filter((l) => l.completedDate >= since && l.completedDate <= date && isHike(l) && l.durationMinutes >= LIMIT_MIN_MINUTES && kmOf(l) > 0)
    .map((l) => l.durationMinutes / estimatedHikingMinutes(kmOf(l), gainOf(l), descentOf(l)));
  return ratios.length >= LIMIT_MIN_HIKES ? median(ratios) : undefined;
}

// Pace per effort kilometre (kilometres plus the climb divided by 100) of your best run or hike, with the time of
// that day.
function bestEffortPace(logs: SessionLog[], date: string): { pace: number; minutes: number; effortKm: number; sport: 'run' | 'hike' } | undefined {
  const since = addDays(date, -LIMIT_WINDOW_DAYS);
  let best: { pace: number; minutes: number; effortKm: number; sport: 'run' | 'hike' } | undefined;
  for (const l of logs) {
    if (l.completedDate < since || l.completedDate > date || !(isHike(l) || isRun(l)) || l.durationMinutes < LIMIT_MIN_MINUTES) continue;
    const effortKm = kmOf(l) + gainOf(l) / 100;
    if (kmOf(l) <= 0 || effortKm <= 0) continue;
    const pace = l.durationMinutes / effortKm;
    if (!best || pace < best.pace) best = { pace, minutes: l.durationMinutes, effortKm, sport: isRun(l) ? 'run' : 'hike' };
  }
  return best;
}

/** Extends a time with a Riegel exponent that goes up above three hours. */
export function stretchTime(minutes: number, ratio: number): number {
  if (!(minutes > 0) || !(ratio > 0)) return minutes;
  if (minutes >= TRAIL_LONG_MINUTES) return minutes * Math.pow(ratio, TRAIL_EXPONENT_LONG);
  const at180 = Math.pow(TRAIL_LONG_MINUTES / minutes, 1 / TRAIL_EXPONENT);
  return ratio <= at180 ? minutes * Math.pow(ratio, TRAIL_EXPONENT) : TRAIL_LONG_MINUTES * Math.pow(ratio / at180, TRAIL_EXPONENT_LONG);
}

interface LimitRead {
  kind: 'hike' | 'trail';
  expected: number;
  limit: number;
  edge: number;
  weeks: number;
  share: number;
  text: string;
  /** What the estimate is next to the limit. */
  line: string;
}

export type LimitResult = { read: LimitRead } | { need: string } | undefined;

export interface LimitChoices {
  growth?: GrowthChoice;
  margin?: LimitMarginChoice;
}

/** The time limit of a day hike or the cutoff of an ultra, in minutes; undefined when this goal has none. */
export function timeLimitOf(goal: TrainingGoal): number | undefined {
  const d = goal.details;
  if (!d) return undefined;
  if (goal.kind === 'day_hike') return d.timeLimitMinutes && d.timeLimitMinutes > 0 ? d.timeLimitMinutes : undefined;
  // A cutoff belongs to an ultra, as in the goal form.
  const ultra = goal.kind === 'trail' && d.variant === 'ultra';
  return ultra && d.cutoffMinutes && d.cutoffMinutes > 0 ? d.cutoffMinutes : undefined;
}

export function readLimit(goal: TrainingGoal, logs: SessionLog[], date: string, choices: LimitChoices = {}): LimitResult {
  const d = goal.details;
  if (!d) return undefined;
  const limit = timeLimitOf(goal);
  if (limit === undefined) return undefined;
  const hike = goal.kind === 'day_hike';
  let expected: number;
  let refSport: 'run' | 'hike' | undefined;
  if (hike) {
    if (!d.distanceKm) return { need: 'Vul de afstand van je dag in, dan staat je tempo naast je tijdslimiet.' };
    const factor = dinFactor(logs, date);
    if (factor === undefined) return { need: NEED_HIKES_LINE };
    expected = estimatedHikingMinutes(d.distanceKm, d.gainM ?? 0, d.lossM ?? 0) * factor;
  } else {
    if (!d.distanceKm) return { need: 'Vul de afstand van je wedstrijd in, dan staat je tempo naast je cutoff.' };
    const ref = bestEffortPace(logs, date);
    if (!ref) return { need: NEED_LONG_RUN_LINE };
    const raceEffort = d.distanceKm + (d.gainM ?? 0) / 100;
    refSport = ref.sport;
    expected = stretchTime(ref.minutes, raceEffort / ref.effortKm);
  }
  const margin = LIMIT_MARGINS[choices.margin ?? 'ten'];
  const edge = limit * (1 - margin);
  const weeks = weeksOfWork({ now: expected, need: edge, lowerIsBetter: true, weeklyGain: growthPer(GOAL_GROWTH[hike ? 'walk' : 'trail'], choices.growth) });
  const name = hike ? 'tijdslimiet' : 'cutoff';
  const kind = hike ? 'je wandelingen' : refSport === 'run' ? 'je lange lopen' : 'je lange wandelingen';
  const marginText = margin > 0 ? `met ${Math.round(margin * 100)}% marge ligt de grens op ${hoursMinutes(edge)} uur` : 'zonder marge is de limiet zelf de grens';
  return {
    read: {
      kind: hike ? 'hike' : 'trail', expected, limit, edge, weeks, share: fillFromWeeks(weeks),
      text: `${hoursMinutes(expected)} uur verwacht, ${name} ${hoursMinutes(limit)} uur`,
      line: `${kind[0].toUpperCase()}${kind.slice(1)} passen bij ongeveer ${hoursMinutes(expected)} uur; de ${name} is ${hoursMinutes(limit)} uur, ${marginText}. Een schatting uit je eigen dagen, minder zeker dan een testloop.`,
    },
  };
}

export interface LimitReadinessOptions extends LimitChoices {
  naming: { the: string; your: string };
  since?: string;
}

/** For a day hike or a trail run. Without a limit or a cutoff it is the plain computeGoalReadiness. */
export function computeLimitReadiness(goal: TrainingGoal, logs: SessionLog[], today: string, options: LimitReadinessOptions): GoalReadiness | undefined {
  const input = readinessInputOf(goal);
  if (!input) return undefined;
  const external = (id: string, date: string): ExternalValue | undefined => {
    if (id !== 'tempo') return undefined;
    const res = readLimit(goal, logs, date, options);
    return res && 'read' in res ? { share: res.read.share, text: res.read.text } : undefined;
  };
  const r = computeGoalReadiness(input, logs, today, { naming: options.naming, since: options.since ?? localDateOf(goal.createdAt), external });
  const now = readLimit(goal, logs, today, options);
  if (!now) return r;
  const line = 'read' in now ? now.read.line : now.need;
  return { ...r, derivedNote: [r.derivedNote, line].filter(Boolean).join(' ') };
}
