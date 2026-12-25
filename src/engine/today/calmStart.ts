// The calm start of a plan with a goal, for someone who says at the start that they did little sport or are coming
// back. For two weeks from the start Monday (AppSettings.calmStart) what the system planned becomes easy; what the
// user fixed, a race and what is logged stay. A module register, like the duration registers in substitutions.ts, so
// that the planning run, the preview of a proposal and the opening see the same.

import { BEGINNER_LADDER, type WalkJog } from '../../data/beginnerLadder';
import { MOUNTAIN_HIKE_LADDER } from '../../data/hikeLadder';
import { LADDER_STRENGTH, LONG_RUN_SECOND_WEEK, RACE_LADDER } from '../../data/raceLadder';
import { WEEKS_BEFORE_HIKES } from '../../data/trekLadder';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { ladderText } from '../../text/ladder';
import { inDutch } from '../../text/language';

const CALM_START_WEEKS = 2;
// With a race or a trek and your "Akkoord" on the ladder (AppSettings.calmLadder): walking and jogging, and nothing hard until
// the ladder ends. A plan from before the ladder keeps its two weeks.
const RACE_LADDER_WEEKS = RACE_LADDER.length;

const CALM_TEMPLATE: Readonly<Record<string, string>> = {
  tpl_hill_intervals: 'tpl_recovery_run',
  tpl_hills_descent: 'tpl_recovery_run',
  tpl_intervals: 'tpl_recovery_run',
  tpl_tempo_run: 'tpl_easy_run',
  tpl_test_run: 'tpl_easy_run',
};
export const CALM_HARD_TEMPLATES: ReadonlySet<string> = new Set(Object.keys(CALM_TEMPLATE));
const LONG_RUN = 'tpl_long_run';

// Only a real Monday (YYYY-MM-DD) counts.
export function parseCalmStart(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const d = new Date(`${raw}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw || d.getUTCDay() !== 1) return undefined;
  return raw;
}

// 0 or 1, or undefined outside the calm start.
export function calmWeekOf(start: string | undefined, date: string): number | undefined {
  if (!start || date < start || date >= addDays(start, 7 * CALM_START_WEEKS)) return undefined;
  return Math.floor(daysBetween(start, date) / 7);
}

/**
 * 'gentle' is the ladder of now: strength stays short as long as the ladder lasts, and no first tempo run comes right
 * before a race. 'steady' is from before that: the long run never grows faster than the plan itself, and a trail run or
 * triathlon is a race too. 'hikes' is from before that and 'agreed' from before the hikes toward a trek as well. Each
 * keeps what it did until your "Akkoord" on the next one.
 */
export type CalmLadder = 'agreed' | 'hikes' | 'steady' | 'gentle';
export function parseCalmLadder(raw: unknown): CalmLadder | undefined {
  return raw === 'agreed' || raw === 'hikes' || raw === 'steady' || raw === 'gentle' ? raw : undefined;
}
/** The ladder has the long run in small steps, also the one with gentle strength. */
export const isSteadyLadder = (raw: unknown): boolean => raw === 'steady' || raw === 'gentle';

/** The ladder counts as open while it still changes something: up to the ordinary plan, and around a race. */
export function calmStartOpen(raw: unknown, today: string, ladder?: RaceLadder): boolean {
  const start = parseCalmStart(raw);
  if (!start) return false;
  if (!ladder) return today < addDays(start, 7 * CALM_START_WEEKS);
  return today < addDays(raceLadderEnd(ladder), 7 * (ladder.steady ? STEADY_WEEKS : LIMIT_WEEKS)) || ladder.races.some((r) => today < addDays(r.date, 7 * (LIMIT_WEEKS + EASY_WEEKS + 1)))
    || !!ladder.hikes?.trekDays.some((day) => today < day);
}

export interface LadderRace {
  date: string;
  minutes: number;
  // Shorter training and no heavy legs in the days before it.
  taper: boolean;
}

/** The Monday of the first hike, and the day the hikes left the plan. */
export interface HikePeriod {
  from: string;
  until?: string;
}
const isDay = (raw: unknown): raw is string => typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw));
/** In order and one after the other, only the last without an end. Undefined for anything else. */
export function parseHikePeriods(raw: unknown): HikePeriod[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const out: HikePeriod[] = [];
  for (const item of raw as unknown[]) {
    const { from, until } = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    const monday = parseCalmStart(from);
    const previous = out.at(-1);
    if (!monday || (until !== undefined && !(isDay(until) && until > monday)) || (previous && !(previous.until && previous.from < monday))) return undefined;
    out.push({ from: monday, ...(until !== undefined ? { until: until as string } : {}) });
  }
  return out;
}

/** The build-up toward a trek (engine/running/ladderRaces.ts). */
export interface LadderHikes {
  /** The days the treks begin, in order. */
  trekDays: readonly string[];
  /** Whether a trek puts hikes in this plan now. */
  planned: boolean;
  /** The day the last trek begins. Without it the hikes go on. */
  last?: string;
  /** Empty when the plan never had hikes. */
  periods: readonly HikePeriod[];
}

/** The ladder of a plan: the Monday it starts, and the races on or after that day (engine/running/ladderRaces.ts). */
export interface RaceLadder {
  start: string;
  races: readonly LadderRace[];
  /** The long run after the ladder grows from the plan itself (engine/running/ladderLongRun.ts). Only with the consent to it. */
  steady?: true;
  /** Strength stays short, and no first tempo run comes right before a race. Only with the consent to it. */
  gentle?: true;
  /** You lift regularly, so your strength training keeps its ordinary length. */
  fullStrength?: true;
  /** Only with the consent to it. */
  hikes?: LadderHikes;
}

// The two easy weeks after race week.
const EASY_WEEKS = 2;
// After the ladder the hard training comes back in two steps: first nothing, then one short session a week.
const QUIET_WEEKS = 2;
const RAMP_WEEKS = 4;
// From here the upper limits after the ladder are above any ordinary plan, so they and the setting end.
const LIMIT_WEEKS = 12;
// The long run of a steady ladder has no such end. From here it has reached the ordinary plan of every distance, so the
// setting may go.
const STEADY_WEEKS = 28;

interface LadderState {
  // Weeks of the ladder behind you, on or past RACE_LADDER_WEEKS when it is over.
  level: number;
  // The days after a race.
  waiting: boolean;
  // Weeks since the ladder ended, or since the easy weeks of a race after it.
  ramp?: number;
  // Weeks since the last easy weeks after a race.
  sinceRace?: number;
}

/** The longest run without breaks in the ladder was the short one of its last week, so the runs grow from there. */
export const LADDER_LONGEST = RACE_LADDER[RACE_LADDER_WEEKS - 1].short.value.minutes;

/** Whether the long run of this week follows the one before it: past the ladder, and not in the days after a race. */
export function longRunGrowsOn(ladder: RaceLadder, date: string): boolean {
  const state = ladderState(ladder, date);
  return !!state && !state.waiting && state.level >= RACE_LADDER_WEEKS;
}

/** The first week that grows after a race starts again from the ladder. */
export const longRunStartsAgain = (ladder: RaceLadder, date: string): boolean => ladderState(ladder, date)?.ramp === 0;

// The ladder waits from race week until the easy weeks after it are over, and goes on where it was.
function ladderState(ladder: RaceLadder, date: string): LadderState | undefined {
  if (date < ladder.start) return undefined;
  const until = Math.floor(daysBetween(ladder.start, date) / 7);
  const races = ladder.races.map((r) => ({ date: r.date, week: Math.floor(daysBetween(ladder.start, r.date) / 7) }));
  let next = 0;
  let held = 0;
  let ramp = 0;
  let sinceRace: number | undefined;
  for (let week = 0; ; week++) {
    const waiting = races.some((r) => week > r.week && week <= r.week + EASY_WEEKS);
    const inWeek = races.filter((r) => r.week === week);
    const state: LadderState = waiting
      ? { level: held, waiting }
      : { level: next, waiting, ...(next >= RACE_LADDER_WEEKS ? { ramp } : {}), ...(sinceRace !== undefined ? { sinceRace } : {}) };
    if (inWeek.length > 0 && !waiting) held = Math.max(0, next - 1);
    if (week === until) return inWeek.some((r) => date > r.date) ? { level: held, waiting: true } : state;
    if (inWeek.length > 0) {
      ramp = 0;
      sinceRace = 0;
    } else if (!waiting) {
      if (next >= RACE_LADDER_WEEKS) ramp++;
      next++;
      if (sinceRace !== undefined) sinceRace++;
    }
  }
}

/** Whether the ladder, or the quiet weeks after it, still hold on this day: the longest run without breaks is short then. */
export function buildsUpToRunning(ladder: RaceLadder | undefined, date: string): boolean {
  const state = ladder && ladderState(ladder, date);
  return !!state && (state.level < RACE_LADDER_WEEKS || (state.ramp ?? 0) < QUIET_WEEKS);
}

/** The week of a race or one of the two easy weeks after it. */
export const raceLadderHeld = (ladder: RaceLadder, monday: string): boolean =>
  ladder.races.some((r) => monday >= addDays(r.date, -6) && monday <= addDays(r.date, 7 * EASY_WEEKS));

/** The first day after the ladder. */
export function raceLadderEnd(ladder: RaceLadder): string {
  let last = 0;
  for (let week = 0; week < RACE_LADDER_WEEKS + (EASY_WEEKS + 1) * (ladder.races.length + 1); week++) {
    const level = ladderState(ladder, addDays(ladder.start, 7 * week))?.level;
    if (level !== undefined && level < RACE_LADDER_WEEKS) last = week;
  }
  return addDays(ladder.start, 7 * (last + 1));
}

// Weeks of hard running that must fit before race week. A single first tempo run gives nothing yet, only tired legs.
const WEEKS_OF_TEMPO = 2;
/** No hard running before the next race, when it would only begin on `monday`. */
export function tempoTooLate(ladder: RaceLadder, monday: string, weeks = WEEKS_OF_TEMPO): boolean {
  const next = ladder.gentle && ladder.races.find((r) => r.date >= monday);
  return !!next && daysBetween(monday, mondayOfWeek(next.date)) < 7 * weeks;
}

/** The first Monday that can have a tempo run again. */
export const raceLadderTempoFrom = (ladder: RaceLadder): string => addDays(raceLadderEnd(ladder), 7 * QUIET_WEEKS);

export function calmTemplateFor(templateId: string): string {
  return CALM_TEMPLATE[templateId] ?? templateId;
}

// At most the longest session of the beginner ladder in that week, in minutes.
export function calmLongRunCap(templateId: string, week: number): number | undefined {
  if (templateId !== LONG_RUN) return undefined;
  return BEGINNER_LADDER[Math.min(week, BEGINNER_LADDER.length - 1)].longMinutes.value;
}

// 0 is the first week after the calm start.
function weeksAfterCalm(start: string | undefined, date: string): number | undefined {
  if (!start) return undefined;
  const end = addDays(start, 7 * CALM_START_WEEKS);
  return date < end ? undefined : Math.floor(daysBetween(end, date) / 7);
}

// Without a log that counts, the cap grows one `step` per week from the last cap of the calm start.
export function calmLongRunAfter(templateId: string, date: string, step: (minutes: number) => number): number | undefined {
  if (raceLadder) return undefined;
  const after = weeksAfterCalm(calmStart, date);
  if (templateId !== LONG_RUN || after === undefined) return undefined;
  let cap = calmLongRunCap(LONG_RUN, CALM_START_WEEKS - 1)!;
  for (let week = 0; week <= after; week++) cap = step(cap);
  return cap;
}

function ladderStrength(week: number): number {
  return BEGINNER_LADDER[Math.min(week, BEGINNER_LADDER.length - 1)].strengthMinutes.value;
}

// Strength does not grow beside the running: it holds from week 3, and comes back in the four weeks after the ladder. The
// easy weeks after a later race have their own short strength.
function gentleStrength(ladderWeek: number | undefined, date: string): number | undefined {
  const { hold, after } = LADDER_STRENGTH.value;
  if (ladderWeek !== undefined) return Math.min(hold, ladderStrength(ladderWeek));
  const ramp = nearRaceLadder(date) ? raceLadderRamp(date) : undefined;
  return ramp === 'quiet' ? hold : ramp === 'one' ? after : undefined;
}

// At most the strength minutes of the beginner ladder in that week.
export function calmStrengthCap(type: string, date: string): number | undefined {
  const ladderWeek = raceLadderWeekOn(date);
  if (type === 'strength' && raceLadder?.fullStrength) return undefined;
  if (type === 'strength' && raceLadder?.gentle) return gentleStrength(ladderWeek, date);
  if (type === 'strength' && ladderWeek !== undefined) return BEGINNER_LADDER[ladderWeek]?.strengthMinutes.value;
  const week = calmWeekOf(calmStart, date);
  if (type !== 'strength' || week === undefined) return undefined;
  return ladderStrength(week);
}

const EASY_RUN = 'tpl_easy_run';
const WALK_JOG = 'tpl_walk_jog';
const WALK_JOG_LONG = 'tpl_walk_jog_long';
/** What the ladder puts on the place of the Saturday session, and of what is too much around a race. */
export const LADDER_SATURDAY = 'tpl_walk';

/** The step of the ladder, 0 for the first week, or undefined outside it. */
export function raceLadderWeekOn(date: string): number | undefined {
  const level = raceLadder && ladderState(raceLadder, date)?.level;
  return level !== undefined && level < RACE_LADDER_WEEKS ? level : undefined;
}

/**
 * After the ladder: 'quiet' has nothing hard and a walk on Saturday, 'one' has at most one short hard session and an
 * easy Saturday. Undefined in the ladder and once the ordinary plan holds.
 */
export function raceLadderRamp(date: string): 'quiet' | 'one' | undefined {
  const state = raceLadder && ladderState(raceLadder, date);
  if (!raceLadder || !state || state.level < RACE_LADDER_WEEKS) return undefined;
  const ramp = state.ramp ?? 0;
  if (state.waiting || ramp < QUIET_WEEKS) return 'quiet';
  if (ramp >= RAMP_WEEKS) return undefined;
  return tempoTooLate(raceLadder, addDays(mondayOfWeek(date), -7 * (ramp - QUIET_WEEKS))) ? 'quiet' : 'one';
}

/** From the start of a gentle ladder until four weeks after it. */
export const nearRaceLadder = (date: string): boolean => !!raceLadder?.gentle && date >= raceLadder.start && date < addDays(raceLadderEnd(raceLadder), 7 * RAMP_WEEKS);

/** What a session of the system becomes in week `week` of the ladder. */
export function raceLadderTemplate(templateId: string, week: number): string {
  const calm = calmTemplateFor(templateId);
  if (calm === 'tpl_recovery_run') return LADDER_SATURDAY;
  if (calm === EASY_RUN || calm === WALK_JOG) return RACE_LADDER[week].short.value.walkJog ? WALK_JOG : EASY_RUN;
  return calm === LONG_RUN ? WALK_JOG_LONG : calm;
}

const grown = (minutes: number, times: number, step: (minutes: number) => number): number => (times <= 0 ? minutes : grown(step(minutes), times - 1, step));
// The most minutes of the first hard session after the ladder and of the easy third run beside it, 5 more every week.
const FIRST_HARD: Readonly<Record<string, number>> = { tpl_tempo_run: 30, tpl_intervals: 30, tpl_hill_intervals: 30, tpl_hills_descent: 30, tpl_strides_run: 20 };

/** `set` is the length itself, `cap` an upper limit. */
export function raceLadderMinutes(templateId: string, date: string, step: (minutes: number) => number): { set: number } | { cap: number } | undefined {
  const state = raceLadder && ladderState(raceLadder, date);
  if (!state) return undefined;
  // After a race the long run grows again from what the second easy week had.
  const afterRace = state.sinceRace === undefined ? Infinity : grown(LONG_RUN_SECOND_WEEK.value, state.sinceRace + 1, step);
  if (state.level < RACE_LADDER_WEEKS) {
    const { short, long } = RACE_LADDER[state.level];
    if (templateId === WALK_JOG) return { set: short.value.minutes };
    if (templateId === WALK_JOG_LONG) return { set: Math.min(long.value.minutes, afterRace) };
    if (templateId === EASY_RUN) return { cap: short.value.minutes };
    return templateId === LONG_RUN ? { cap: Math.min(long.value.minutes, afterRace) } : undefined;
  }
  const longest = LADDER_LONGEST;
  const ramp = state.ramp ?? -1;
  if (ramp >= LIMIT_WEEKS) return undefined;
  if (templateId === LONG_RUN) return { cap: grown(longest, ramp + 1, step) };
  // The easy run waits until the third run and the hard session have their place.
  if (templateId === EASY_RUN) return { cap: grown(longest, ramp + 1 - RAMP_WEEKS, step) };
  const first = FIRST_HARD[templateId];
  return first === undefined ? undefined : { cap: first + 5 * Math.max(0, ramp - QUIET_WEEKS) };
}

/** How long to jog and walk in turn on this day, for the two walk and jog sessions. */
export function raceLadderWalkJog(templateId: string, date: string): WalkJog | undefined {
  const week = raceLadderWeekOn(date);
  if (week === undefined) return undefined;
  if (templateId === WALK_JOG) return RACE_LADDER[week].short.value.walkJog ?? undefined;
  return templateId === WALK_JOG_LONG ? RACE_LADDER[week].long.value.walkJog : undefined;
}

// Dutch, as long as the lines of a proposal are.
const firstWeek = RACE_LADDER[0];
// Below this part of the race the longest training is too short to say nothing.
export const ENOUGH_OF_RACE = 0.6;
/** The same for a race with the ladder: what the first weeks are, and what a race too early for them means. */
export function raceLadderLines(start: string, race: LadderRace | undefined, longest: number, withStrength: boolean): string[] {
  const { jog, walk } = firstWeek.long.value.walkJog;
  return inDutch(() => [
    ladderText.firstWeek(jog, walk),
    ladderText.noTempo(RACE_LADDER_WEEKS, LADDER_STRENGTH.value.hold, withStrength ? ladderStrength(0) : undefined),
    ...raceEarlyLines(start, race, longest),
  ]);
}

/** Only the last of those lines, for a race that comes early. `longest` is the longest training of the plan before it. */
export function raceEarlyLines(start: string, race: LadderRace | undefined, longest: number): string[] {
  const inside = !!race && race.date < addDays(start, 7 * RACE_LADDER_WEEKS);
  const short = !!race && longest < race.minutes * ENOUGH_OF_RACE;
  return inDutch(() => (short ? [ladderText.raceTooSoon(longest)] : inside ? [ladderText.raceInside] : []));
}

// The longest hike of the ordinary plan is five hours.
export const LONGEST_HIKE = Math.max(...MOUNTAIN_HIKE_LADDER.map((s) => s.targetMinutes));
/** The same for a trek, or for one day in the mountains (`oneDay`). `hikes` are those of the plan up to the trek, empty when it has none, and undefined when the week has no long training. `known` are all long trainings from week 5 on, for the longest one. */
export function trekLadderLines(start: string, trek: TrekAhead | undefined, hikes: readonly { minutes: number }[] | undefined, cap: number | undefined, withStrength: boolean, known: readonly { minutes: number }[] = hikes ?? []): string[] {
  const { jog, walk } = firstWeek.long.value.walkJog;
  const strength = withStrength ? ladderStrength(0) : undefined;
  return inDutch(() => [
    ...(hikes ? [ladderText.firstWeek(jog, walk)] : []),
    trek?.date && weeksUntil(start, trek.date) < RACE_LADDER_WEEKS ? ladderText.noTempoUntilTrek(LADDER_STRENGTH.value.hold, strength) : ladderText.noTempo(RACE_LADDER_WEEKS, LADDER_STRENGTH.value.hold, strength),
    ...(hikes?.length ? [ladderText.hikes(WEEKS_BEFORE_HIKES.value + 1)] : []),
    ...trekEarlyLines(start, trek, hikes, cap, known),
  ]);
}

/** Only the last of those lines, for a trek that comes early. */
export function trekEarlyLines(start: string, trek: TrekAhead | undefined, hikes: readonly { minutes: number }[] | undefined, cap = Infinity, known: readonly { minutes: number }[] = hikes ?? []): string[] {
  const date = trek?.date;
  if (!hikes || !date) return [];
  const longest = Math.min(cap, Math.max(firstWeek.long.value.minutes, ...RACE_LADDER.slice(0, Math.min(weeksUntil(start, date), WEEKS_BEFORE_HIKES.value)).map((w) => w.long.value.minutes), ...known.map((h) => h.minutes)));
  if (longest >= (trek.hike ?? LONGEST_HIKE) * ENOUGH_OF_RACE) return [];
  return inDutch(() => [trek.oneDay ? ladderText.dayTooSoon(longest) : ladderText.trekTooSoon(longest)]);
}

interface TrekAhead {
  date?: string;
  oneDay?: boolean;
  /** The longest hike its route asks for, in minutes (engine/goals/trekDay.ts). */
  hike?: number;
}
const weeksUntil = (start: string, date: string): number => Math.floor(daysBetween(start, date) / 7);

/** What a proposal says when a trek joins a ladder that runs. */
export function hikesJoinLine(start: string, today: string): string {
  return inDutch(() => (today < addDays(start, 7 * WEEKS_BEFORE_HIKES.value) ? ladderText.hikes(WEEKS_BEFORE_HIKES.value + 1) : ladderText.hikesJoin));
}

/** What a proposal says when `count` hikes that stay in the plan get another length. The longest is of the whole plan ahead. */
export function hikeChangeLine(count: number, was: number, now: number): string | undefined {
  return count === 0 ? undefined : inDutch(() => ladderText.hikesChange(count, now, was));
}

// The stored start Monday, or the one a proposal would set (withDurationScope).
let calmStart: string | undefined;
let raceLadder: RaceLadder | undefined;
export function setCalmStart(raw: unknown, ladder?: RaceLadder | null): void {
  calmStart = parseCalmStart(raw);
  raceLadder = calmStart && ladder ? ladder : undefined;
}
export function currentRaceLadder(): RaceLadder | undefined {
  return raceLadder;
}
export function currentCalmStart(): string | undefined {
  return calmStart;
}
