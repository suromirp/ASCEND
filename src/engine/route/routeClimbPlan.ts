// Reaching the climb in "Route voorstellen": the choice between height and distance, and when
// outdoors gives too little a third row with a slope or stair from the list within drive time,
// or else the treadmill. A proposal for this training only; the planned session stays.

import { routeWayText } from '../../text/routeWay';
import type { RoutePoint, RouteProposal, RouteTarget } from '../../models/route';
import type { TrainingSpot } from '../../data/trainingSpots';
import { formatNumberNL } from '../../utils/number';
import {
  ADVISED_ASCENT_LEAN,
  MIN_ASCENT_TARGET_M,
  MIN_CLIMB_M,
  SHORT_ASCENT,
  askedAscent,
  type AscentLean,
  type LoopPriority,
  type RoutePlans,
} from './planner/planInput';
import { askedRunMinutes, askedSize, loopSize, minutesText } from './planner/runTime';
import { driveMinutes, roadKm, straightKm, walkMinutes, WALKABLE_ROAD_KM } from './trainingSpots';

// What goes first in a loop; 'auto' is climb when the training asks it.
export type LoopPrioritySetting = 'auto' | LoopPriority;
export const resolveLoopPrioritySetting = (raw: unknown): LoopPrioritySetting => (raw === 'ascent' || raw === 'distance' ? raw : 'auto');

export function resolveLoopPriority(setting: unknown, target: RouteTarget): LoopPriority {
  const s = resolveLoopPrioritySetting(setting);
  if (s !== 'auto') return s;
  return askedAscent(target) >= MIN_ASCENT_TARGET_M ? 'ascent' : 'distance';
}

// Drive time to hills in minutes: 0 is no driving, 'free' no limit. Advised 30.
export type DriveLimitSetting = 0 | 15 | 30 | 45 | 'free';
const DRIVE_LIMIT_ADVICE: DriveLimitSetting = 30;
export const resolveDriveLimit = (raw: unknown): DriveLimitSetting => (raw === 0 || raw === 15 || raw === 30 || raw === 45 || raw === 'free' ? raw : DRIVE_LIMIT_ADVICE);
export const driveLimitMinutes = (s: DriveLimitSetting): number | undefined => (s === 'free' ? undefined : s);

// How many times the training distance a loop may become when reaching climb. Advised 1.3;
// anything invalid or missing gives the advice.
export type AscentLengthSetting = 1 | 1.2 | 1.3 | 1.5 | 2;
// Equal to MAX_LOOP_DISTANCE_FACTOR (a test keeps them equal).
export const ASCENT_LENGTH_ADVICE: AscentLengthSetting = 1.3;
export const ASCENT_LENGTH_VALUES: readonly AscentLengthSetting[] = [1, 1.2, 1.3, 1.5, 2];
export const resolveAscentLength = (raw: unknown): AscentLengthSetting => (ASCENT_LENGTH_VALUES.includes(raw as AscentLengthSetting) ? (raw as AscentLengthSetting) : ASCENT_LENGTH_ADVICE);

// For running the advice is 1: duration goes first. Walking keeps 1.3. A chosen value holds for
// both.
const RUN_ASCENT_LENGTH_ADVICE: AscentLengthSetting = 1;
export const ascentLengthFor = (raw: unknown, run: boolean): AscentLengthSetting =>
  ASCENT_LENGTH_VALUES.includes(raw as AscentLengthSetting) ? (raw as AscentLengthSetting) : run ? RUN_ASCENT_LENGTH_ADVICE : ASCENT_LENGTH_ADVICE;

// How much longer than the distance a running loop may be, as a share. Advised 3 percent;
// walking keeps 12 percent. Invalid or missing gives the advice.
export type RunOverSetting = 0.03 | 0.08 | 0.12;
export const RUN_OVER_ADVICE: RunOverSetting = 0.03;
export const RUN_OVER_VALUES: readonly RunOverSetting[] = [0.03, 0.08, 0.12];
export const resolveRunOver = (raw: unknown): RunOverSetting => (RUN_OVER_VALUES.includes(raw as RunOverSetting) ? (raw as RunOverSetting) : RUN_OVER_ADVICE);

// When in doubt on climb; invalid or missing gives the advice.
const ASCENT_LEAN_VALUES: readonly AscentLean[] = ['more', 'exact', 'less'];
export const resolveAscentLean = (raw: unknown): AscentLean => (ASCENT_LEAN_VALUES.includes(raw as AscentLean) ? (raw as AscentLean) : ADVISED_ASCENT_LEAN);

// 'on' calibrates after a run with track, with profile line and margin; 'noMargin' without
// margin; 'off' fetches no tiles after a run.
export type HeightCheckMode = 'on' | 'noMargin' | 'off';
const HEIGHT_CHECK_VALUES: readonly HeightCheckMode[] = ['on', 'noMargin', 'off'];
const ADVISED_HEIGHT_CHECK: HeightCheckMode = 'on';
export const resolveHeightCheckMode = (raw: unknown): HeightCheckMode => (HEIGHT_CHECK_VALUES.includes(raw as HeightCheckMode) ? (raw as HeightCheckMode) : ADVISED_HEIGHT_CHECK);

const km = (meters: number) => `${formatNumberNL(Math.round(meters / 100) / 10, 1)} km`;
const round10 = (m: number) => Math.round(m / 10) * 10;
const hm = (m: number) => routeWayText.plus.climb(formatNumberNL(round10(m), 0));

const CHOICE_LABEL: Record<LoopPriority, string> = { ascent: routeWayText.plus.achieve, distance: routeWayText.plus.keep };

// For example "14 km, 300 hoogtemeters: 4 keer op en neer"; the count is always a number.
export function choiceSum(p: Pick<RouteProposal, 'distanceM' | 'ascentM' | 'repeats'>): string {
  const base = `${km(p.distanceM)}, ${hm(p.ascentM)}`;
  return p.repeats ? routeWayText.plus.repeats(base, p.repeats) : base;
}

export interface LoopChoiceRow {
  priority: LoopPriority;
  label: string;
  sum: string;
  advised: boolean;
  picked: boolean;
}

// Only when the training asks climb and the two choices really differ. From the same slope as
// "Simpel", without a new search.
export function loopChoiceRows(plans: RoutePlans | undefined, target: RouteTarget, advised: LoopPriority, picked: LoopPriority): LoopChoiceRow[] {
  const simple = plans?.choices?.simple;
  if (!simple || askedAscent(target) < MIN_ASCENT_TARGET_M) return [];
  const { ascent, distance } = simple;
  if (!ascent.ok || !distance.ok || ascent.proposal.repeats === distance.proposal.repeats) return [];
  return (['ascent', 'distance'] as const).map((priority) => {
    const o = simple[priority] as Extract<typeof ascent, { ok: true }>;
    return { priority, label: CHOICE_LABEL[priority], sum: choiceSum(o.proposal), advised: priority === advised, picked: priority === picked };
  });
}

// At most this often up and down a slope or stair from the list.
const MAX_SPOT_REPEATS = 30;
// Heuristic (LOOPBAND-HELLING): brisk walking at 5 km/h on 10 percent is 500 m climb an hour; a
// rule of thumb, not research.
const TREADMILL_GRADE_PCT = 10;
const TREADMILL_KMH = 5;
const treadmillMetersPerMin = (TREADMILL_KMH * 1000 * (TREADMILL_GRADE_PCT / 100)) / 60;
export const TREADMILL_LINE = routeWayText.plus.treadmillCounts;
// Shorter is no outdoor loop any more; the slope is then the route.
const OUTSIDE_MIN_M = 1000;
// From this many metres short the row says so.
const SHORT_LINE_M = 20;

const isStair = (s: TrainingSpot) => s.stairs === true || /^Trap\b/.test(s.kind) || /met trap/.test(s.kind);
// A real slope or stair with a known height per repeat.
const climbable = (s: TrainingSpot) => (s.climbM ?? 0) >= MIN_CLIMB_M && (s.uses.includes('bergop') || s.uses.includes('trap'));

function spotReachable(from: RoutePoint, spot: TrainingSpot, limitMin: number | undefined): boolean {
  const straight = straightKm(from, spot);
  if (roadKm(straight) <= WALKABLE_ROAD_KM) return true;
  if (limitMin === undefined) return true;
  return limitMin > 0 && driveMinutes(straight) <= limitMin;
}

// "18 minuten rijden" or, close by, "24 minuten lopen".
function travelText(from: RoutePoint, spot: TrainingSpot): string {
  const straight = straightKm(from, spot);
  const walks = roadKm(straight) <= WALKABLE_ROAD_KM;
  const minutes = Math.max(1, walks ? walkMinutes(straight) : driveMinutes(straight));
  return routeWayText.plus.travel(minutes, walks);
}

/** How often you go up a hill for all the climb asked: the number on a place tile and in the words about it. */
export const timesUp = (askedM: number, climbM: number): number => Math.max(1, Math.ceil(askedM / climbM));

// `brief` says the plan in at most two sentences, for inside another card.
export type OutdoorPlus =
  | { kind: 'spot'; brief: string; title: string; facts: string; sum: string; spotLine: string; spotId: string; info: string }
  | { kind: 'treadmill'; brief: string; title: string; facts: string; sum: string; noSpotLine: string; info: string };

export interface OutdoorPlusInput {
  // The loop outdoors now chosen.
  outdoor: Pick<RouteProposal, 'distanceM' | 'ascentM'> | undefined;
  target: RouteTarget;
  from: RoutePoint;
  spots: readonly TrainingSpot[];
  // Not every place could be read, so "there is none" is not known.
  spotsIncomplete?: boolean;
  driveLimitMin: number | undefined;
  // The place offered as a tile: the words are then about that place, as long as it can be climbed here.
  preferId?: string;
}

// Where you go up and what that gives; short of the climb asked, also how often all of it takes, as on the tile.
function briefSpot(i: { outsideKm: string | undefined; reps: number; full: number; name: string; got: string; short: boolean; asked: string; time: string | undefined }): string {
  const say = routeWayText.plus;
  const plan = say.briefPlan(i.outsideKm, i.reps, i.name);
  return `${plan} ${i.short && i.reps < i.full ? say.briefShort(i.time, i.got, i.asked, i.full) : say.briefGot(i.got, i.asked)}`;
}

// Only when climb is asked and the outdoor loop falls under SHORT_ASCENT: a real slope within
// drive time first, then a stair, closest first, preferring one that closes the gap within
// MAX_SPOT_REPEATS. No place within drive time: the treadmill.
export function outdoorPlus(i: OutdoorPlusInput): OutdoorPlus | undefined {
  const asked = askedAscent(i.target);
  if (asked < MIN_ASCENT_TARGET_M || i.target.plannedWalk) return undefined;
  const outKm = i.outdoor?.distanceM ?? 0;
  const outUp = i.outdoor?.ascentM ?? 0;
  if (outUp >= asked * SHORT_ASCENT) return undefined;
  const missing = asked - round10(outUp);
  const say = routeWayText.plus;
  const outside = i.outdoor ? say.outside(km(outKm), hm(outUp)) : say.noLoop;
  const candidates = i.spots
    .filter((s) => climbable(s) && spotReachable(i.from, s, i.driveLimitMin))
    .map((s) => ({ s, dist: straightKm(i.from, s), reps: Math.ceil(missing / (s.climbM as number)) }))
    .sort((a, b) => Number(isStair(a.s)) - Number(isStair(b.s)) || Number(a.reps > MAX_SPOT_REPEATS) - Number(b.reps > MAX_SPOT_REPEATS) || a.dist - b.dist || a.s.id.localeCompare(b.s.id));
  const pick = candidates.find((c) => c.s.id === i.preferId) ?? candidates[0];
  const metres = (m: number) => formatNumberNL(round10(m), 0);
  if (pick) {
    // Keeps the total near the training distance: the walk there and back and the repeats come
    // off, the rest is outdoors. If the gap does not fit, fewer repeats and an honest line.
    // In time for a run on time: then the climb of a repeat and of the loop count too.
    const outSize = loopSize({ distanceM: outKm, ascentM: outUp }, i.target);
    const targetM = i.target.distanceKm > 0 ? askedSize(i.target) : outSize;
    const straight = straightKm(i.from, pick.s);
    const walkM = roadKm(straight) <= WALKABLE_ROAD_KM ? 2 * roadKm(straight) * 1000 : 0;
    const climbLen = pick.s.climbs?.[0]?.lengthM;
    const perRep = climbLen ? 2 * climbLen : 0;
    const repSize = loopSize({ distanceM: perRep, ascentM: pick.s.climbM as number }, i.target);
    const fits = perRep && targetM > 0 ? Math.max(0, Math.floor((targetM - walkM) / repSize)) : MAX_SPOT_REPEATS;
    const reps = Math.max(1, Math.min(MAX_SPOT_REPEATS, pick.reps, fits));
    const up = reps * (pick.s.climbM as number);
    const climbM = reps * perRep;
    const left = Math.max(0, targetM - walkM - (perRep ? reps * repSize : 0));
    const outsideM = outSize > left ? (outKm * left) / outSize : outKm;
    const keepOutside = outsideM >= OUTSIDE_MIN_M;
    const outsideUp = keepOutside && outKm > 0 ? (outUp * outsideM) / outKm : 0;
    const shortM = round10(asked - outsideUp - up);
    const outsideText = !i.outdoor ? outside : keepOutside ? say.outside(km(outsideM), hm(outsideUp)) : say.onlyHill;
    const walkText = walkM ? say.thereAndBack(km(walkM)) : '';
    const then = keepOutside || !i.outdoor ? say.then : '';
    const runTime = askedRunMinutes(i.target);
    const shortText = targetM > 0 && reps < pick.reps && shortM >= SHORT_LINE_M ? say.short(runTime === undefined ? km(targetM) : minutesText(runTime), hm(shortM)) : '';
    return {
      kind: 'spot',
      brief: briefSpot({ outsideKm: keepOutside ? km(outsideM) : undefined, reps, full: timesUp(asked, pick.s.climbM as number), name: pick.s.name, got: metres(outsideUp + up), short: round10(outsideUp + up) < asked, asked: metres(asked), time: runTime === undefined ? undefined : minutesText(runTime) }),
      title: isStair(pick.s) ? say.stairs : say.hill,
      facts: `${say.facts(outsideText, then, pick.s.name, reps, hm(up))}${walkText}${shortText}`,
      sum: say.sum(km((keepOutside ? outsideM : 0) + walkM + climbM), hm(outsideUp + up)),
      spotLine: say.spot(pick.s.name, formatNumberNL(pick.s.climbM as number, 0), travelText(i.from, pick.s)),
      spotId: pick.s.id,
      info: routeWayText.plus.info,
    };
  }
  if (i.spotsIncomplete) return undefined;
  const minutes = Math.ceil(missing / treadmillMetersPerMin / 5) * 5;
  const limit = i.driveLimitMin;
  return {
    kind: 'treadmill',
    brief: say.briefTreadmill(i.outdoor ? km(outKm) : undefined, minutes, TREADMILL_GRADE_PCT, metres(outUp + missing), metres(asked)),
    title: say.treadmill,
    facts: say.onTreadmill(outside, minutes, TREADMILL_GRADE_PCT, hm(missing)),
    sum: say.treadmillSum(km(outKm), hm(outUp + missing)),
    noSpotLine: limit === undefined ? say.noneListed : limit === 0 ? say.noneWalking : say.noneWithin(limit),
    info: TREADMILL_LINE,
  };
}
