// What you do and feel at this moment, as the start asks it: the kilometres you run, a recent time, the length of your
// hikes, how heavy a day of the trek is, where you do strength and what hurts. Turned into what the plan already
// reads. Decision: ascend-admin/docs/decisions/2026-12-28-start-asks-what-you-do-now.md. Pure.

import { EXAMPLE_TREK_DAYS, type TrekDayKind } from '../../data/trekDays';
import type { GoalDetails, TrainingGoal } from '../../models/goals';
import type { InjuryNote } from '../../models/injury';
import type { LeavePeriod } from '../../models/leave';
import { startText } from '../../text/start';
import { inDutch } from '../../text/language';
import { addDays, formatDateNL } from '../../utils/dates';
import { painSeverity } from '../body/painComplaint';
import { expectedRaceTime } from '../goals/raceReadiness';
import { requirementsFromDetails } from '../goals/goalReadiness';
import { exampleRoute, packFor } from '../goals/trekGoalView';
import { kindForShelter, SHELTER_ADVICE, type TrekShelter } from '../route/trekShelter';
import type { RunNow } from '../running/ownRunStart';
import { raceForecast } from '../running/raceForecast';
import { predictionRange } from '../running/racePrediction';
import type { SaidRaceTime } from '../running/saidRaceTime';
import { sortPeriods } from '../week/leave';

/** Kilometres in an ordinary week. `longest` is the longest run such a week usually has, which the question opens on. */
export const WEEK_KM = [
  { id: 'to10', longest: 5 },
  { id: 'to20', longest: 8 },
  { id: 'to30', longest: 12 },
  { id: 'to45', longest: 15 },
  { id: 'more', longest: 18 },
] as const;
export type WeekKm = (typeof WEEK_KM)[number]['id'];
export const LONGEST_KM = { least: 1, most: 40 } as const;

/** The longest hike of the last month, in the fewest minutes that answer stands for: too long a first hike does harm. */
export const HIKE_NOW = [
  { id: 'to1', minutes: 45 },
  { id: 'to2', minutes: 60 },
  { id: 'to4', minutes: 120 },
  { id: 'more', minutes: 240 },
] as const;
export type HikeNow = (typeof HIKE_NOW)[number]['id'];
export const hikeMinutes = (answer: HikeNow | undefined): number => HIKE_NOW.find((h) => h.id === answer)?.minutes ?? 0;

/** The spots of the question, with the names Lichaam has (data/bodyAreas.ts). */
export const PAIN_SPOTS = ['Knie', 'Enkel', 'Scheen', 'Heup', 'Onderrug', 'Schouder'] as const;
type PainSpot = (typeof PAIN_SPOTS)[number];

export interface NowAnswers {
  weekKm?: WeekKm;
  longestKm?: number;
  /** The distance of a time you still have to fill in. */
  recentKm?: number;
  /** A time of the last three months. */
  recent?: Pick<SaidRaceTime, 'km' | 'minutes'>;
  goalMinutes?: number;
  trekDay?: TrekDayKind;
  trekDays?: number;
  hikeNow?: HikeNow;
  strengthPlace?: 'gym' | 'home';
  /** `spot` undefined is "Nee". */
  pain?: { spot?: PainSpot; score: number };
}

// Below this the plan starts with walking and jogging: about half an hour.
const RUNS_FROM_KM = 5;
// Rather a fast pace than a slow one: the same kilometres then give fewer minutes, so the first runs are never too long.
const MINUTES_PER_KM = 6;
const LONG_FROM_MINUTES = 90;
const HOUR_FROM_MINUTES = 50;
const MANY_KM: ReadonlySet<WeekKm | undefined> = new Set<WeekKm>(['to45', 'more']);

/** The minutes of your longest run, for a plan that counts in minutes. */
export const runMinutes = (longestKm: number | undefined): number | undefined =>
  (longestKm === undefined ? undefined : Math.min(240, Math.round((longestKm * MINUTES_PER_KM) / 5) * 5));

/** The answer the week is chosen on. Who runs many kilometres gets the week of somebody who runs long. */
export function runNowFrom({ weekKm, longestKm }: Pick<NowAnswers, 'weekKm' | 'longestKm'>): RunNow | undefined {
  const minutes = runMinutes(longestKm);
  if (minutes === undefined || longestKm === undefined) return undefined;
  if (longestKm < RUNS_FROM_KM) return 'none';
  if (minutes >= LONG_FROM_MINUTES || MANY_KM.has(weekKm)) return 'long';
  return minutes >= HOUR_FROM_MINUTES ? 'hour' : 'short';
}

/** The trek with the example of a day that you chose, as the screen of a trek stores it. */
export function withTrekDay(goal: TrainingGoal, { trekDay, trekDays }: Pick<NowAnswers, 'trekDay' | 'trekDays'>, shelter: TrekShelter = SHELTER_ADVICE): TrainingGoal {
  if (!trekDay) return goal;
  const days = trekDays ?? EXAMPLE_TREK_DAYS;
  const details: GoalDetails = { ...goal.details, days, ...exampleRoute(trekDay, days), packKg: packFor(shelter) };
  return {
    ...goal, details, execution: 'stages',
    requirements: requirementsFromDetails(kindForShelter(shelter), details).map((r) => ({ ...r, id: `req-${goal.id}-${r.kind}`, discipline: 'hiking' })),
  };
}

// As long as a period may be (engine/week/leave.ts), in whole weeks.
const HOME_WEEKS = 12;

/** Strength at home with your own weight: a period without a gym in which the runs stay as planned. */
export function homeStrength(startDate: string, periods: readonly LeavePeriod[], newId: string): LeavePeriod[] | undefined {
  const endDate = addDays(startDate, 7 * HOME_WEEKS - 1);
  // A period of your own already says what these days are.
  if (periods.some((p) => p.startDate <= endDate && p.endDate >= startDate)) return undefined;
  return sortPeriods([...periods, { id: newId, kind: 'no_gym', startDate, endDate, noGym: { amount: 'normal', strength: 'bodyweight', hills: false } }]);
}

/** Your answer as a complaint on Lichaam. Undefined without pain. */
export function startComplaint(pain: NowAnswers['pain'], today: string): Omit<InjuryNote, 'id'> | undefined {
  if (!pain?.spot || pain.score <= 0) return undefined;
  return { date: today, bodyPart: pain.spot, severity: painSeverity({ area: pain.spot, score: pain.score }) ?? 'licht' };
}

/** What these answers add to the lines of the proposal. */
export function nowLines({ home, pain, today }: { home?: LeavePeriod[]; pain?: NowAnswers['pain']; today: string }): string[] {
  const complaint = startComplaint(pain, today);
  const last = home?.find((p) => p.noGym?.strength === 'bodyweight' && p.noGym.amount === 'normal' && p.endDate >= today);
  return inDutch(() => [
    ...(last ? [startText.place.line(formatDateNL(last.endDate))] : []),
    ...(complaint && complaint.severity !== 'licht' && pain?.spot ? [startText.pain.after(startText.pain.spots[pain.spot].toLowerCase())] : []),
  ]);
}

export interface StartRange {
  from: number;
  to: number;
  /** The goal time is faster than the plan brings you. */
  tooFast: boolean;
}

/** What your recent time makes possible on the day of the race. Undefined without a time, and past a half marathon. */
export function startRange({ recent, goalMinutes, km, date, today }: Pick<NowAnswers, 'recent' | 'goalMinutes'> & { km: number; date?: string; today: string }): StartRange | undefined {
  const time = recent && expectedRaceTime([], today, km, { said: { ...recent, date: today } });
  if (!time || time.status !== 'ok') return undefined;
  const forecast = date ? raceForecast({ expectedMinutes: time.minutes, targetMinutes: goalMinutes ?? time.minutes, km, raceDate: date, today, testDate: today }) : undefined;
  const [from, to] = forecast ? [forecast.fast, forecast.slow] : predictionRange(time.minutes);
  return { from, to, tooFast: goalMinutes !== undefined && goalMinutes < from };
}
