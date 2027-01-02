// The muscle budget, the calculation behind Forge slim: a weekly target per muscle in fractional hard sets, the same
// unit as the week volume (weightOf). Adding, shortening, focus and running all calculate in it.

import { ONLY_BY_CHOICE } from '../../../data/exerciseFamilies';
import { EXERCISES } from '../../../data/exercises';
import { MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '../../../models/exercise';
import type { ExercisePrescription, ExercisePriority, SessionLog } from '../../../models/training';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { isWorkSet } from '../session/workSets';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { prescribedSets, setsOf, withoutLastSet } from '../program/prescribedSets';
import { weightOf, type WeekVolume } from './muscleVolume';
import { exerciseKey } from '../program/strengthHistory';

export type MuscleMode = 'groei' | 'kracht' | 'onderhoud';

/**
 * Every number is an advice. 8 for strength is no strength number: strength levels off per main lift around 4 sets a
 * week. It is 8 because the work is spread over two or three exercises, and what lies above the core of a main lift
 * is growth.
 */
export const BUDGET_ADVICE = { groei: 10, groeiMin: 6, groeiMax: 20, kracht: 8, onderhoud: 4, minimum: 4, sessionCap: 10, focusFactor: 1.5, stepFactor: 0.2 } as const;

/**
 * The volume profile, in fractional hard sets per week: up to `kern` the best return per set, up to `extra` still
 * efficient, up to `ruim` real but less, above that hardly any. Above `sessie` sets in one session a set for the same
 * muscle hardly adds anything. The profile never changes a target; it only helps to choose what goes when a session
 * is shortened.
 */
export type SetZone = 'kern' | 'extra' | 'ruim' | 'nauwelijks';
export const VOLUME_PROFILE = {
  groei: { kern: 4, extra: 10, ruim: 20 },
  // Per main lift and not per muscle. From 5 sets a set adds nothing for strength on average.
  kracht: { kern: 2, extra: 4, ruim: 4 },
  // Keeping the level takes 3 to 4 sets a week; more is not needed for this goal.
  onderhoud: { kern: 4, extra: 4, ruim: 4 },
  sessie: 10,
} as const;

/**
 * The zone of the nth hard set of a muscle this week, or for strength of a main lift. n starts at 1 and a fraction
 * counts upwards: 4.5 is the fifth set.
 */
export function setZone(mode: MuscleMode, n: number): SetZone {
  const p = VOLUME_PROFILE[mode];
  const k = Math.ceil(n - 1e-9);
  if (k <= p.kern) return 'kern';
  if (k <= p.extra) return 'extra';
  if (k <= p.ruim) return 'ruim';
  return 'nauwelijks';
}

/**
 * The square root model (Pelland et al. 2026): the return of w sets goes with the root of w. This is what a muscle
 * loses when its week value goes from `from` to `to`. Only an order, no promise about growth.
 */
export const returnLost = (from: number, to: number): number => Math.sqrt(Math.max(0, from)) - Math.sqrt(Math.max(0, to));

/**
 * The muscles with a weekly target of their own. The others are helpers: measured and shown, but without a target
 * they do not count in costs, limits or amber. A helper becomes a target muscle once its target is above 0.
 */
export const TARGET_MUSCLES: readonly MuscleGroup[] = ['quadriceps', 'hamstrings', 'glutes', 'calves', 'chest', 'lats', 'upper_back', 'side_delts', 'rear_delts', 'biceps', 'triceps'];

export type Budget = Record<MuscleGroup, number>;

// The present level is the median of this many weeks, and a step per block is at least this many sets.
const CURRENT_WEEKS = 4;
const STEP_SETS = 2;
// With a focus the rest goes to maintenance, 4 to 6: first to this top, and to 4 only when it still does not fit.
const KEEP_HIGH = 6;
// From this many heavy leg days per week the legs go to maintenance.
const RUN_LOAD_DAYS = 3;
const LEGS: readonly MuscleGroup[] = ['quadriceps', 'hamstrings', 'glutes'];
// The main lift keeps at least this many sets.
const KEEP_CORE_SETS = 2;
// The lead that a surplus gets when shortening on return, far above any loss in the root model.
const OVER_TIER = 1e6;
const EPS = 1e-9;

const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
const mapBudget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const addBudgets = (a: Budget, b: Budget): Budget => mapBudget((m) => a[m] + b[m]);

// 4 for a muscle with a target and never above that target; 0 without a target.
const minimumOf = (target: number): number => (target > 0 ? Math.min(BUDGET_ADVICE.minimum, target) : 0);

// The value of one work set per muscle. An unknown exercise gives zeros, and balance work never counts as a hard set,
// as in muscleVolume.ts.
function perSetValue(slot: Pick<ExercisePrescription, 'id' | 'exerciseName'>): Budget {
  const exercise = exerciseKey(slot.id, slot.exerciseName).exercise;
  if (!exercise || exercise.pattern === 'balance') return emptyBudget();
  return mapBudget((m) => weightOf(exercise, m));
}

/** The prescribed work sets per muscle, times the weight of the exercise. */
export function slotValue(slot: Pick<ExercisePrescription, 'id' | 'exerciseName' | 'sets' | 'setTargets'>): Budget {
  const sets = prescribedSets(slot);
  const one = perSetValue(slot);
  return mapBudget((m) => sets * one[m]);
}

export function sessionValue(slots: readonly ExercisePrescription[]): Budget {
  return slots.reduce((acc, s) => addBudgets(acc, slotValue(s)), emptyBudget());
}

export function weekValue(sessions: readonly (readonly ExercisePrescription[])[]): Budget {
  return sessions.reduce((acc, s) => addBudgets(acc, sessionValue(s)), emptyBudget());
}

const median = (xs: readonly number[]): number => {
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/**
 * Per muscle the median of the last four full weeks with strength logs. Only a starting point and a brake, never the
 * target. A week without strength is not in the list, so a vacation does not pull the median down. Only the last four
 * calendar weeks count, so after a long break it starts at 0.
 */
export function currentLevel(weeks: readonly WeekVolume[], today: string): Budget {
  const thisWeek = mondayOfWeek(today);
  const last = weeks
    .filter((w) => w.weekStart < thisWeek && w.weekStart >= addDays(thisWeek, -7 * CURRENT_WEEKS))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .slice(-CURRENT_WEEKS);
  if (last.length === 0) return emptyBudget();
  return mapBudget((m) => median(last.map((w) => w.sets[m] ?? 0)));
}

/**
 * The median of the work sets per strength training over the same window, or undefined without one. It counts the
 * sets as you did them, not as they were prescribed.
 */
export function currentTrainingSets(logs: readonly SessionLog[], today: string): number | undefined {
  const thisWeek = mondayOfWeek(today);
  const from = addDays(thisWeek, -7 * CURRENT_WEEKS);
  const sets = logs
    .filter((l) => l.type === 'strength' && l.completedDate < thisWeek && l.completedDate >= from)
    .map(workSetsOfLog)
    .filter((n) => n > 0);
  return sets.length === 0 ? undefined : median(sets);
}

/** The work sets of one log as you did them, with a correction from "Dit was eigenlijk". */
export const workSetsOfLog = (log: SessionLog): number =>
  (effectiveStrengthData(log) ?? []).reduce((n, e) => n + e.sets.filter(isWorkSet).length, 0);

/**
 * The target per muscle: the advice for its mode, or a number of your own. Without a mode a target muscle gets growth
 * and a helper 0. An own 0 on a target muscle means that you do not train it, and a number on a helper makes it a
 * target muscle. What you do now does not matter here.
 */
export function referenceTargets(modes: Partial<Record<MuscleGroup, MuscleMode | number>> = {}): Budget {
  return mapBudget((m) => {
    const own = modes[m];
    if (typeof own === 'number') return Math.max(0, own);
    if (own !== undefined) return BUDGET_ADVICE[own];
    return TARGET_MUSCLES.includes(m) ? BUDGET_ADVICE.groei : 0;
  });
}

/**
 * The working target of this block: from the present level towards the target by 2 sets or 20 percent, whichever is
 * more. Rounded up to whole sets, because ordinary rounding can make the step smaller than 2. Below the minimum it
 * goes to 4 at once.
 */
export function stepTargets(current: Budget, reference: Budget): Budget {
  return mapBudget((m) => {
    const ref = reference[m];
    if (!(ref > 0)) return 0;
    const now = Math.max(0, current[m] ?? 0);
    if (now >= ref) return ref;
    if (now < minimumOf(ref)) return minimumOf(ref);
    const step = Math.ceil(now + Math.max(STEP_SETS, now * BUDGET_ADVICE.stepFactor) - EPS);
    return Math.min(ref, Math.max(step, minimumOf(ref)));
  });
}

// How far a muscle is from the focus, in three zones: lower body, trunk, upper body. MUSCLE_GROUPS is in that order,
// with `core` between the two.
const CORE_INDEX = MUSCLE_GROUPS.indexOf('core');
const zoneOf = (m: MuscleGroup): number => {
  const i = MUSCLE_GROUPS.indexOf(m);
  return i < CORE_INDEX ? 0 : i === CORE_INDEX ? 1 : 2;
};

/**
 * A focus muscle goes to 1.5 times its own number, at most 20; from a number of 0 it starts at the growth target, or
 * focus would do nothing. When the week no longer fits, one other muscle at a time goes to maintenance: the furthest
 * from the focus first, all of them to 6 before any goes to 4. The focus itself never goes down. Spreading over the
 * days belongs to the week layout.
 */
export function focusTargets(base: Budget, focus: readonly MuscleGroup[] | undefined, fits: (t: Budget) => boolean): Budget {
  const targets: Budget = { ...base };
  const chosen = [...new Set(focus ?? [])].filter((m) => MUSCLE_GROUPS.includes(m));
  if (chosen.length === 0) return targets;
  for (const m of chosen) {
    const own = base[m] > 0 ? base[m] : BUDGET_ADVICE.groei;
    targets[m] = Math.max(base[m], Math.min(BUDGET_ADVICE.groeiMax, own * BUDGET_ADVICE.focusFactor));
  }
  if (fits(targets)) return targets;
  const distance = (m: MuscleGroup) => Math.min(...chosen.map((f) => Math.abs(zoneOf(m) - zoneOf(f))));
  const rest = MUSCLE_GROUPS.filter((m) => !chosen.includes(m))
    .map((m, i) => ({ m, i, d: distance(m) }))
    .sort((a, b) => b.d - a.d || a.i - b.i)
    .map((x) => x.m);
  for (const level of [KEEP_HIGH, BUDGET_ADVICE.onderhoud]) {
    for (const m of rest) {
      if (targets[m] <= level) continue;
      targets[m] = level;
      if (fits(targets)) return targets;
    }
  }
  return targets;
}

/**
 * With three or more heavy leg days in a week (long run, intervals, hills, trek) the legs go to maintenance for that
 * week, at most 6. Calves and shins stay out on purpose: a mountain or running goal needs a minimum for them.
 */
export function legsForRunLoad(targets: Budget, legHeavyEnduranceDays: number): Budget {
  const next: Budget = { ...targets };
  if (legHeavyEnduranceDays < RUN_LOAD_DAYS) return next;
  for (const m of LEGS) next[m] = Math.min(next[m], KEEP_HIGH);
  return next;
}

const PRIORITY_ORDER: Record<ExercisePriority, number> = { optional: 0, accessory: 1, core: 2 };

/**
 * Why a set went. `overschot`: the muscle stays at or above its target, or the set hits no target muscle. `volst`: it
 * drops below, but keeps the most in proportion. `meeste`: this muscle already gets the most this week, so the set
 * adds the least there. `rand_gebroken`: a main muscle drops below its minimum.
 */
export type TrimReason = 'overschot' | 'volst' | 'meeste' | 'rand_gebroken';
export type WhenStuck = 'tijd' | 'minimum';
/**
 * Which set goes first. `rendement` (the advice): the one that adds the least in the root model. `vulgraad`: one of
 * the muscle that is fullest in proportion to its target.
 */
export type TrimOrder = 'rendement' | 'vulgraad';

export interface TrimResult {
  slots: ExercisePrescription[];
  /** How many sets went per exercise, in the order of the session. */
  removed: { id: string; sets: number }[];
  /**
   * Per set that went, in order: the exercise, the reason and the muscle the sentence names. No muscle when the set
   * hits no target muscle.
   */
  steps: { id: string; reason: TrimReason; muscle?: MuscleGroup }[];
  /** Target muscles that dropped below their minimum by this. One that was already below is not in it. */
  broken: MuscleGroup[];
  /** Work sets above `maxSets` that are still there, because the main lift keeps its 2 sets. */
  over: number;
}

/**
 * Takes sets away, one at a time, until the session has at most `maxSets` work sets. `weekSoFar` is the rest of the
 * week without this session.
 * - `vulgraad`: the fill is the week value divided by the target. A set counts as the lowest fill, after it goes, of
 *   the target muscles it hits, and the highest goes first.
 * - `rendement`: the set with the least loss (returnLost) goes first. A surplus always goes before it.
 * - A set that hits no target muscle goes first in both.
 * - When equal: an exercise without `keep` (mountain muscles), the main muscle that stays fullest, extra before
 *   accessory before core, the exercise with the most sets left, and then the last one in the session.
 * - The core keeps at least 2 sets, and no set goes when a main muscle would then be below its minimum. With
 *   `whenStuck` "tijd" a second round drops that last rule and names the muscles in `broken`.
 * Without `order` it uses `vulgraad`, so a caller without the setting sees no change.
 * With `muscleCap` first sets go of the muscle that is furthest above its limit in this session, by the same order and
 * only from exercises without `keep`. That is a hard limit, so it also goes below the minimum of the week and, only when
 * nothing else is left, below the 2 sets.
 */
export function trimByBudget(args: { slots: ExercisePrescription[]; maxSets: number; targets: Budget; weekSoFar: Budget; whenStuck?: WhenStuck; order?: TrimOrder; keep?: (slot: ExercisePrescription) => boolean; muscleCap?: Budget }): TrimResult {
  const { slots, targets } = args;
  const byReturn = args.order === 'rendement';
  const guarded = slots.map((s) => !!args.keep?.(s));
  const maxSets = Number.isFinite(args.maxSets) ? Math.max(0, args.maxSets) : Infinity;
  const whenStuck = args.whenStuck ?? 'tijd';
  const overCap = (list: ExercisePrescription[]): MuscleGroup | undefined => {
    const cap = args.muscleCap;
    if (!cap) return undefined;
    const value = sessionValue(list);
    return MUSCLE_GROUPS.filter((m) => value[m] > cap[m] + EPS).sort((a, b) => value[b] - cap[b] - (value[a] - cap[a]))[0];
  };
  if (setsOf(slots) <= maxSets && !overCap(slots)) return { slots, removed: [], steps: [], broken: [], over: 0 };
  const list = [...slots];
  const one = slots.map(perSetValue);
  const floor = slots.map((s) => (s.priority === 'core' ? Math.min(KEEP_CORE_SETS, prescribedSets(s)) : 0));
  const touched = one.map((v) => MUSCLE_GROUPS.filter((m) => v[m] > 0 && targets[m] > 0));
  const drivers = one.map((v, i) => touched[i].filter((m) => v[m] >= 1 - EPS));
  let week = addBudgets(args.weekSoFar, sessionValue(list));
  const steps: TrimResult['steps'] = [];
  const broken = new Set<MuscleGroup>();

  interface Choice { i: number; after: Budget; score: number; driverFill: number }
  const fill = (value: Budget, m: MuscleGroup) => value[m] / targets[m];
  const lowest = (value: Budget, muscles: readonly MuscleGroup[]) => (muscles.length === 0 ? Infinity : Math.min(...muscles.map((m) => fill(value, m))));
  // By return: a surplus always goes first, and a muscle below its target gives nothing while another is above its
  // target. Within those two the least loss has the highest score. When equal, the set whose main muscle keeps the
  // most goes, in sets and not in proportion.
  const lost = (value: Budget, muscles: readonly MuscleGroup[]) => muscles.reduce((sum, m) => sum + returnLost(week[m], value[m]), 0);
  const most = (value: Budget, muscles: readonly MuscleGroup[]) => (muscles.length === 0 ? Infinity : Math.max(...muscles.map((m) => value[m])));
  const same = (a: number, b: number) => a === b || Math.abs(a - b) <= EPS;
  const below = (value: Budget, m: MuscleGroup) => value[m] < minimumOf(targets[m]) - EPS;
  const better = (a: Choice, b: Choice): boolean => {
    if (!same(a.score, b.score)) return a.score > b.score;
    if (guarded[a.i] !== guarded[b.i]) return !guarded[a.i];
    if (!same(a.driverFill, b.driverFill)) return a.driverFill > b.driverFill;
    const pa = PRIORITY_ORDER[slots[a.i].priority];
    const pb = PRIORITY_ORDER[slots[b.i].priority];
    if (pa !== pb) return pa < pb;
    const sa = prescribedSets(list[a.i]);
    const sb = prescribedSets(list[b.i]);
    if (sa !== sb) return sa > sb;
    return a.i > b.i;
  };

  const step = (withMinimum: boolean, of?: MuscleGroup, core = true): boolean => {
    let best: Choice | undefined;
    for (let i = 0; i < list.length; i++) {
      if (prescribedSets(list[i]) <= (core ? floor[i] : 0) || (of && (guarded[i] || !(one[i][of] > 0)))) continue;
      const after = mapBudget((m) => week[m] - one[i][m]);
      if (withMinimum && drivers[i].some((m) => below(after, m))) continue;
      const choice = byReturn
        ? { i, after, score: touched[i].length === 0 ? Infinity : (lowest(after, touched[i]) >= 1 - EPS ? OVER_TIER : 0) - lost(after, touched[i]), driverFill: most(after, drivers[i]) }
        : { i, after, score: lowest(after, touched[i]), driverFill: lowest(after, drivers[i]) };
      if (!best || better(choice, best)) best = choice;
    }
    if (!best) return false;
    const { i, after } = best;
    // The second round: `fell` holds main muscles that drop below their minimum by this set, and only those go to
    // `broken`. `stillUnder` also holds those that were already below, which keeps the reason rand_gebroken.
    const fell = withMinimum ? [] : drivers[i].filter((m) => below(after, m) && !below(week, m));
    const stillUnder = withMinimum ? [] : drivers[i].filter((m) => below(after, m));
    // The muscle the sentence names: a main muscle when there is one, else a target muscle that is hit; the tightest
    // one, or by return the one that keeps the most.
    const pool = [...(drivers[i].length > 0 ? drivers[i] : touched[i])];
    const named = fell[0] ?? stillUnder[0] ?? (byReturn ? pool.sort((a, b) => after[b] - after[a]) : pool.sort((a, b) => fill(after, a) - fill(after, b)))[0];
    const reason: TrimReason = stillUnder.length > 0 ? 'rand_gebroken' : named === undefined || fill(after, named) >= 1 - EPS ? 'overschot' : byReturn ? 'meeste' : 'volst';
    for (const m of fell) broken.add(m);
    steps.push(named === undefined ? { id: slots[i].id, reason } : { id: slots[i].id, reason, muscle: named });
    list[i] = withoutLastSet(list[i]);
    week = after;
    return true;
  };

  for (let m = overCap(list); m && (step(false, m) || step(false, m, false)); m = overCap(list));
  while (setsOf(list) > maxSets && step(true));
  if (whenStuck === 'tijd') while (setsOf(list) > maxSets && step(false));

  const removed = slots.flatMap((s, i) => {
    const sets = prescribedSets(s) - prescribedSets(list[i]);
    return sets > 0 ? [{ id: s.id, sets }] : [];
  });
  const kept = list.filter((s) => prescribedSets(s) > 0);
  return { slots: kept, removed, steps, broken: MUSCLE_GROUPS.filter((m) => broken.has(m)), over: Math.max(0, setsOf(kept) - maxSets) };
}

/**
 * Done and planned against the target. `belowMin` only for a target muscle that stays below its minimum with both
 * together; never for a helper or a muscle at 0.
 */
export function budgetLine(value: Budget, targets: Budget, muscle: MuscleGroup, planned?: Budget): { done: number; planned: number; target: number; belowMin: boolean } {
  const done = value[muscle] ?? 0;
  const later = planned?.[muscle] ?? 0;
  const target = targets[muscle] ?? 0;
  return { done, planned: later, target, belowMin: target > 0 && done + later < minimumOf(target) - EPS };
}

// `ruil` means that a surplus had to give up a set first.
type FillReason = 'tekort' | 'onder_minimum' | 'ruil';

export interface FillResult {
  slots: ExercisePrescription[];
  /** How many sets were added per exercise, in the order of the session; new exercises last. */
  added: { id: string; sets: number }[];
  /** How many sets went per exercise for a swap. */
  removed: { id: string; sets: number }[];
  /** Per step, in order. `paidBy` holds the exercises that gave up a set for a swap, one id per set. */
  steps: { id: string; muscle: MuscleGroup; reason: FillReason; sets: number; isNew: boolean; paidBy?: string[] }[];
  /** The chosen muscles that still stand below their working target: the honest shortage for the screen. */
  short: MuscleGroup[];
}

// The most sets per exercise.
const FILL_MAX_SETS = 5;
// A new isolation exercise starts with this many sets.
const FILL_NEW_SETS = 2;
// The most muscles at once.
const FILL_MUSCLES = 3;
// Isolation is one joint. Calf, shin and hip count too, because the main muscle does all the work there.
const ISOLATION_PATTERNS = new Set<string>(['isolation_arm', 'isolation_shoulder', 'isolation_leg', 'isolation_upper', 'calf', 'shin', 'hip']);
/** The prefix of a place that topping up makes. Equal to no other prefix (`erbij:`, `mf-`). */
export const FILL_SLOT_PREFIX = 'budget:';

export function withExtraSet(slot: ExercisePrescription): ExercisePrescription {
  if (slot.setTargets && slot.setTargets.length > 0) {
    const setTargets = [...slot.setTargets, slot.setTargets.at(-1)!];
    return { ...slot, setTargets, sets: setTargets.length };
  }
  return { ...slot, sets: slot.sets + 1 };
}

/**
 * The place for a new isolation exercise. forgeSlots.ts builds it the same way, so Forge and the proposal show the
 * same exercise.
 */
export function fillSlotFor(exercise: Pick<Exercise, 'id' | 'name' | 'pattern'>, sets: number): ExercisePrescription {
  return { id: `${FILL_SLOT_PREFIX}${exercise.id}`, exerciseName: exercise.name, sets, reps: exercise.pattern === 'calf' || exercise.pattern === 'shin' ? '12-15' : '10-12', priority: 'accessory' };
}

// A new exercise for a muscle: isolation with this muscle as the only main one, no ladder step and no hold. The first
// by id, so the order of EXERCISES does not matter.
function isolationFor(m: MuscleGroup, allowed: (e: Exercise) => boolean, present: ReadonlySet<string>): Exercise | undefined {
  return EXERCISES.filter(
    (e) => ISOLATION_PATTERNS.has(e.pattern) && e.primary.length === 1 && e.primary[0] === m && weightOf(e, m) >= 1 - EPS && !e.ladder && !ONLY_BY_CHOICE.has(e.id) && e.measure !== 'hold' && !present.has(e.id) && allowed(e),
  ).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
}

/**
 * Adds sets to one session up to the working target. `maxSets` is the time (Infinity is no limit) and `weekSoFar` the
 * rest of the week without this session. The caller decides which day of the week.
 * - At most 3 muscles below their target: those below the minimum first, then the lowest fill. The tightest gets the
 *   next step.
 * - One set more on an exercise with this muscle as a main one that is no core and has less than 5 sets, once per
 *   exercise. Else one new isolation exercise at the end. Never a set on the core.
 * - No step brings a muscle above 10 sets in this session.
 * - Without time left a surplus pays: a set goes only when each of its main muscles stays at or above `reference`.
 *   Without a surplus the muscle stays short.
 */
export function fillByBudget(args: {
  slots: ExercisePrescription[];
  maxSets: number;
  targets: Budget;
  weekSoFar: Budget;
  reference?: Budget;
  allowed?: (exercise: Exercise) => boolean;
}): FillResult {
  const { targets } = args;
  const reference = args.reference ?? targets;
  const allowed = args.allowed ?? (() => true);
  const maxSets = Number.isFinite(args.maxSets) ? Math.max(0, args.maxSets) : Infinity;
  const list = [...args.slots];
  const original = args.slots.map(prescribedSets);
  const one = list.map(perSetValue);
  // `bumped` holds places that already got one set this time, `gained` every place that got something.
  const bumped = new Set<number>();
  const gained = new Set<number>();
  // At most one new exercise per muscle.
  const freshFor = new Set<MuscleGroup>();
  // Places that gave up a set for a swap do not get one back.
  const paid = new Set<number>();
  const steps: FillResult['steps'] = [];
  let week = addBudgets(args.weekSoFar, sessionValue(list));
  let session = sessionValue(list);
  const fill = (value: Budget, m: MuscleGroup) => value[m] / targets[m];
  const under = (m: MuscleGroup) => week[m] < minimumOf(targets[m]) - EPS;
  const order = (a: MuscleGroup, b: MuscleGroup) =>
    Number(under(b)) - Number(under(a)) || fill(week, a) - fill(week, b) || MUSCLE_GROUPS.indexOf(a) - MUSCLE_GROUPS.indexOf(b);
  const chosen = MUSCLE_GROUPS.filter((m) => targets[m] > 0 && week[m] < targets[m] - EPS)
    .sort(order)
    .slice(0, FILL_MUSCLES);
  const blocked = new Set<MuscleGroup>();
  const present = new Set(list.map((s) => exerciseKey(s.id, s.exerciseName).exercise?.id).filter((id): id is string => !!id));
  const fitsSession = (value: Budget, times: number) => MUSCLE_GROUPS.every((m) => value[m] === 0 || session[m] + value[m] * times <= BUDGET_ADVICE.sessionCap + EPS);
  const otherFill = (i: number, m: MuscleGroup) => Math.max(0, ...MUSCLE_GROUPS.filter((x) => x !== m && one[i][x] > 0 && targets[x] > 0).map((x) => fill(week, x)));

  // Frees this many sets from the surplus, all or nothing. A set may go only when each of its main muscles stays at
  // or above its target, and never one that hits the muscle we add to or a place that got something this time. Of the
  // rest the highest fill goes; when equal, the last one.
  const makeRoom = (needed: number, keepOff: ReadonlySet<number>, m: MuscleGroup): number[] | undefined => {
    const taken: number[] = [];
    let w = week;
    const counts = list.map(prescribedSets);
    for (let k = 0; k < needed; k++) {
      let best: { i: number; score: number } | undefined;
      for (let i = 0; i < list.length; i++) {
        if (keepOff.has(i) || gained.has(i) || one[i][m] > 0) continue;
        // The core keeps 2 sets and any other exercise at least 1, so a swap never makes an exercise disappear in
        // silence.
        const floor = list[i].priority === 'core' ? Math.min(KEEP_CORE_SETS, original[i] ?? 0) : 0;
        if (counts[i] <= Math.max(floor, 1)) continue;
        const touched = MUSCLE_GROUPS.filter((x) => one[i][x] > 0 && reference[x] > 0);
        const drivers = touched.filter((x) => one[i][x] >= 1 - EPS);
        if (drivers.length === 0) continue;
        if (drivers.some((x) => w[x] - one[i][x] < reference[x] - EPS)) continue;
        const score = Math.min(...touched.map((x) => (w[x] - one[i][x]) / reference[x]));
        if (!best || score > best.score + EPS || (Math.abs(score - best.score) <= EPS && i > best.i)) best = { i, score };
      }
      if (!best) return undefined;
      taken.push(best.i);
      counts[best.i] -= 1;
      w = mapBudget((m) => w[m] - one[best!.i][m]);
    }
    return taken;
  };
  const applyRoom = (taken: readonly number[]) => {
    for (const i of taken) {
      paid.add(i);
      list[i] = withoutLastSet(list[i]);
      week = mapBudget((m) => week[m] - one[i][m]);
      session = mapBudget((m) => session[m] - one[i][m]);
    }
  };

  for (;;) {
    const m = chosen.filter((x) => !blocked.has(x) && week[x] < targets[x] - EPS).sort(order)[0];
    if (m === undefined) break;
    const reason: FillReason = under(m) ? 'onder_minimum' : 'tekort';
    const room = maxSets - setsOf(list);
    const existing = list
      .map((s, i) => ({ s, i }))
      .filter(({ s, i }) => s.priority !== 'core' && !bumped.has(i) && !paid.has(i) && one[i][m] >= 1 - EPS && prescribedSets(s) > 0 && prescribedSets(s) < FILL_MAX_SETS && fitsSession(one[i], 1))
      .sort((a, b) => otherFill(a.i, m) - otherFill(b.i, m) || a.i - b.i)[0];
    if (existing) {
      const freed = room >= 1 ? [] : makeRoom(1, new Set([existing.i]), m);
      if (freed) {
        applyRoom(freed);
        list[existing.i] = withExtraSet(list[existing.i]);
        bumped.add(existing.i);
        gained.add(existing.i);
        week = mapBudget((x) => week[x] + one[existing.i][x]);
        session = mapBudget((x) => session[x] + one[existing.i][x]);
        steps.push({ id: list[existing.i].id, muscle: m, reason: freed.length > 0 ? 'ruil' : reason, sets: 1, isNew: false, ...(freed.length > 0 ? { paidBy: freed.map((i) => list[i].id) } : {}) });
        continue;
      }
    }
    const fresh = freshFor.has(m) ? undefined : isolationFor(m, allowed, present);
    if (fresh) {
      const value = mapBudget((x) => weightOf(fresh, x));
      if (fitsSession(value, FILL_NEW_SETS)) {
        const freed = room >= FILL_NEW_SETS ? [] : makeRoom(FILL_NEW_SETS - Math.max(0, room), new Set(), m);
        if (freed) {
          applyRoom(freed);
          const slot = fillSlotFor(fresh, FILL_NEW_SETS);
          list.push(slot);
          one.push(value);
          original.push(0);
          gained.add(list.length - 1);
          freshFor.add(m);
          present.add(fresh.id);
          week = mapBudget((x) => week[x] + value[x] * FILL_NEW_SETS);
          session = mapBudget((x) => session[x] + value[x] * FILL_NEW_SETS);
          steps.push({ id: slot.id, muscle: m, reason: freed.length > 0 ? 'ruil' : reason, sets: FILL_NEW_SETS, isNew: true, ...(freed.length > 0 ? { paidBy: freed.map((i) => list[i].id) } : {}) });
          continue;
        }
      }
    }
    blocked.add(m);
  }

  const added = list.flatMap((s, i) => {
    const sets = prescribedSets(s) - (original[i] ?? 0);
    return sets > 0 ? [{ id: s.id, sets }] : [];
  });
  const removed = args.slots.flatMap((s, i) => {
    const sets = prescribedSets(s) - prescribedSets(list[i]);
    return sets > 0 ? [{ id: s.id, sets }] : [];
  });
  return {
    slots: steps.length === 0 ? args.slots : list.filter((s) => prescribedSets(s) > 0),
    added,
    removed,
    steps,
    short: MUSCLE_GROUPS.filter((m) => chosen.includes(m) && week[m] < targets[m] - EPS),
  };
}
