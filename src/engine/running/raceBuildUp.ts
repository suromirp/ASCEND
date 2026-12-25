// The build-up around more than one race, and the taper of a race with the label Top. A plan from before these rules
// keeps the old ones until your "Akkoord" (AppSettings.raceBuildUp): on a goal proposal, or on the offer of
// planUpdateOffer.ts. Pure.

import type { TrainingGoal } from '../../models/goals';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { effectivePriority, goalDetailsOf, goalKindOf, goalRecoveryDays, goalTaperDays, isRaceGoal } from '../goals/goalLabels';

export const raceBuildUpConsent = { raceBuildUp: 'agreed' as const };
export const raceBuildUpOn = (settings: { raceBuildUp?: unknown } | undefined): boolean => settings?.raceBuildUp === 'agreed';

// The recovery after a marathon in a plan without the consent.
const MARATHON_RECOVERY_BEFORE = 10;

/** Days after a race without hard training, as this plan keeps them. */
export function raceRecoveryDays(goal: TrainingGoal, careful: boolean): number {
  const days = goalRecoveryDays(goal);
  const marathon = goalKindOf(goal) === 'run_race' && goalDetailsOf(goal).variant === 'marathon';
  return !careful && marathon ? Math.min(days, MARATHON_RECOVERY_BEFORE) : days;
}

/** The two parts of the taper of a Top: from `easeFrom` less volume, from `shortFrom` the short versions. The second is
 * never later than that of a Voortop, so a Top is never the busier one. */
export function topTaper(goal: TrainingGoal & { targetDate: string }): { easeFrom: string; shortFrom: string } {
  const raceWeek = mondayOfWeek(goal.targetDate);
  const short = addDays(goal.targetDate, -goalTaperDays(goal, 'voortop'));
  const shortFrom = short < raceWeek ? short : raceWeek;
  const ease = addDays(goal.targetDate, -goalTaperDays(goal, 'top'));
  return { easeFrom: ease < shortFrom ? ease : shortFrom, shortFrom };
}

/** A race with the days after it that are kept free of hard training. */
export interface RaceDays {
  date: string;
  recoveryDays: number;
}

/** What another race asks of this day: its own week up to the day itself, or a week that still has recovery in it. */
export function racePause(date: string, races: readonly RaceDays[]): 'race' | 'recovery' | undefined {
  const monday = mondayOfWeek(date);
  if (races.some((r) => r.recoveryDays > 0 && r.date < date && addDays(r.date, r.recoveryDays) >= monday)) return 'recovery';
  return races.some((r) => mondayOfWeek(r.date) === monday) ? 'race' : undefined;
}

/** The Mondays of the weeks with a test run. None in the week of a race or in the recovery after one: that race shows
 * where you stand. Two tests never stand in weeks that follow each other; the one of the first race stays. */
export function raceTestWeeks(blocks: readonly { raceDate: string; raceWeek: string }[], weeksBefore: readonly number[], races: readonly RaceDays[]): Set<string> {
  const weeks = new Set<string>();
  const paused = (monday: string) => races.some((r) => mondayOfWeek(r.date) === monday || (r.date < monday && addDays(r.date, r.recoveryDays) >= monday));
  for (const b of [...blocks].sort((a, c) => a.raceDate.localeCompare(c.raceDate))) {
    for (const n of weeksBefore) {
      const monday = addDays(b.raceWeek, -7 * n);
      if (!paused(monday) && !weeks.has(addDays(monday, -7)) && !weeks.has(addDays(monday, 7))) weeks.add(monday);
    }
  }
  return weeks;
}

// How long the long run is in the taper.

/** A race the long run tapers for, on the program (Program.runBuild). */
export interface TaperRace {
  date: string;
  /** The longest long run toward this distance. */
  peakMinutes: number;
  /** Days before the race in which the long run is shorter. */
  easeDays: number;
  /** What is left of the longest long run in those days. */
  share: number;
  /** How long the race itself takes, for the week after it. */
  minutes: number;
}

// Less volume at the same intensity: 41 to 60% less works best over about two weeks (Bosquet 2007), and marathon
// runners whose weeks only went down for three weeks finished faster (Smyth and Lawlor 2021). The exact shares are our own.
const TOP_SHARE = 0.6;
const LAST_WEEK_SHARE = 0.7;
const LAST_WEEK_DAYS = 7;
const PEAK_DAYS = 14;
// As far back as the 110% cap looks.
const WEEKS_BACK = 4;

/** Toward a race of `goal`. The whole week before race week belongs to it, so the weekday of the long run makes no difference. */
export function taperRaceOf(goal: TrainingGoal & { targetDate: string }, top: boolean, peakMinutes: number, minutes: number): TaperRace {
  return {
    date: goal.targetDate, peakMinutes, minutes,
    easeDays: Math.max(daysBetween(addDays(mondayOfWeek(goal.targetDate), -7), goal.targetDate), top ? goalTaperDays(goal, 'top') : 0), share: top ? TOP_SHARE : LAST_WEEK_SHARE,
  };
}

/** The most minutes of a long run on this day before one of the races, measured by your own longest long run before the
 * taper and never by a length you did not reach. `lengthOn` gives the long run of an earlier week. */
export function taperLongCap(date: string, races: readonly TaperRace[], lengthOn: (date: string) => number | undefined): number | undefined {
  let cap: number | undefined;
  const atMost = (minutes: number) => { cap = Math.min(cap ?? Infinity, minutes); };
  for (const race of races) {
    const days = daysBetween(date, race.date);
    if (days < 0 || !(race.peakMinutes > 0)) continue;
    if (days <= PEAK_DAYS) atMost(race.peakMinutes);
    if (days > race.easeDays) continue;
    const before = Math.floor((race.easeDays - days) / 7) + 1;
    const own = Array.from({ length: WEEKS_BACK }, (_, i) => lengthOn(addDays(date, -7 * (before + i)))).filter((m): m is number => m !== undefined && m > 0);
    atMost(Math.round(race.share * Math.min(race.peakMinutes, own.length > 0 ? Math.max(...own) : race.peakMinutes)));
  }
  return cap;
}

// After a race.

const RETURN_SHARES = [0.5, 0.75, 1];
// A long run counts as a step when it came this close to it.
const STEP_REACHED = 0.8;
// So long the steps lift the 110% limit, and so long they hold the long run back for whoever did not do them.
const LIFT_WEEKS = 4;
const HOLD_WEEKS = 8;
// A half marathon and longer. After a shorter race the ordinary limit is enough.
const STEPS_FROM_RECOVERY = 6;
// Whoever took it easy in the weeks before the race still had their longest run in these days before it.
const DAYS_BEFORE_RACE = 35;

/** The longest long run before a race that you ran, how long you recover from it, and the steps you did since. */
export interface RaceReturn {
  date: string;
  recoveryDays: number;
  minutes: number;
  done: number;
  /** Your longest long run in the days of recovery: the first step is never shorter. */
  least: number;
}

/** The races behind you that the long run still comes back from, also one whose goal is closed or archived. A race
 * without a log says nothing, and a race that was logged as a long run is no long run. */
export function raceReturns(goals: readonly TrainingGoal[], logs: readonly { templateId: string; type?: string; completedDate: string; durationMinutes: number }[], asOf: string): RaceReturn[] {
  const races = goals.filter((g): g is TrainingGoal & { targetDate: string } => !!g.targetDate && isRaceGoal(g));
  const days = new Set(races.map((g) => g.targetDate));
  const longRuns = logs.filter((l) => l.templateId === 'tpl_long_run' && !days.has(l.completedDate)).sort((a, b) => a.completedDate.localeCompare(b.completedDate));
  return races.flatMap((g) => {
    const date = g.targetDate;
    const recoveryDays = raceRecoveryDays(g, true);
    const recovered = addDays(date, recoveryDays);
    if (recoveryDays < STEPS_FROM_RECOVERY || date > asOf || asOf > addDays(recovered, 7 * HOLD_WEEKS)) return [];
    if (!logs.some((l) => l.completedDate === date && l.type !== 'strength')) return [];
    const minutes = Math.max(0, ...longRuns.filter((l) => l.completedDate < date && l.completedDate >= addDays(date, -DAYS_BEFORE_RACE)).map((l) => l.durationMinutes));
    const done = longRuns.filter((l) => l.completedDate > recovered && l.completedDate < asOf)
      .reduce((n, l) => (n < RETURN_SHARES.length && l.durationMinutes >= STEP_REACHED * RETURN_SHARES[n] * minutes ? n + 1 : n), 0);
    const least = Math.max(0, ...longRuns.filter((l) => l.completedDate > date && l.completedDate <= recovered).map((l) => l.durationMinutes));
    return minutes > 0 ? [{ date, recoveryDays, minutes, done, least: Math.min(least, minutes) }] : [];
  });
}

/** How long the long run may be again on this day. The taper and the recovery are short on purpose, so they are no
 * measure for what comes after: half of your longest run in the first week after the recovery, all of it two weeks later.
 * A step only comes after a long run that reached the one before it. `lifts`: it may go past the 110% limit. `holds`: it
 * may not go past this. The steps are our own. */
export function raceReturnOn(date: string, returns: readonly RaceReturn[], asOf: string): { minutes: number; lifts: boolean; holds: boolean } | undefined {
  // The last race decides: another one since then starts it again.
  const last = returns.filter((r) => r.date < date).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!last) return undefined;
  const week = Math.floor((daysBetween(last.date, date) - last.recoveryDays - 1) / 7);
  if (week < 0 || week >= HOLD_WEEKS) return undefined;
  // The weeks from now until then count as done, as the plan has them.
  const ahead = Math.max(0, Math.floor(daysBetween(asOf, date) / 7));
  const share = RETURN_SHARES[Math.min(week, last.done + ahead, RETURN_SHARES.length - 1)];
  return { minutes: Math.max(last.least, Math.round((last.minutes * share) / 5) * 5), lifts: week < LIFT_WEEKS, holds: share < 1 };
}

/** Whether this day lies in the taper of a race or in the recovery after it, when trainings are short on purpose. */
export function aroundRaceDay(date: string, goals: readonly TrainingGoal[]): boolean {
  return goals.some((g) => {
    if (g.status === 'archived' || !g.targetDate || goalKindOf(g) !== 'run_race') return false;
    const before = effectivePriority(g, undefined) === 'top' ? goalTaperDays(g, 'top') : 0;
    return date >= addDays(g.targetDate, -Math.max(LAST_WEEK_DAYS, before)) && date <= addDays(g.targetDate, goalRecoveryDays(g));
  });
}
