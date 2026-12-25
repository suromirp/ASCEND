import { isRecord, isNum } from '../../../../utils/guards';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../../../models/exercise';
import type { StrengthLevel } from '../../../../data/goalGrowth';
import { cleanFocusLevels, type FocusLevels } from './focusLevels';
import { STRENGTH_LEVELS } from './levelHistory';
import { readStrengthAim, type StrengthAim } from './strengthChoices';
import { isoMoment, isRealDay, isMuscle } from './storedValues';

/**
 * The plan of one strategy.
 * - `focus.levels`: the level per group; an absent group is on 'normaal'. `focus.muscles` is then the union of the
 *   muscles on 'meer'. A block without `levels` counts through focusTargets. `focus.aim`: the goal at the Akkoord on
 *   those levels; an older block has none. `focus.heavyRunDays`: the heavy running days its week was made with.
 * - `lightWeeks`: weeks in which Forge gives fewer sets. Only added; undoing sets `undoneAt` on the same row.
 * - `lightAsked`: the day of Liever niet on a light week, so it does not come back at once.
 * - `restartAsked`: the day of your last strength log before the pause you said Liever niet to, so the proposal does
 *   not come back for that pause and does after a new training.
 * - `ramp`: the build-up of the Akkoord. `rampFull`: the Mondays on which you tapped "Deze week volle volume", only
 *   added.
 */
export interface ForgePlanEntry {
  focus?: { muscles: MuscleGroup[]; from: string; levels?: FocusLevels; aim?: StrengthAim; heavyRunDays?: number };
  lightWeeks?: LightWeekRow[];
  lightAsked?: string;
  restartAsked?: string;
  ramp?: RampEntry;
  rampFull?: string[];
  /**
   * The build-up that ran at the Akkoord on new trainings that start later. It holds before the Monday `until`, for the
   * old trainings that are still planned. `fixed`: from that Monday on at most so many sets per training. `full`: the Mondays with
   * "Deze week volle volume".
   */
  rampKept?: { until: string; ramp: RampEntry; fixed?: { weekStart: string; sets: number }; full?: string[] };
  /**
   * Starting and fixing a build-up in a running block, as rows with Akkoord. Only added; going back sets `undoneAt`
   * on the same row. `rampAsked` is the day of Liever niet, and then there is no new proposal for this block for four
   * weeks.
   */
  rampRows?: RampRow[];
  rampAsked?: string;
  /**
   * The level at the start of the block, fixed at Akkoord. Only a block with this field reads the level; an older
   * block counts as it did.
   */
  level?: { boven: StrengthLevel; benen: StrengthLevel };
  /**
   * When the last Akkoord on this block was given (ISO). A row in `rampRows` from before that no longer counts, but
   * it stays.
   */
  acceptedAt?: string;
}
// An accepted proposal about the build-up. `start`: a block without one gets one from the Monday `weekStart`
// (`ramp`). `vast`: the block stops growing from `weekStart`, with at most `sets` working sets per training.
// `undoneAt`: undone, and the row stays.
const RAMP_ROW_KINDS = ['start', 'vast'] as const;
export type RampRowKind = (typeof RAMP_ROW_KINDS)[number];
export interface RampRow {
  kind: RampRowKind;
  weekStart: string;
  at: string;
  ramp?: RampEntry;
  sets?: number;
  undoneAt?: string;
}
/**
 * The build-up of a block from the Monday `from`, in hard sets per week per muscle: the real volume (`start`, the
 * median of the last four weeks with logs) and the full volume of the trainings (`full`). An absent muscle has 0 in
 * `start` and does not take part in `full`.
 */
export interface RampEntry {
  from: string;
  start: Partial<Record<MuscleGroup, number>>;
  full: Partial<Record<MuscleGroup, number>>;
  /** When the Akkoord wrote this (ISO). */
  at: string;
  /**
   * The build-up also has a limit per training. An older build-up lacks this field and counts as it did. `start`: the
   * median of the working sets per strength training in your last four weeks with logs; absent without history, and
   * then week 1 has no limit.
   */
  perTraining?: { start?: number };
}
// How much the volume grows per week at most, or at least 1 set.
export const RAMP_STEPS: readonly number[] = [0.1, 0.15, 0.2];
export const RAMP_STEP_ADVICE = 0.2;
// Where a light week comes from: the proposal at the end of a block (or after the maximum), a pause, a signal, your own
// choice, or a rest week of your plan. The last one is only written when you train through that week.
const LIGHT_WEEK_SOURCES = ['blokeinde', 'pauze', 'signaal', 'zelf', 'plan'] as const;
export type LightWeekSource = (typeof LIGHT_WEEK_SOURCES)[number];
export interface LightWeekRow {
  /** The Monday of the week. */
  weekStart: string;
  /** The share of the sets that stays (0.5 is half), above 0 and at most 1. */
  setsFactor: number;
  /**
   * Never written: the weight after a pause comes from the setting that starts lighter after a pause. A stored row
   * with this field stays valid.
   */
  weightFactor?: number;
  from: LightWeekSource;
  /** When the row was written (ISO). */
  at: string;
  /** When it was undone. The row stays. */
  undoneAt?: string;
}
// How much lighter, and at most how many weeks between two light weeks.
export const LIGHT_WEEK_SETS: readonly number[] = [0.33, 0.5, 0.67];
export const LIGHT_WEEK_SETS_ADVICE = 0.5;
/** The rest weeks of the plan do not count in Forge, by your own word, so the app no longer asks. */
export const LIGHT_PLAN_OFF = 'uit';
export const LIGHT_WEEK_MAX: readonly number[] = [6, 8, 10, 12];
export const LIGHT_WEEK_MAX_ADVICE = 8;
// Fewer sets after a pause, after this many days without a strength log.
export const RESTART_DAYS: readonly number[] = [14, 21, 28, 42];
export const RESTART_DAYS_ADVICE = 28;
const FORGE_PLAN_LIMITS = { maxEntries: 20, maxIdLength: 60, maxMuscles: MUSCLE_GROUPS.length };

const LIGHT_WEEK_LIMITS = { maxRows: 200 };
const isFactor = (v: unknown): v is number => isNum(v) && v > 0 && v <= 1;
/**
 * Undefined for a broken row: no real Monday, no factor between 0 and 1, an unknown source or no moment. Otherwise
 * the row stays as it was.
 */
export function intactLightWeek(raw: unknown): LightWeekRow | undefined {
  if (!isRecord(raw) || !isRealDay(raw.weekStart) || !isFactor(raw.setsFactor)) return undefined;
  const from = LIGHT_WEEK_SOURCES.find((v) => v === raw.from);
  const at = isoMoment(raw.at);
  if (!from || !at) return undefined;
  if (raw.weightFactor !== undefined && !isFactor(raw.weightFactor)) return undefined;
  if (raw.undoneAt !== undefined && !isoMoment(raw.undoneAt)) return undefined;
  return {
    weekStart: raw.weekStart,
    setsFactor: raw.setsFactor,
    ...(raw.weightFactor !== undefined ? { weightFactor: raw.weightFactor as number } : {}),
    from,
    at,
    ...(raw.undoneAt !== undefined ? { undoneAt: raw.undoneAt as string } : {}),
  };
}

// What a backup of lightWeeks keeps: all rows that are not broken, in their own order.
function cleanLightWeeks(raw: unknown): LightWeekRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.map(intactLightWeek).filter((r): r is LightWeekRow => !!r);
}

/** How many rows of lightWeeks in a raw forgePlan are broken; they fall away and are counted. */
export function brokenLightWeeks(raw: unknown): number {
  if (!isRecord(raw)) return 0;
  let n = 0;
  for (const value of Object.values(raw)) {
    if (!isRecord(value) || !Array.isArray(value.lightWeeks)) continue;
    n += value.lightWeeks.length - (cleanLightWeeks(value.lightWeeks)?.length ?? 0);
  }
  return n;
}

function cleanFocus(raw: unknown): ForgePlanEntry['focus'] | undefined {
  if (!isRecord(raw) || !Array.isArray(raw.muscles) || !isRealDay(raw.from)) return undefined;
  const muscles = [...new Set(raw.muscles.filter(isMuscle))].slice(0, FORGE_PLAN_LIMITS.maxMuscles);
  const levels = raw.levels === undefined ? undefined : cleanFocusLevels(raw.levels);
  // With levels `muscles` may be empty (nothing on Meer); without them an empty focus is no focus.
  const aim = readStrengthAim(raw.aim);
  const heavy = raw.heavyRunDays;
  const heavyRunDays = typeof heavy === 'number' && Number.isInteger(heavy) && heavy >= 0 && heavy <= 7 ? heavy : undefined;
  if (levels) return { muscles, from: raw.from, levels, ...(aim ? { aim } : {}), ...(heavyRunDays !== undefined ? { heavyRunDays } : {}) };
  return muscles.length > 0 ? { muscles, from: raw.from } : undefined;
}

/**
 * What a backup of forgePlan keeps. An empty record stays (empty is valid); a broken focus falls away and the
 * strategy itself stays.
 */
export function cleanForgePlan(raw: unknown): Record<string, ForgePlanEntry> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, ForgePlanEntry> = {};
  let n = 0;
  for (const [id, value] of Object.entries(raw)) {
    if (id.length === 0 || id.length > FORGE_PLAN_LIMITS.maxIdLength || n >= FORGE_PLAN_LIMITS.maxEntries) continue;
    if (!isRecord(value)) continue;
    const entry: ForgePlanEntry = {};
    const focus = cleanFocus(value.focus);
    if (focus) entry.focus = focus;
    const light = cleanLightWeeks(value.lightWeeks);
    if (light) entry.lightWeeks = light;
    if (isRealDay(value.lightAsked)) entry.lightAsked = value.lightAsked;
    if (isRealDay(value.restartAsked)) entry.restartAsked = value.restartAsked;
    const ramp = cleanRamp(value.ramp);
    if (ramp) entry.ramp = ramp;
    const kept = cleanRampKept(value.rampKept);
    if (kept) entry.rampKept = kept;
    if (Array.isArray(value.rampFull)) entry.rampFull = [...new Set(value.rampFull.filter(isRealDay))].slice(0, LIGHT_WEEK_LIMITS.maxRows);
    if (Array.isArray(value.rampRows)) entry.rampRows = value.rampRows.map(intactRampRow).filter((r): r is RampRow => !!r).slice(0, LIGHT_WEEK_LIMITS.maxRows);
    if (isRealDay(value.rampAsked)) entry.rampAsked = value.rampAsked;
    const level = cleanBlockLevel(value.level);
    if (level) entry.level = level;
    const acceptedAt = isoMoment(value.acceptedAt);
    if (acceptedAt) entry.acceptedAt = acceptedAt;
    out[id] = entry;
    n++;
  }
  return out;
}

// The sets per muscle of a build-up: only known muscles with a number from 0 to 100.
function cleanRampSets(raw: unknown): Partial<Record<MuscleGroup, number>> | undefined {
  if (!isRecord(raw)) return undefined;
  const out: Partial<Record<MuscleGroup, number>> = {};
  for (const [m, v] of Object.entries(raw)) if (isMuscle(m) && isNum(v) && v >= 0 && v <= 100) out[m] = v;
  return out;
}

// A build-up is whole or falls away: a real Monday, both lists and a moment.
function cleanRamp(raw: unknown): RampEntry | undefined {
  if (!isRecord(raw) || !isRealDay(raw.from)) return undefined;
  const start = cleanRampSets(raw.start);
  const full = cleanRampSets(raw.full);
  const at = isoMoment(raw.at);
  if (!start || !full || !at || Object.keys(full).length === 0) return undefined;
  const per = isRecord(raw.perTraining)
    ? { ...(isNum(raw.perTraining.start) && raw.perTraining.start > 0 && raw.perTraining.start <= 200 ? { start: raw.perTraining.start } : {}) }
    : undefined;
  return { from: raw.from, start, full, at, ...(per ? { perTraining: per } : {}) };
}

function cleanRampKept(raw: unknown): ForgePlanEntry['rampKept'] | undefined {
  if (!isRecord(raw) || !isRealDay(raw.until)) return undefined;
  const ramp = cleanRamp(raw.ramp);
  if (!ramp) return undefined;
  const { fixed } = raw;
  const full = Array.isArray(raw.full) ? raw.full.filter(isRealDay).slice(0, LIGHT_WEEK_LIMITS.maxRows) : [];
  return { until: raw.until, ramp, ...(isRecord(fixed) && isRealDay(fixed.weekStart) && isSetCount(fixed.sets) ? { fixed: { weekStart: fixed.weekStart, sets: fixed.sets } } : {}), ...(full.length > 0 ? { full } : {}) };
}

const isSetCount = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && v >= 1 && v <= 200;

// A row of a proposal about the build-up is whole or falls away: a known kind, a real Monday and a moment; a start
// with a whole build-up, fixing with 1 to 200 sets. Otherwise the row stays as it was.
function intactRampRow(raw: unknown): RampRow | undefined {
  if (!isRecord(raw) || !isRealDay(raw.weekStart)) return undefined;
  const kind = RAMP_ROW_KINDS.find((k) => k === raw.kind);
  const at = isoMoment(raw.at);
  if (!kind || !at) return undefined;
  if (raw.undoneAt !== undefined && !isoMoment(raw.undoneAt)) return undefined;
  const undone = raw.undoneAt !== undefined ? { undoneAt: raw.undoneAt as string } : {};
  if (kind === 'start') {
    const ramp = cleanRamp(raw.ramp);
    return ramp ? { kind, weekStart: raw.weekStart, at, ramp, ...undone } : undefined;
  }
  if (!isSetCount(raw.sets)) return undefined;
  return { kind, weekStart: raw.weekStart, at, sets: raw.sets, ...undone };
}

const isStrengthLevel = (v: unknown): v is StrengthLevel => (STRENGTH_LEVELS as readonly unknown[]).includes(v);
function cleanBlockLevel(raw: unknown): ForgePlanEntry['level'] | undefined {
  if (!isRecord(raw) || !isStrengthLevel(raw.boven) || !isStrengthLevel(raw.benen)) return undefined;
  return { boven: raw.boven, benen: raw.benen };
}
