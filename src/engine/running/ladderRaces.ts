// The races of a plan that begins with the ladder of walking and jogging (engine/today/calmStart.ts). The days around
// them are calmer than for somebody who trains, and the ladder waits for them. Read from the goals and from the log, so
// a race is still known when it is behind you and its goal is archived.

import type { GoalDetails, GoalKindId, TrainingGoal } from '../../models/goals';
import type { SessionLog } from '../../models/training';
import { CLIMB_PER_KM, TRIATHLON_MINUTES } from '../../data/raceLadder';
import { WEEKS_BEFORE_HIKES } from '../../data/trekLadder';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import type { CalmLadder, HikePeriod, LadderHikes, LadderRace, RaceLadder } from '../today/calmStart';
import { isSteadyLadder, parseCalmLadder, parseCalmStart, parseHikePeriods, raceLadderTempoFrom, tempoTooLate } from '../today/calmStart';
import { MOUNTAIN_KINDS } from '../forge/muscles/mountainMuscles';
import { effectivePriority, goalDetailsOf, goalKindOf, isPlanned, isRaceGoal } from '../goals/goalLabels';
import { steeringGoals } from '../goals/wishGoal';
import type { EnabledSports } from '../history/sports';
import { RACE_TEMPLATE_ID } from './ladderRaceDays';
import { plannedRaceMinutes } from './raceMinutes';

// A trail run asks for the distance and the climb, and a triathlon for a kind of distance. The time you filled in wins.
function trailMinutes({ expectedMinutes, distanceKm, gainM }: GoalDetails): number | undefined {
  return expectedMinutes ?? (distanceKm ? plannedRaceMinutes({ distanceKm: distanceKm + (gainM ?? 0) / CLIMB_PER_KM.value }) : undefined);
}
const triathlonMinutes = ({ targetMinutes, variant }: GoalDetails): number | undefined => targetMinutes ?? (variant ? TRIATHLON_MINUTES[variant]?.value : undefined);

/** How long a race takes, for one with a day of its own in the plan. */
export function raceMinutesOf(g: TrainingGoal): number {
  const details = goalDetailsOf(g);
  const kind = goalKindOf(g);
  const own = kind === 'trail' ? trailMinutes(details) : kind === 'triathlon' ? triathlonMinutes(details) : undefined;
  return own ?? plannedRaceMinutes(details);
}

/** A trail run or a triathlon. For somebody who trains it brings no race block, but a beginner with the ladder gets the day itself and calm days around it. */
export const isOtherRace = (g: TrainingGoal): boolean => {
  const kind = goalKindOf(g);
  return !isRaceGoal(g) && (kind === 'trail' || kind === 'triathlon');
};

/** The Monday from which those races count in the plan, or undefined without the consent to it. */
export const otherRacesFrom = (settings: { calmStart?: unknown; calmLadder?: unknown } | undefined): string | undefined =>
  (isSteadyLadder(settings?.calmLadder) ? parseCalmStart(settings?.calmStart) : undefined);

/** Whether a goal of this kind has a day of its own in the plan. */
export const hasOwnDay = (kind: GoalKindId | undefined, settings: Parameters<typeof otherRacesFrom>[0]): boolean => (kind === 'trail' || kind === 'triathlon') && otherRacesFrom(settings) !== undefined;

/** Undefined for a goal that is no race in the plan. `others`: a trail run and a triathlon count too. */
export function ladderRaceOf(g: TrainingGoal, others = false): LadderRace | undefined {
  if ((g.status !== 'active' && g.status !== 'completed') || !g.targetDate || !(isRaceGoal(g) || (others && isOtherRace(g))) || !isPlanned(g, undefined)) return undefined;
  // Verkenning asks for no taper.
  return { date: g.targetDate, minutes: raceMinutesOf(g), taper: effectivePriority(g, undefined) !== 'verkenning' };
}

const isOpenGoal = (g: TrainingGoal): boolean => g.status !== 'completed' && g.status !== 'archived';

// A goal without a kind is an old trek.
export const isMountainGoal = (g: TrainingGoal): boolean => {
  const kind = goalKindOf(g);
  return !kind || MOUNTAIN_KINDS.has(kind);
};

// The goals that put hikes in the plan, as in engine/forge/muscles/mountainMuscles.ts#plansHikes: a wish only when no
// other goal steers.
function trekGoals(goals: readonly TrainingGoal[], settings: LadderSettings): TrainingGoal[] {
  const steering = steeringGoals(goals, settings).filter(isOpenGoal);
  // With a direction, or after your Akkoord on waves, the plan runs in waves then, and those have no hikes.
  const wishes = settings.direction || settings.noGoalWaves === 'agreed' ? [] : goals.filter(isOpenGoal);
  return (steering.length > 0 ? steering : wishes).filter(isMountainGoal);
}

const ladderHasHikes = (consent: CalmLadder | undefined): boolean => consent === 'hikes' || isSteadyLadder(consent);

// The same settings as the swaps of the plan (engine/planning/programLayout.ts#activeSwaps).
const hikesOn = (settings: LadderSettings, treks: readonly TrainingGoal[]): boolean =>
  treks.length > 0 && settings.longSundaySession !== 'run' && settings.enabledSports?.hiking !== false;

// Undefined when a trek without a date steers, because then the hikes go on.
const lastTrekDay = (treks: readonly TrainingGoal[]): string | undefined =>
  treks.every((g) => g.targetDate) ? treks.flatMap((g) => g.targetDate ?? []).sort().at(-1) : undefined;

// A trek that goes and comes back within these days, by an undo for one, keeps its build-up.
const SAME_HIKES_DAYS = 7;

/**
 * When the plan of a beginner had hikes, the last period without an end while it has them now. Stored
 * (AppSettings.calmHikes), because a goal does not say it: a wish that gets a date, or a trek after one that is over,
 * starts from the first hike again. Earlier periods stay, so the hikes behind you keep their length.
 */
export function hikePeriods(settings: LadderSettings, goals: readonly TrainingGoal[], today: string): HikePeriod[] | undefined {
  const stored = parseHikePeriods(settings.calmHikes);
  const start = parseCalmStart(settings.calmStart);
  // Turned off, it waits for an undo.
  if (!start || !ladderHasHikes(parseCalmLadder(settings.calmLadder))) return stored;
  const first = addDays(start, 7 * WEEKS_BEFORE_HIKES.value);
  const next = today > first ? mondayOfWeek(today) : first;
  const known = (stored ?? []).filter((p) => p.from >= first && p.from <= next);
  const open = known.at(-1);
  const before = known.slice(0, -1);
  const treks = trekGoals(goals, settings);
  const last = lastTrekDay(treks);
  const over = !!last && today >= last;
  let periods = known;
  if (!hikesOn(settings, treks) || over) {
    const until = over ? last : today;
    if (open && !open.until) periods = until > open.from ? [...before, { from: open.from, until }] : before;
  } else if (open && (!open.until || daysBetween(open.until, today) <= SAME_HIKES_DAYS)) periods = [...before, { from: open.from }];
  else periods = [...known, { from: next }];
  return periods.length > 0 ? periods : undefined;
}

function ladderHikesOf(settings: LadderSettings, goals: readonly TrainingGoal[], today: string): LadderHikes {
  const treks = trekGoals(goals, settings);
  const last = lastTrekDay(treks);
  return { trekDays: treks.flatMap((g) => g.targetDate ?? []).sort(), planned: hikesOn(settings, treks), ...(last ? { last } : {}), periods: hikePeriods(settings, goals, today) ?? [] };
}

export interface LadderSettings {
  calmStart?: unknown;
  calmLadder?: unknown;
  calmStrength?: unknown;
  calmHikes?: unknown;
  longSundaySession?: unknown;
  enabledSports?: Partial<EnabledSports>;
  goalWithoutDate?: unknown;
  direction?: unknown;
  noGoalWaves?: unknown;
}

/** Undefined without your "Akkoord" on the ladder. */
export function raceLadderOf(settings: LadderSettings, goals: readonly TrainingGoal[], logs: readonly SessionLog[], today: string): RaceLadder | undefined {
  const start = parseCalmStart(settings.calmStart);
  const consent = parseCalmLadder(settings.calmLadder);
  if (!start || !consent) return undefined;
  const races = new Map<string, LadderRace>();
  for (const l of logs) if (l.templateId === RACE_TEMPLATE_ID) races.set(l.completedDate, { date: l.completedDate, minutes: l.durationMinutes || plannedRaceMinutes({}), taper: true });
  // The goal knows the taper and the distance, so it wins on the same day.
  const steady = isSteadyLadder(consent);
  for (const race of goals.map((g) => ladderRaceOf(g, steady))) if (race) races.set(race.date, race);
  return { ...(steady ? { steady: true as const } : {}), ...(consent === 'gentle' ? { gentle: true as const } : {}), ...(settings.calmStrength === 'full' ? { fullStrength: true as const } : {}), ...(ladderHasHikes(consent) ? { hikes: ladderHikesOf(settings, goals, today) } : {}), start, races: [...races.values()].filter((r) => r.date >= start).sort((a, b) => a.date.localeCompare(b.date)) };
}

/** The first day of tempo in a race block: later behind the ladder, and undefined when the race comes first. */
export function blockTempoFrom(block: { blockStart: string; raceWeek: string }, ladder: RaceLadder | undefined): string | undefined {
  const from = ladder && raceLadderTempoFrom(ladder);
  if (!from || from <= block.blockStart) return block.blockStart;
  return from < block.raceWeek && !tempoTooLate(ladder, from) ? from : undefined;
}
