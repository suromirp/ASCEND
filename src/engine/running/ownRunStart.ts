// The runs of a new plan toward a race start from the longest run of the last month, which you say at the start. More
// than 10% longer than the longest run of 30 days gave more injuries (Frandsen 2025), and without a log the plan knows
// nothing of it. Kept on the program (`Program.ownRun`), so a plan without that answer stays as it was. Decision:
// ascend-admin/docs/decisions/2026-12-23-start-from-your-longest-run.md. Pure.

import type { Program, ResolvedProgramPosition } from '../../models/program';
import type { TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { goalKindOf } from '../goals/goalLabels';
import { logSport } from '../history/sports';
import { isRunLog } from './backToRunning';
import { currentRaceLadder } from '../today/calmStart';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';

/** 'none': you train, but do not run. 'short', 'hour' and 'long' are the longest run of the last month. */
export type RunNow = 'none' | 'short' | 'hour' | 'long';

/** The minutes that answer counts for. The ordinary plan already fits an hour, so that answer changes nothing in it. */
const HOUR = 60;
const LONGEST: Partial<Record<RunNow, number>> = { short: 30, long: 90 };
/** The same answers in minutes, for whether a race is too close. */
export const RUN_NOW_MINUTES: Partial<Record<RunNow, number>> = { ...LONGEST, hour: HOUR };
// Your answer is about the month before the start, so it stands beside the logs of the first 30 days.
const ANSWER_DAYS = 30;
const LONG_RUN = 'tpl_long_run';
const EASY_RUN = 'tpl_easy_run';

export type OwnRun = NonNullable<Program['ownRun']>;

// Around an hour the ordinary plan already fits.
const FITS_FROM = 50;

/** `minutes`: your longest run itself, when you gave its kilometres. */
export function ownRunFor(answer: RunNow | undefined, monday: string, minutes?: number): OwnRun | undefined {
  if (minutes !== undefined) return minutes >= FITS_FROM && minutes <= LONG_RUN_WAVE.heaviest ? undefined : { from: monday, longest: Math.min(240, Math.max(15, minutes)) };
  const longest = answer && LONGEST[answer];
  return longest ? { from: monday, longest } : undefined;
}

/** What a plan without a goal counts on when no run is known. Derived: with one step on top the first long run is 50 minutes, the first week of the ordinary plan. */
const LONGEST_UNKNOWN = 45;

/** The same mark for who trains but logged no run in the last month: a direction spreads its minutes over few runs, and nothing else holds the first one back. */
export function ownRunUnknown(logs: readonly SessionLog[], today: string, monday: string): OwnRun | undefined {
  const ran = logs.some((l) => l.completedDate >= addDays(today, -ANSWER_DAYS) && l.completedDate <= today && l.type !== 'strength' && logSport(l) === 'running');
  return ran ? undefined : { from: monday, longest: LONGEST_UNKNOWN };
}

/** For a new race in a plan that already runs: when the log never held a run, the long run starts short here too. After a run of longer ago that run is the measure (`backToRunning.ts`). Not with the ladder of a beginner, which has its own start. */
export function shortStartFor(goal: TrainingGoal, facts: { program: Program | null | undefined; logs: readonly SessionLog[]; today: string; ladder: boolean }): OwnRun | undefined {
  const { program, logs, today, ladder } = facts;
  if (!program || ladder || !goal.targetDate || goalKindOf(goal) !== 'run_race') return undefined;
  // What you said at the start still counts.
  if (logs.some(isRunLog) || answeredRun(program, today) > 0) return undefined;
  const own = readOwnRun(program);
  return own && daysBetween(own.from, today) <= ANSWER_DAYS ? undefined : ownRunUnknown(logs, today, mondayOfWeek(today));
}

type WithOwnRun = Pick<Program, 'ownRun' | 'startDate'>;

/** Undefined for anything a back-up damaged, and once the program started again when the answer was too old. */
export function readOwnRun(program: WithOwnRun | null | undefined): OwnRun | undefined {
  const raw: unknown = program?.ownRun;
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { from, longest } = raw as Record<string, unknown>;
  if (typeof from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(from) || Number.isNaN(Date.parse(from))) return undefined;
  if (!program || daysBetween(from, program.startDate) > ANSWER_DAYS) return undefined;
  return typeof longest === 'number' && longest >= 15 && longest <= 240 ? { from, longest } : undefined;
}

/** Your longest run while the answer still counts beside the logs. */
export function answeredLongest(program: WithOwnRun | null | undefined, templateId: string, today: string): number {
  const own = templateId === LONG_RUN ? readOwnRun(program) : undefined;
  return own && today >= own.from && daysBetween(own.from, today) <= ANSWER_DAYS ? own.longest : 0;
}

/** The longest run you may count on beside the logs, for the limit over all your running. An hour counts here too, or one short run of long ago would hold back who runs an hour. */
export function answeredRun(program: (WithOwnRun & Pick<Program, 'hourRunFrom'>) | null | undefined, today: string): number {
  const from: unknown = program?.hourRunFrom;
  const hour = typeof from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(from) && today >= from && daysBetween(from, today) <= ANSWER_DAYS ? HOUR : 0;
  return Math.max(hour, answeredLongest(program, LONG_RUN, today));
}

const toFive = (minutes: number) => Math.round(minutes / 5) * 5;

/** The heaviest and the light week of the long run in the first wave of the plan (data/defaultProgram.ts). */
export const LONG_RUN_WAVE = { heaviest: 70, light: 45 } as const;

/**
 * Who runs longer than the plan starts gets the same wave, so high that its heaviest week is the longest run. The easy
 * run goes up by the same part. `peak` is the most this run ever gets. Not after a later yes on the beginner question.
 */
export function raisedByOwnRun(program: Program, templateId: string, minutes: number, peak: number): number {
  const own = templateId === LONG_RUN || templateId === EASY_RUN ? readOwnRun(program) : undefined;
  const ladder = currentRaceLadder();
  if (!own || own.longest <= LONG_RUN_WAVE.heaviest || (ladder && ladder.start >= own.from)) return minutes;
  return Math.max(minutes, toFive(Math.min(peak, (minutes * own.longest) / LONG_RUN_WAVE.heaviest)));
}

export interface OwnRunWeeks {
  /** One step longer. */
  step: (minutes: number) => number;
  positionOn: (monday: string) => ResolvedProgramPosition | undefined;
  isLight: (position: ResolvedProgramPosition) => boolean;
}

const OTHER_RUNS: ReadonlySet<string> = new Set([EASY_RUN, 'tpl_recovery_run', 'tpl_strides_run', 'tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent']);

/**
 * The most minutes of a run for who runs shorter than the plan starts: one step per week, and for the long run also the
 * light weeks of the plan. A run with tempo is never the longest of the week. Infinity once the ordinary plan is always the lower one.
 */
export function ownRunCap(program: Program, templateId: string, position: ResolvedProgramPosition, peak: number, weeks: OwnRunWeeks): number {
  const own = templateId === LONG_RUN || OTHER_RUNS.has(templateId) ? readOwnRun(program) : undefined;
  if (!own || own.longest > LONG_RUN_WAVE.heaviest) return Infinity;
  const until = addDays(mondayOfWeek(program.startDate), 7 * (position.weekInProgram - 1));
  let level = own.longest;
  let cap = Infinity;
  for (let monday = own.from; monday <= until && level < peak; monday = addDays(monday, 7)) {
    const at = weeks.positionOn(monday);
    if (at && weeks.isLight(at)) cap = templateId !== LONG_RUN ? level : Math.max(15, toFive((level * LONG_RUN_WAVE.light) / LONG_RUN_WAVE.heaviest));
    else if (at?.repeated) cap = level;
    else cap = level = weeks.step(level);
  }
  return level >= peak ? Infinity : cap;
}
