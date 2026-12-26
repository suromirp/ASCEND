// The long run toward a running race (2026-10-26-planning-with-labels.md, 2026-10-26-long-run-growth.md).
// It grows 10% a week instead of per four week block, within the 110% brake on the longest run of 30 days
// (substitutions.ts; Frandsen 2025). After a race the race is no reference and the first week is at most
// half its distance. The pace of growth and that half are derived, not measured. Only a running goal as
// Top or Voortop. Pure.

import type { Program } from '../../models/program';
import type { TrainingGoal } from '../../models/goals';
import { effectivePriority, goalDetailsOf, isRaceGoal } from '../goals/goalLabels';
import { daysBetween } from '../../utils/dates';
import { plannedRaceMinutes } from './raceMinutes';
import { calmGoalDaysOn, LONG_CAP_SHORT_RACE, shortRaceDays } from './calmGoalDays';
import { raceBuildUpOn, taperRaceOf } from './raceBuildUp';

// Setting AppSettings.longRunGrowth. wave: per four week block. biweekly: at most 10% per two weeks.
// weekly (advice): 10% a week with the lighter week, peak every other week (Frandsen 2025; Nielsen 2014,
// up to 30% per two weeks no higher risk). firm: peak every week allowed. fast (advanced): up to 120% of
// the longest run of 30 days, outside the research, with a warning; the lighter
// week, the restart after a break, the pain brake and counting from what was really run stay.
export type LongRunGrowth = 'weekly' | 'biweekly' | 'wave' | 'firm' | 'fast';
const LONG_RUN_GROWTH_ADVICE: LongRunGrowth = 'weekly';
export const FAST_GROWTH_WARNING = 'Boven 10% langer dan je langste loop gaf in het grootste onderzoek ongeveer 64% meer kans op een overbelastingsblessure (Frandsen 2025).';

// Per choice: weeks per step, the step, alternating peak and the brake.
const GROWTH_SPEC: Record<Exclude<LongRunGrowth, 'wave'>, NonNullable<Program['runBuild']>> = {
  biweekly: { raceDate: '', stepWeeks: 2, peakMinutes: 0 },
  weekly: { raceDate: '', stepWeeks: 1, peakMinutes: 0 },
  firm: { raceDate: '', stepWeeks: 1, peakMinutes: 0, alternatePeak: false },
  fast: { raceDate: '', stepWeeks: 1, peakMinutes: 0, alternatePeak: false, stepPercent: 20, spikeLimit: 1.2 },
};

const WAVE_NO_ALTERNATION: NonNullable<Program['runBuild']> = { raceDate: '', stepWeeks: 1, peakMinutes: 0, alternatePeak: false };

/** Unknown becomes the advice. */
export function resolveLongRunGrowth(raw: unknown): LongRunGrowth {
  return raw === 'weekly' || raw === 'biweekly' || raw === 'wave' || raw === 'firm' || raw === 'fast' ? raw : LONG_RUN_GROWTH_ADVICE;
}

// The longest long run just before the race, per distance (minutes), the top of the range of the research;
// the existing peak of 120 stays at least.
const PEAK_BY_VARIANT: Record<string, number> = { '5k': 50, '10k': 75, half: 120, marathon: 180 };

function longRunPeakMinutes(variant: string | undefined): number {
  return (variant && PEAK_BY_VARIANT[variant]) || 0;
}

/** The build with what you agreed to. */
export const agreedRunBuild = (goals: TrainingGoal[], mainGoalId: string | undefined, today: string, settings: { longRunGrowth?: unknown; raceBuildUp?: unknown; calmGoalDays?: unknown }) =>
  programRunBuild(goals, mainGoalId, today, settings.longRunGrowth, raceBuildUpOn(settings), calmGoalDaysOn(settings));

/** The build of the program to the next Top or Voortop running race, also in a program to a trek: within
 * the 110% brake, the peak the larger of race and program peak. With `careful` (raceBuildUp.ts) it builds to the
 * longest race ahead, and every race on the way has its own taper. "Heel rustig" keeps the four week growth
 * but still tapers (taperOnly). With `calm` (calmGoalDays.ts) the long run toward a race of up to 10 km has a limit. */
export function programRunBuild(goals: TrainingGoal[], mainGoalId: string | undefined, today: string, growth: unknown = LONG_RUN_GROWTH_ADVICE, careful = false, calm = false): NonNullable<Program['runBuild']> | undefined {
  const choice = resolveLongRunGrowth(growth);
  // Without a race only the peak alternation reads the mark; the empty date makes readRunBuild ignore it.
  const ahead = goals
    .filter((g): g is TrainingGoal & { targetDate: string } => g.status === 'active' && !!g.targetDate && g.targetDate >= today && isRaceGoal(g))
    .filter((g) => effectivePriority(g, mainGoalId) !== 'verkenning')
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  const peakOf = (g: TrainingGoal) => longRunPeakMinutes(goalDetailsOf(g).variant);
  // The first one of the longest distance.
  const next = careful ? ahead.reduce<(typeof ahead)[number] | undefined>((most, g) => (!most || peakOf(g) > peakOf(most) ? g : most), undefined) : ahead[0];
  if (!next) return choice === 'weekly' || choice === 'biweekly' ? undefined : WAVE_NO_ALTERNATION;
  const peakMinutes = peakOf(next);
  const races = careful ? { races: ahead.map((g) => taperRaceOf(g, effectivePriority(g, mainGoalId) === 'top', peakOf(g), plannedRaceMinutes(goalDetailsOf(g)))) } : {};
  const short = calm ? shortRaceDays(goals, mainGoalId, today) : undefined;
  const cap = short ? { longCap: { minutes: LONG_CAP_SHORT_RACE, ...short } } : {};
  // Heel rustig: no gradual growth or peak alternation, but the taper before the race.
  if (choice === 'wave') return { ...WAVE_NO_ALTERNATION, raceDate: next.targetDate, peakMinutes, taperOnly: true, ...races, ...cap };
  return { ...GROWTH_SPEC[choice], raceDate: next.targetDate, peakMinutes, ...races, ...cap };
}

// After a race.

export interface RaceLogLike {
  completedDate: string;
  durationMinutes?: number;
  distanceKm?: number;
}

// Easy pace is slower than race pace, so half the distance takes more than half the race time. A starting
// value.
const EASY_PACE_SLOWER = 1.2;
const FIRST_WEEK_DAYS = 7;

/** Long run minutes in the first week after a race: at most half the race distance, taken calmer.
 * Undefined with too little data or when the week is over. */
export function longRunCapAfterRace(race: RaceLogLike, date: string): number | undefined {
  const after = daysBetween(race.completedDate, date);
  if (after < 1 || after > FIRST_WEEK_DAYS) return undefined;
  if (!(race.durationMinutes && race.durationMinutes > 0)) return undefined;
  return Math.max(15, Math.round((race.durationMinutes * 0.5 * EASY_PACE_SLOWER) / 5) * 5);
}
