// Whether there is enough time to prepare for a race or a trek, and what does fit. It informs: the goal and its day are
// yours. The minimum weeks per kind come from data/goalKinds.ts; who already goes long needs less. The goal form and
// the start both read this. Decision: ascend-admin/docs/decisions/2026-12-23-say-when-a-goal-is-too-close.md. Pure.

import { buildWeeksFor, hasNoBuildUp, RACE_KM, taperDaysFor, variantOf } from '../../data/goalKinds';
import type { GoalDetails, GoalKindId, GoalRequirement } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { goalsText } from '../../text/goals';
import { inDutch } from '../../text/language';
import { addDays, daysBetween, formatDateNL } from '../../utils/dates';
import { MOUNTAIN_KINDS } from '../forge/muscles/mountainMuscles';
import { logSport } from '../history/sports';
import { longestHike } from '../planning/weekendHikes';
import { trekDemand } from './trekDay';
import { plannedRaceMinutes } from '../running/raceMinutes';
import { ENOUGH_OF_RACE, LONGEST_HIKE } from '../today/calmStart';

/** Your longest training of this sport lately. `km` also counts when the minutes are few. */
export interface Longest {
  minutes: number;
  km?: number;
}

export interface GoalRunway {
  kind: GoalKindId;
  variant?: string;
  /** Rounded up, as the goal form counts them. */
  weeks: number;
  needed: number;
  /** The first day that leaves enough weeks. */
  from: string;
  /** The longest shorter race that does fit. */
  shorter?: string;
}

const RUN_DAYS = 42;
const STEP = 1.1;
// Three weeks up and one lighter.
const UP_WEEKS = 3;
const RACES = ['marathon', 'half', '10k', '5k'];

/** From the log: runs for a race, hikes for the mountains. */
export function longestFor(kind: GoalKindId, logs: readonly SessionLog[], today: string): Longest | undefined {
  if (MOUNTAIN_KINDS.has(kind)) return longestHike(logs, today);
  const runs = logs.filter((l) => l.completedDate >= addDays(today, -RUN_DAYS) && l.completedDate <= today && l.durationMinutes > 0 && l.type !== 'strength' && logSport(l) === 'running');
  return runs.length === 0 ? undefined : { minutes: Math.max(...runs.map((l) => l.durationMinutes)), km: Math.max(...runs.map((l) => (l.cardioData ?? l.outdoorData)?.distanceKm ?? 0)) };
}

/** The longest training that is enough for this goal: the same share of the day as in the lines of the ladder. Undefined for a kind without a build-up. */
export function enoughMinutes(kind: GoalKindId, details: GoalDetails, requirements?: GoalRequirement[]): number | undefined {
  if (MOUNTAIN_KINDS.has(kind)) return (trekDemand(kind, details, requirements)?.hike.minutes ?? LONGEST_HIKE) * ENOUGH_OF_RACE;
  return kind === 'run_race' ? plannedRaceMinutes({ distanceKm: raceKm(details) }) * ENOUGH_OF_RACE : undefined;
}

const raceKm = (details: GoalDetails): number => details.distanceKm ?? RACE_KM[variantOf('run_race', details) ?? ''] ?? RACE_KM['10k'];

/** A long run counts in kilometres too: who runs fast needs fewer minutes. */
export const kmShare = (details: GoalDetails, longest: Longest | undefined): number => (longest?.km ?? 0) / (raceKm(details) * ENOUGH_OF_RACE);

// The part of what is enough that you already do, from 0 to 1.
function shareReady(kind: GoalKindId, details: GoalDetails, longest: Longest): number {
  const share = longest.minutes / (enoughMinutes(kind, details) ?? Infinity);
  return kind === 'run_race' ? Math.max(share, kmShare(details, longest)) : share;
}

// The weeks it takes, or undefined when you are ready.
function weeksNeeded(kind: GoalKindId, details: GoalDetails, longest: Longest | undefined): number | undefined {
  const minimum = buildWeeksFor(kind, details).min.value;
  if (!longest || !(longest.minutes > 0)) return minimum;
  const share = shareReady(kind, details, longest);
  if (share >= 1) return undefined;
  const steps = Math.ceil(Math.log(1 / share) / Math.log(STEP));
  const grown = steps + Math.floor((steps - 1) / UP_WEEKS) + Math.ceil(taperDaysFor(kind, 'top', details).value / 7);
  return Math.min(minimum, grown);
}

/** Undefined when there is time enough, without a date, and for a kind that has no build-up in the plan. */
export function goalRunway(input: { kind: GoalKindId; details?: GoalDetails; date: string | undefined; today: string; longest?: Longest }): GoalRunway | undefined {
  const { kind, details = {}, date, today, longest } = input;
  if (!date || date < today || !(kind === 'run_race' || MOUNTAIN_KINDS.has(kind))) return undefined;
  const variant = variantOf(kind, details);
  // No distance chosen yet.
  if (!variant && kind === 'run_race') return undefined;
  const needed = weeksNeeded(kind, details, longest);
  const weeks = Math.ceil(daysBetween(today, date) / 7);
  if (needed === undefined || weeks >= needed) return undefined;
  const shorter = kind === 'run_race' && variant ? RACES.slice(RACES.indexOf(variant) + 1).find((v) => !goalRunway({ ...input, details: { variant: v, distanceKm: RACE_KM[v] } })) : undefined;
  return { kind, ...(variant ? { variant } : {}), weeks, needed, from: addDays(today, 7 * needed), ...(shorter ? { shorter } : {}) };
}

/** What the start does not know yet at the date: what you run (`running`), and how many days a trek has (`days`). */
export type RunwayOpen = 'running' | 'days';

/** The sentences, in the language of the app. */
export function goalRunwayText(r: GoalRunway, open?: RunwayOpen): string {
  const text = goalsText.tooSoon;
  const day = formatDateNL(r.from);
  // Before your own answer it only says that the time is short: which race does fit depends on what you run.
  if (r.kind === 'run_race' && open === 'running') return text.raceOpen(r.weeks, text.races[r.variant ?? ''] ?? text.races.other);
  if (r.kind === 'run_race') return text.race(r.weeks, r.needed, day, text.races[r.variant ?? ''] ?? text.races.other, r.shorter ? text.races[r.shorter] : undefined);
  return r.kind === 'trek_hut' || r.kind === 'trek_tent' ? [text.trek(r.weeks, r.needed, day), ...(open === 'days' ? [text.trekShort] : [])].join(' ') : text.day(r.weeks, r.needed, day);
}

/** The same for a proposal, whose lines are Dutch. */
export const goalRunwayLine = (r: GoalRunway | undefined): string[] => (r ? inDutch(() => [goalRunwayText(r, 'days')]) : []);

/** What the plan does not do for this kind. `ownDay`: with the ladder of a beginner the day itself stands in the plan, with calm days around it. */
export function noBuildUpText(kind: GoalKindId | undefined, ownDay = false): string | undefined {
  return kind && hasNoBuildUp(kind) ? goalsText.noBuildUp(goalsText.noBuildUpNames[kind], ownDay) : undefined;
}
