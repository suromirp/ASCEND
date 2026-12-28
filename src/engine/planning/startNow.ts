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
import { raceTimeText } from '../goals/raceTimeInput';
import { raceForecast } from '../running/raceForecast';
import { formatPaceRange, racePaces } from '../running/racePaces';
import { predictionRange } from '../running/racePrediction';
import { SAID_KM, type SaidRaceTime } from '../running/saidRaceTime';
import { sortPeriods } from '../week/leave';

/** Kilometres in an ordinary week. `longest` is the longest run such a week usually has, which the question opens on; `most` is all of it in one run. */
export const WEEK_KM = [
  { id: 'to10', longest: 5, most: 10 },
  { id: 'to20', longest: 8, most: 20 },
  { id: 'to30', longest: 12, most: 30 },
  { id: 'to45', longest: 15, most: 40 },
  { id: 'more', longest: 18, most: 40 },
] as const;
export type WeekKm = (typeof WEEK_KM)[number]['id'];
export const LEAST_KM = 1;

/** The longest hike of the last month, in the fewest minutes that answer stands for: too long a first hike does harm. */
export const HIKE_NOW = [
  { id: 'to2', minutes: 60 },
  { id: 'to4', minutes: 120 },
  { id: 'more', minutes: 240 },
] as const;
export type HikeNow = (typeof HIKE_NOW)[number]['id'];
// The hiking weekends read a hike of the last eight weeks (weekendHikes.ts#HIKE_DAYS), and they begin six weeks before
// the trek. Further away the answer would change nothing.
const HIKE_ASK_WEEKS = 14;
/** Whether what you hike now still decides something in the plan toward this day. */
export const hikeCounts = (goalDate: string | undefined, today: string): boolean => !!goalDate && goalDate <= addDays(today, 7 * HIKE_ASK_WEEKS);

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

const clockOf = (minutes: number): string => raceTimeText(minutes).replace(/^(\d+:\d\d):00$/, '$1');
/** A time without more precision than an estimate has: whole minutes from an hour on, else ten seconds. */
export const aboutTime = (minutes: number): string => clockOf(minutes >= 60 ? Math.round(minutes) : Math.round(minutes * 6) / 6);

/** What you said about your runs, as the proposal repeats it. */
export function runLines(answers: Pick<NowAnswers, 'weekKm' | 'longestKm' | 'recent' | 'goalMinutes'>, km: number, date: string | undefined, today: string): string[] {
  const { weekKm, longestKm, recent, goalMinutes } = answers;
  const range = startRange({ recent, goalMinutes, km, date, today });
  const paces = recent && racePaces([{ ...recent, date: today }], km);
  return inDutch(() => {
    const { run, time } = startText;
    const goal = goalMinutes === undefined ? undefined : clockOf(goalMinutes);
    return [
      ...(weekKm && longestKm !== undefined ? [run.now(run[weekKm], run.km(longestKm))] : []),
      ...(recent && paces ? [time.easy(recent.km === SAID_KM[2] ? time.halfFull : run.km(recent.km), clockOf(recent.minutes), formatPaceRange(paces.easy))] : []),
      ...(!goal ? [] : [range ? time.aim[range.tooFast ? 'fast' : 'ok'](goal, aboutTime(range.from), aboutTime(range.to)) : time.aim.only(goal)]),
    ];
  });
}

/** What strength at home means for the plan. `asked` without `home`: a period of your own is in the way. */
export function homeLines({ asked, home, sessions, today }: { asked: boolean; home?: LeavePeriod[]; sessions: number; today: string }): string[] {
  if (!asked) return [];
  const last = home?.find((p) => p.noGym?.strength === 'bodyweight' && p.noGym.amount === 'normal' && p.endDate >= today);
  return inDutch(() => (last ? [startText.place.line(formatDateNL(last.endDate)), ...(sessions > 1 ? [startText.place.apart] : [])] : [startText.place.own]));
}

export type StartComplaint = NonNullable<ReturnType<typeof startComplaint>>;

/** What your pain does to the plan you are about to agree to. `advise`: the proposals of that complaint on a day. */
export function painLine(complaint: StartComplaint | undefined, today: string, starts: string, advise: (complaint: StartComplaint, day: string) => boolean): string[] {
  const spot = PAIN_SPOTS.find((s) => s === complaint?.bodyPart);
  if (!complaint || !spot || complaint.severity === 'licht') return [];
  const kind = advise(complaint, today) ? 'after' : starts > today && advise(complaint, starts) ? 'later' : 'kept';
  return inDutch(() => [startText.pain[kind](startText.pain.spots[spot].toLowerCase())]);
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
