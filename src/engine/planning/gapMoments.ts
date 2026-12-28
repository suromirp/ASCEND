// The gap to your target time, said at fixed moments and never as a question. Nothing here writes to the goal or
// asks anything. The sum is the one of the card on Ascend, never a second one, and whether the goal time is realistic
// comes from the same range (raceForecast.ts).

import type { TrainingGoal } from '../../models/goals';
import { type GrowthChoice } from '../../data/goalGrowth';
import { daysBetween, mondayOfWeek, addDays } from '../../utils/dates';
import { goalDetailsOf, isRaceGoal } from '../goals/goalLabels';
import { raceForecast, type RunHabit } from '../running/raceForecast';
import { formatPace, raceOutlook, type RaceOutlook, type RacePaces } from '../running/racePaces';
import { formatRaceTime, RIEGEL_MAX_KM, TEST_NOISE } from '../running/racePrediction';
import { startText } from '../../text/start';
import { inDutch } from '../../text/language';
import { RACE_BLOCK_WEEKS } from '../running/raceBlock';

// Absent or unknown means at the fixed moments, the advice.
export type GapMode = 'moments' | 'setting' | 'never';
export const resolveGapMoments = (v: unknown): GapMode => (v === 'setting' || v === 'never' ? v : 'moments');

// A shift larger than the noise between two tests says something new. This is not PREDICTION_SPREAD, which decides
// what the card calls "past".
export const GAP_NEWS_SHIFT = TEST_NOISE;

export interface GapGoal {
  goalId: string;
  km: number;
  targetMinutes: number;
  raceDate: string;
}


/**
 * The next active running race with a distance, a target time and a date to come. The same conditions as the card
 * on Ascend, or the two would speak about different goals.
 */
export function gapGoalOf(goals: readonly TrainingGoal[], today: string): GapGoal | undefined {
  const found = goals
    .filter((g) => g.status === 'active' && !!g.targetDate && g.targetDate > today && isRaceGoal(g))
    .map((g) => ({ g, d: goalDetailsOf(g) }))
    .filter(({ d }) => !!d.targetMinutes && !!d.distanceKm && d.distanceKm <= RIEGEL_MAX_KM && (d.variant === '5k' || d.variant === '10k' || d.variant === 'half'))
    .sort((a, b) => (a.g.targetDate ?? '').localeCompare(b.g.targetDate ?? ''))[0];
  if (!found) return undefined;
  return { goalId: found.g.id, km: found.d.distanceKm as number, targetMinutes: found.d.targetMinutes as number, raceDate: found.g.targetDate as string };
}

interface Outlooked { expected: number; outlook: RaceOutlook }

// Undefined for a doubtful test, which waits for an answer, and when no weeks are left.
function outlookOf(paces: RacePaces | undefined, target: number, raceDate: string, today: string, growth: GrowthChoice): Outlooked | undefined {
  if (!paces?.race || paces.doubtful) return undefined;
  const weeks = daysBetween(today, raceDate) / 7;
  if (weeks <= 0) return undefined;
  return { expected: paces.race.minutes, outlook: raceOutlook(paces.race.minutes, target, weeks, growth) };
}

export interface GapInput {
  paces: RacePaces | undefined;
  km: number;
  targetMinutes: number | undefined;
  raceDate: string | undefined;
  today: string;
  growth: GrowthChoice;
  habit?: RunHabit;
  // After a short night the sentences about a new test and about race pace stay away.
  afterShortNight?: boolean;
}

// The same range as the card on Ascend.
const forecastOf = (i: GapInput, expectedMinutes: number) => (i.targetMinutes && i.raceDate && i.paces
  ? raceForecast({ expectedMinutes, targetMinutes: i.targetMinutes, km: i.km, raceDate: i.raceDate, today: i.today, testDate: i.paces.test.date, said: i.paces.test.basis === 'said', growth: i.growth, habit: i.habit })
  : undefined);

/**
 * Below the field of the target time. Only when the target lies outside the band; inside it there is nothing to
 * say.
 */
export function setTimeSentence(i: GapInput): string | undefined {
  if (!i.targetMinutes || !i.raceDate) return undefined;
  const o = outlookOf(i.paces, i.targetMinutes, i.raceDate, i.today, i.growth);
  if (!o || o.outlook.holds) return undefined;
  const f = forecastOf(i, o.expected);
  return f && `Je verwachte tijd nu is ${formatRaceTime(o.expected)}. ${f.range} ${f.goal} Je doeltijd blijft zoals jij hem kiest.`;
}

export interface NewTestInput extends GapInput {
  // The same calculation without the new test.
  previous: RacePaces | undefined;
}

/**
 * Only when the test says something new: the expected time gets faster by more than the noise while the target is
 * still outside the band, or the target comes inside the band. A slower or equal test gives nothing.
 */
export function newTestSentence(i: NewTestInput): string | undefined {
  if (i.afterShortNight || !i.targetMinutes || !i.raceDate) return undefined;
  const now = outlookOf(i.paces, i.targetMinutes, i.raceDate, i.today, i.growth);
  const before = outlookOf(i.previous, i.targetMinutes, i.raceDate, i.today, i.growth);
  if (!now || !before) return undefined;
  const diff = before.expected - now.expected;
  if (diff <= 0) return undefined;
  const faster = diff / before.expected > GAP_NEWS_SHIFT;
  const entersBand = !before.outlook.holds && now.outlook.holds;
  if (!((faster && !now.outlook.holds) || entersBand)) return undefined;
  return `Deze test zet je verwachte tijd op ${formatRaceTime(now.expected)}, ${formatRaceTime(diff)} sneller dan ${i.previous?.test.basis === 'said' ? inDutch(() => startText.time.source.said) : 'de vorige'}. ${forecastOf(i, now.expected)?.range ?? ''}`.trim();
}

/**
 * From the race block on, race pace follows your expected time and not a target far ahead of it. Text only: the
 * plan, the workouts and the paces of your training do not change. `paces` must be for the distance of the goal;
 * `date` is the day of the training.
 */
export function racePaceSentence(i: { goal: GapGoal | undefined; paces: RacePaces | undefined; date: string; afterShortNight?: boolean }): string | undefined {
  const g = i.goal;
  if (i.afterShortNight || !g || !i.paces?.race || i.paces.doubtful) return undefined;
  const blockStart = addDays(mondayOfWeek(g.raceDate), -7 * RACE_BLOCK_WEEKS);
  if (i.date < blockStart || i.date > g.raceDate) return undefined;
  const km = String(Math.round(g.km * 10) / 10).replace('.', ',');
  const expected = i.paces.race.minutes;
  return `Wedstrijdtempo op je verwachte tijd: ${formatRaceTime(expected)} op ${km} km, ongeveer ${formatPace((expected * 60) / g.km)} per km.`;
}
