// A strength week from rules: per day the kind and the exercises, and per muscle done against target ("7/10").
// First the kinds of day, then their places in the week (a heavy leg day becomes light when the hard rule cannot be
// met), then filling up to the target per muscle. Deterministic: no clock, no chance, and when equal the first choice
// in a fixed order.

import { MUSCLE_GROUPS, type Exercise, type MovementPattern, type MuscleGroup } from '../../../models/exercise';
import type { ExercisePrescription } from '../../../models/training';
import { aimPrescription, AIM_MAX_SETS, STARTER_MAX_SETS, STARTER_RPE, fixedReps, type RepsKind } from './aimPrescription';
import { FOCUS_GROUPS, type FocusGroupId } from './focusAdvice';
import { DAY_KINDS, UPPER_HEAVY_FOUR, layoutKinds, layoutOfKinds, type BlockLayout, type DayKind } from './blockLayout';
import { exerciseOrder } from './exerciseOrder';
import { exerciseKey } from './strengthHistory';
import { focusCapacity, focusDayKinds, focusPlanInput, type FocusPlan, type FocusPlanInput } from './focusPlan';
import { setsText, spokenMuscle, verb } from '../session/forgeReasons';
import { BUDGET_ADVICE, TARGET_MUSCLES, weekValue, type Budget } from '../muscles/muscleBudget';
import { muscleWeekTargets } from '../muscles/muscleWeekTargets';
import { weightOf } from '../muscles/muscleVolume';
import { COMPOUND, EPS, HALF_SET, MIN_PER_SET, NEW_SETS, PATTERNS, RULE_EXERCISE_IDS, TIMED, crowding, dayMinutes, emptyBudget, fillWeek, fitsCap, fitsTime, keptStart, makeRoom, permutations, sameWeek, shortOf, weekOf, type DayFill, type Room, type Seed } from './fillWeek';
import { SETS_PER_SESSION_ADVICE, type FocusPlaces, type StrengthAim } from './strengthSettings/strengthChoices';
import type { FocusLevelGroup, FocusLevels } from './strengthSettings/focusLevels';

export { RULE_EXERCISE_IDS } from './fillWeek';
export { dayKindsFor, layoutKinds, layoutsFor, type BlockLayout, type DayKind } from './blockLayout';
/** A run or hike in the week. Only 'rustig' is not heavy for the legs. */
export type RunKind = 'lang' | 'interval' | 'heuvel' | 'afdalen' | 'tocht' | 'rustig';
export interface RunDay {
  /** 0 is Monday, 6 is Sunday. */
  weekday: number;
  kind: RunKind;
}

export interface WeekRulesInput {
  days: number;
  minutes: number;
  aim: StrengthAim;
  focus?: FocusGroupId;
  runs?: readonly RunDay[];
  /** Fixed strength days (0 is Monday); without them the rule chooses. */
  weekdays?: readonly number[];
  /**
   * Weekdays (0 is Monday) on which the planner puts no strength training, because a training is already there and
   * the day has no room (dayHasRoomFor in scheduleProposals.ts). The rule takes the other days first, and rather makes a
   * heavy leg day light than promise a week that the planner cannot place.
   */
  busyDays?: readonly number[];
  /** The exercises that are possible with the equipment; by default everything from the list of preferences. */
  allowed?: (exercise: Exercise) => boolean;
  /** The emphasis per group: the target per muscle then comes from focusPlan.ts, and `focus` does not count. */
  levels?: FocusLevels;
  /** The rest of the input of focusPlan: the phase of your goal and the settings (without them the advice). */
  phaseId?: string;
  places?: FocusPlaces;
  setsPerSession?: number;
  spareLegs?: boolean;
  fewerPlacesWhenRunning?: boolean;
  own?: Partial<Record<MuscleGroup, number>>;
  /** The level at the start of the block (groupLevelsFor in focusPlan.ts). */
  groupLevels?: FocusPlanInput['groupLevels'];
  /** Somebody who starts with strength: easier exercises, at most three sets of each and more in reserve. */
  starter?: boolean;
  /** A fixed layout. Without one, or when it does not fit the number of days, Automatisch. */
  layout?: BlockLayout;
  /** "Herhalingen volgen je doel" (aimPrescription.ts); without it the fixed texts. */
  repsFollowAim?: boolean;
  /** The trainings of the running block: a group on Meer gets no fewer sets than there. */
  running?: readonly (readonly ExercisePrescription[])[];
  /** These are the choices of the running block, with its layout: its week then stays, as long as it still fits. */
  same?: BlockLayout;
  /** The heavy running days that block was made with; an older block does not know. */
  sameHeavyRunDays?: number;
}

interface RulesDay {
  weekday: number;
  kind: DayKind;
  label: string;
  patterns: MovementPattern[];
  slots: ExercisePrescription[];
  minutes: number;
}

interface MuscleRuleLine {
  muscle: MuscleGroup;
  done: number;
  target: number;
  minimum: number;
  /** "7/10" */
  text: string;
}

/**
 * A shortfall is a muscle below about 80 percent of its target, or below the floor of the budget (4 sets, but never
 * more than its own target, so the trunk at its target of 2 is no shortfall). 6.5 out of 7 is no shortfall.
 */
const SHORT_SHARE = 0.8;
export function isRealShortfall(done: number, target: number): boolean {
  if (target <= 0) return false;
  const bar = Math.min(target, Math.max(SHORT_SHARE * target, Math.min(BUDGET_ADVICE.minimum, target)));
  return done < bar - EPS;
}

interface FewerSets {
  muscle: MuscleGroup;
  done: number;
  was: number;
  /** 'nu' is the running block, 'normaal' this week without the emphasis. */
  than: 'nu' | 'normaal';
  /** The time is full, the trainings are full in another way, or the running block goes above the most sets per week. */
  why: 'tijd' | 'training' | 'plafond';
}

export interface WeekFromRules {
  days: RulesDay[];
  r: number;
  targets: Budget;
  week: Budget;
  lines: MuscleRuleLine[];
  /** Target muscles that miss their target, however little, so nothing goes unsaid. */
  short: MuscleGroup[];
  /** Those of them with a real shortfall (isRealShortfall): only these give a message and amber. */
  low: MuscleGroup[];
  notes: string[];
  evidence: string;
  /** The kinds of day before a heavy leg day becomes light. */
  asked: DayKind[];
  /** Muscles on Meer that still get fewer sets than without the emphasis or than in the running block. */
  less: FewerSets[];
  /** Only with levels: the result of focusPlan (places, refusals, what went down). */
  plan?: FocusPlan;
}

export const WEEK_RULES_EVIDENCE = 'Bij gelijk volume werken alle indelingen even goed.';
export const WEEKDAY_NAMES = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'] as const;

const isHeavyLegDay = (k: DayKind): boolean => DAY_KINDS[k].legs === 'zwaar';

// Muscles that need two days per week: a target above this number, the goal "Maximale kracht", or in focus.
const TWICE_ABOVE = 12;

const leggy = (k: RunKind) => k !== 'rustig';

/** R: the different weekdays with a run or hike that is heavy for the legs. */
export const legHeavyRunDays = (runs: readonly RunDay[]): number => new Set(runs.filter((x) => leggy(x.kind)).map((x) => x.weekday)).size;

function combinations(n: number, k: number, from = 0): number[][] {
  if (k === 0) return [[]];
  const out: number[][] = [];
  for (let i = from; i <= n - k; i++) for (const rest of combinations(n, k - 1, i + 1)) out.push([i, ...rest]);
  return out;
}

/**
 * The hard rule: no heavy leg day on or the day before a run or hike that is heavy for the legs (cyclic: Sunday is
 * the day before Monday).
 */
export function breaksHardRule(weekday: number, kind: DayKind, runs: readonly RunDay[]): boolean {
  if (!isHeavyLegDay(kind)) return false;
  return runs.some((x) => leggy(x.kind) && (x.weekday === weekday || x.weekday === (weekday + 1) % 7));
}

// Also hard: no two heavy leg days in a row (cyclic). The planner keeps 48 hours between heavy days for the same
// muscles (respectsHeavySpacing in scheduler.ts) and would put such a day nowhere.
function heavyDaysTouch(weekdays: readonly number[], kinds: readonly DayKind[]): boolean {
  const heavy = new Set(weekdays.filter((_, i) => isHeavyLegDay(kinds[i])));
  return [...heavy].some((d) => heavy.has((d + 1) % 7));
}

// Soft rules, as a penalty: a heavy leg day within 48 hours after a heavy run or 72 hours after a hike or descent, a
// light leg day the day before a heavy run, strength days in a row, and strength on a running day.
function penalty(weekdays: readonly number[], kinds: readonly DayKind[], runs: readonly RunDay[]): number {
  let p = 0;
  const set = new Set(weekdays);
  weekdays.forEach((d, i) => {
    const k = kinds[i];
    for (const x of runs) {
      if (x.weekday === d) p += 1;
      if (!leggy(x.kind)) continue;
      const after = (d - x.weekday + 7) % 7;
      const recovery = x.kind === 'tocht' || x.kind === 'afdalen' ? 2 : 1;
      if (isHeavyLegDay(k) && after >= 1 && after <= recovery) p += 2;
      if (DAY_KINDS[k].legs === 'licht' && (d + 1) % 7 === x.weekday) p += 1;
    }
    const next = (d + 1) % 7;
    if (set.has(next)) {
      p += 1;
      const j = weekdays.indexOf(next);
      if (isHeavyLegDay(k) && isHeavyLegDay(kinds[j])) p += 2;
    }
  });
  return p;
}

const lexLess = (a: readonly (string | number)[], b: readonly (string | number)[]): boolean => {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] < b[i];
  return a.length < b.length;
};

/**
 * Tries every combination of weekdays (or the fixed ones) and every order of the kinds. The lowest penalty wins; when
 * equal the earliest weekdays, then the original order. Undefined when no placement meets the hard rule.
 */
export function placeDays(kinds: readonly DayKind[], runs: readonly RunDay[], fixed?: readonly number[], busy: readonly number[] = []): { weekdays: number[]; kinds: DayKind[]; p: number } | undefined {
  const pools = fixed && fixed.length === kinds.length
    ? [[...new Set(fixed)].sort((a, b) => a - b)]
    : combinations(7, kinds.length).filter((days) => !days.some((d) => busy.includes(d)));
  const orders = permutations(kinds);
  // When equal the original order (day A first) and not the alphabet.
  const rankOf = (order: readonly DayKind[]) => order.map((k) => kinds.indexOf(k));
  let best: { weekdays: number[]; kinds: DayKind[]; p: number } | undefined;
  for (const weekdays of pools) {
    if (weekdays.length !== kinds.length) continue;
    for (const order of orders) {
      if (weekdays.some((d, i) => breaksHardRule(d, order[i], runs)) || heavyDaysTouch(weekdays, order)) continue;
      const p = penalty(weekdays, order, runs);
      if (!best || p < best.p || (p === best.p && (lexLess(weekdays, best.weekdays) || (weekdays.join() === best.weekdays.join() && lexLess(rankOf(order), rankOf(best.kinds)))))) best = { weekdays, kinds: order, p };
    }
  }
  return best;
}

/** The kind of exercise, for the reps (aimPrescription.ts). A hold, and the plank, runs on time. */
export function repsKindOf(e: Exercise): RepsKind {
  if (e.measure === 'hold' || TIMED.has(e.id)) return 'houding';
  if (e.pattern === 'calf') return 'kuit';
  if (e.pattern === 'shin') return 'scheen';
  if (COMPOUND.has(e.pattern)) return 'groot';
  return e.pattern === 'core' ? 'romp' : 'klein';
}

// By importance: focus exercises first, then compound, then isolation, and when equal the preference. The first compound
// exercise is the core. This decides what gives up sets when the time is short; exerciseOrder.ts makes the order you do
// them in out of it.
const inFocus = (e: Exercise, focus: ReadonlySet<MuscleGroup>): boolean => [...focus].some((m) => weightOf(e, m) >= 1 - EPS);
function byImportance(d: DayFill, focus: ReadonlySet<MuscleGroup>): DayFill['slots'] {
  const rank = (e: Exercise) => RULE_EXERCISE_IDS.indexOf(e.id);
  return [...d.slots].sort((a, b) => Number(inFocus(b.exercise, focus)) - Number(inFocus(a.exercise, focus)) || Number(COMPOUND.has(b.exercise.pattern)) - Number(COMPOUND.has(a.exercise.pattern)) || rank(a.exercise) - rank(b.exercise));
}

/**
 * For Maximale kracht the core of every day first gets at least 3 sets, also when a muscle then goes over its target
 * (at most CORE_OVER_ROOM per muscle over the week). When the time is short, the accessory work at the end gives up a
 * set (never below 2) or the last small exercise goes; when the limit per training does not allow it, the core stays
 * as it was. Only with levels.
 */
export const CORE_MIN_SETS_STRENGTH = 3;
const CORE_OVER_ROOM = 2;
function coreFirst(days: DayFill[], focus: ReadonlySet<MuscleGroup>, room: Room, maxSets: number): void {
  const added = emptyBudget();
  const want = Math.min(CORE_MIN_SETS_STRENGTH, maxSets);
  for (const d of days) {
    const order = byImportance(d, focus);
    const core = order.find((s) => COMPOUND.has(s.exercise.pattern));
    if (!core) continue;
    const e = core.exercise;
    while (core.sets < want) {
      if (!fitsCap(d, e, 1) || MUSCLE_GROUPS.some((m) => added[m] + weightOf(e, m) > CORE_OVER_ROOM + EPS)) break;
      if (!fitsTime(d, e, 1, room) && !freeTime(d, order, core, room)) break;
      core.sets += 1;
      for (const m of MUSCLE_GROUPS) added[m] += weightOf(e, m);
    }
  }
}

// Time for one set of the core: the last accessory exercise with more than 2 sets gives one up; when there is none,
// the last small exercise goes. When that fails, the day stays as it was.
function freeTime(d: DayFill, order: DayFill['slots'], core: DayFill['slots'][number], room: Room): boolean {
  const before = [...d.slots];
  const sets = d.slots.map((s) => s.sets);
  const rest = [...order].reverse().filter((s) => s !== core);
  while (!fitsTime(d, core.exercise, 1, room)) {
    const giver = rest.find((s) => d.slots.includes(s) && s.sets > NEW_SETS);
    if (giver) {
      giver.sets -= 1;
      continue;
    }
    const small = rest.find((s) => d.slots.includes(s) && !COMPOUND.has(s.exercise.pattern));
    if (!small) {
      d.slots.splice(0, d.slots.length, ...before);
      d.slots.forEach((s, i) => {
        s.sets = sets[i];
      });
      return false;
    }
    d.slots.splice(d.slots.indexOf(small), 1);
  }
  return true;
}

// Without levels the order stays that of importance, as an old block has it.
function toSlots(d: DayFill, focus: ReadonlySet<MuscleGroup>, weekday: number, aim: StrengthAim, followAim: boolean, starter: boolean, spread: boolean): ExercisePrescription[] {
  const important = byImportance(d, focus);
  const sorted = spread ? exerciseOrder(important.map((s) => ({ ...s, emphasis: inFocus(s.exercise, focus) }))) : important;
  let coreGiven = false;
  return sorted.map((s) => {
    const core = !coreGiven && COMPOUND.has(s.exercise.pattern);
    if (core) coreGiven = true;
    // A hold runs on time: "45s".
    const kind = repsKindOf(s.exercise);
    const reps = followAim || starter ? aimPrescription(aim, kind, { first: core, starter }).reps : fixedReps(kind);
    return { id: `regels:${weekday}:${s.exercise.id}`, exerciseName: s.exercise.name, sets: s.sets, reps, ...(starter ? { rpe: STARTER_RPE } : {}), priority: core ? 'core' : 'accessory' };
  });
}

// With levels focusDayKinds in focusPlan.ts chooses the kinds of day.
function kindsFor(input: WeekRulesInput, r: number): DayKind[] {
  return input.levels ? focusDayKinds({ ...planInput(input, r), ...(input.layout ? { layout: input.layout } : {}) }, r) : layoutKinds(input.layout, input.days, r, input.aim);
}

/**
 * The kinds of day the week chooses, before they get weekdays and before a heavy leg day becomes light. Akkoord
 * stores this layout, so Automatisch is not calculated again.
 */
export function resolvedKinds(input: WeekRulesInput, week: () => WeekFromRules = () => weekFromRules(input)): DayKind[] {
  const runs = [...(input.runs ?? [])].filter((x) => Number.isInteger(x.weekday) && x.weekday >= 0 && x.weekday <= 6);
  const kinds = kindsFor(input, legHeavyRunDays(runs));
  // Only there an emphasis can make Automatisch choose other days.
  return otherKinds(input, kinds) ? week().asked : kinds;
}

/** The notes about which days the block gets; the wizard shows them below the days. */
const LIGHTER_DAY_NOTE = 'Geen plek voor nog een zware beendag in deze week: die dag wordt licht.';
const BUSY_DAY_NOTE_START = 'Te weinig vrije dagen naast je andere trainingen: ';
export const isDayPlacementNote = (n: string): boolean => n === LIGHTER_DAY_NOTE || n.startsWith(BUSY_DAY_NOTE_START);

function placeLighter(asked: DayKind[], runs: readonly RunDay[], weekdays: WeekRulesInput['weekdays'], skip: readonly number[]): { kinds: DayKind[]; placed: ReturnType<typeof placeDays> } {
  let kinds = asked;
  let placed = placeDays(kinds, runs, weekdays, skip);
  while (!placed) {
    const i = kinds.map((k, j) => (DAY_KINDS[k].lighter ? j : -1)).filter((j) => j >= 0).at(-1);
    if (i === undefined) break;
    kinds = kinds.map((k, j) => (j === i ? DAY_KINDS[k].lighter! : k));
    placed = placeDays(kinds, runs, weekdays, skip);
  }
  return { kinds, placed };
}

interface PlacedKinds {
  asked: DayKind[];
  kinds: DayKind[];
  weekdays: number[];
  fits: boolean;
}

// First only the free days (busyDays), then with as few taken days as it can do with; each time one heavy leg day more
// becomes light, from the back, until it fits.
function placeKinds(asked: DayKind[], input: WeekRulesInput, runs: readonly RunDay[], busy: readonly number[]): PlacedKinds {
  let kinds = asked;
  let placed: ReturnType<typeof placeDays> = undefined;
  for (let taken = Math.max(0, asked.length - (7 - busy.length)); taken <= busy.length && !placed; taken++) {
    let changed = Infinity;
    let cost = Infinity;
    for (const open of combinations(busy.length, taken)) {
      const found = placeLighter(asked, runs, input.weekdays, busy.filter((_, i) => !open.includes(i)));
      const lighter = found.kinds.filter((k, i) => k !== asked[i]).length;
      if (!found.placed || lighter > changed || (lighter === changed && found.placed.p >= cost - EPS)) continue;
      ({ kinds, placed } = found);
      changed = lighter;
      cost = found.placed.p;
    }
  }
  if (placed) return { asked: kinds, kinds: placed.kinds, weekdays: placed.weekdays, fits: true };
  return { asked: kinds, kinds, weekdays: (input.weekdays ?? [0, 2, 4, 1, 3]).slice(0, kinds.length), fits: false };
}

// With Automatisch and 4 trainings a third day for the upper body can carry an emphasis that two days cannot.
function otherKinds(input: WeekRulesInput, kinds: readonly DayKind[]): DayKind[] | undefined {
  const auto = input.layout === undefined || input.layout === 'auto';
  const more = Object.values(input.levels ?? {}).includes('meer');
  return auto && more && kinds.length === 4 && layoutOfKinds(kinds) !== 'upper_heavy' ? [...UPPER_HEAVY_FOUR] : undefined;
}

const mapMuscles = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const seedsOf = (days: readonly (readonly ExercisePrescription[])[]): Seed[][] =>
  days.map((d) => d.flatMap((s) => {
    const id = exerciseKey(s.id, s.exerciseName).exercise?.id;
    return id ? [{ id, sets: s.sets }] : [];
  }));

export function weekFromRules(input: WeekRulesInput): WeekFromRules {
  const runs = [...(input.runs ?? [])].filter((x) => Number.isInteger(x.weekday) && x.weekday >= 0 && x.weekday <= 6);
  const r = legHeavyRunDays(runs);
  const minutes = Math.max(MIN_PER_SET.warmup, input.minutes);
  // Without levels only the time is a ceiling, so an old block keeps its week.
  const room: Room = { minutes, sets: input.levels ? focusCapacity(1, minutes, input.setsPerSession ?? SETS_PER_SESSION_ADVICE) : Infinity, week: input.levels ? BUDGET_ADVICE.groeiMax : Infinity, ...(input.starter ? { starter: true } : {}) };
  const allowed = (e: Exercise) => (input.allowed?.(e) ?? true) && !(input.starter && e.resistance === 'barbell');
  const maxSets = Math.min(AIM_MAX_SETS[input.aim], input.starter ? STARTER_MAX_SETS : Infinity);
  const busy = [...new Set((input.busyDays ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);

  // The target: that of your goal with the rule for heavy leg days, then focus against what really fits, within the
  // maxima, and the leg rule once more, so focus does not raise the legs in a heavy running week. With levels the
  // target comes from focusPlan, and the groups on Meer are the focus.
  const oldFocus: MuscleGroup[] = input.levels ? [] : input.focus ? [...FOCUS_GROUPS[input.focus]] : [];
  const twiceFor = (t: Budget, focus: readonly MuscleGroup[]) => new Set(TARGET_MUSCLES.filter((m) => t[m] > TWICE_ABOVE || input.aim === 'kracht' || focus.includes(m)));
  const goalsOn = (kinds: readonly DayKind[]) => {
    // One source for the weekly target (muscleWeekTargets.ts), the same as Forge and Week per spier.
    const { targets, plan } = muscleWeekTargets({
      aim: input.aim,
      legHeavyDays: r,
      ...(input.levels ? { plan: { ...planInput(input, r), dayKinds: kinds } } : {}),
      focus: oldFocus,
      fits: (t) => {
        const w = weekOf(fillWeek(kinds, t, room, twiceFor(t, oldFocus), allowed, maxSets));
        return MUSCLE_GROUPS.every((m) => t[m] <= 0 || w[m] >= t[m] - EPS);
      },
    });
    return { targets, plan, focus: plan ? moreMuscles(plan) : oldFocus };
  };

  const asked = kindsFor(input, r);
  const chosen = placeKinds(asked, input, runs, busy);
  const goals = goalsOn(chosen.kinds);
  const strength = input.aim === 'kracht' && input.levels !== undefined;
  let best = { asked, on: chosen, ...goals, filled: [] as DayFill[] };
  let less: FewerSets[] = [];

  if (!goals.plan || goals.focus.length === 0) {
    best.filled = fillWeek(chosen.kinds, goals.targets, room, twiceFor(goals.targets, goals.focus), allowed, maxSets);
    if (strength) coreFirst(best.filled, new Set(goals.focus), room, maxSets);
  } else {
    // A group on Meer gets no fewer sets than without the emphasis or in the running block. A target of your own goes
    // before that, and the most sets per week for one muscle is the ceiling. No other muscle pays with what keeps its
    // level, or with a target of its own.
    const normal = weekFromRules({ ...withoutRunning(input), levels: Object.fromEntries(Object.entries(input.levels ?? {}).filter(([, l]) => l !== 'meer')) });
    const now = input.running ? weekValue(input.running) : emptyBudget();
    const counts = (m: MuscleGroup) => goals.focus.includes(m) && goals.targets[m] > 0;
    const upToOwn = (m: MuscleGroup, n: number) => Math.min(n, input.own?.[m] ?? n);
    const floor = mapMuscles((m) => (counts(m) ? upToOwn(m, Math.max(normal.week[m], Math.min(now[m], room.week))) : 0));
    const other = otherKinds(input, asked);
    const otherOn = other ? placeKinds(other, input, runs, busy) : undefined;
    type Layout = { asked: DayKind[]; on: PlacedKinds } & typeof goals;
    const layouts: Layout[] = [{ asked, on: chosen, ...goals }];
    if (other && otherOn?.fits && otherOn.asked.join() === other.join()) {
      const g = goalsOn(otherOn.kinds);
      if (g.focus.join() === goals.focus.join()) layouts.push({ asked: other, on: otherOn, ...g });
    }
    const fillOn = (l: Layout, before?: Budget[], start?: DayFill[]) => fillWeek(l.on.kinds, l.targets, room, twiceFor(l.targets, l.focus), allowed, maxSets, before, start);
    const roomFor = (days: DayFill[]) => {
      makeRoom(days, floor, least, room, allowed, maxSets);
      return days;
    };
    let least = emptyBudget();
    const tooLow = (week: Budget) => MUSCLE_GROUPS.some((m) => week[m] <= least[m] - HALF_SET);
    const finish = (days: DayFill[], l: Layout) => {
      if (!strength) return days;
      // The core first, unless that takes sets from the emphasis again, or the last sets of another muscle.
      const withCore = days.map((d) => ({ ...d, slots: d.slots.map((s) => ({ ...s })) }));
      coreFirst(withCore, new Set(l.focus), room, maxSets);
      const week = weekOf(withCore);
      return shortOf(week, floor) > shortOf(weekOf(days), floor) + EPS || tooLow(week) ? days : withCore;
    };
    const kept = (l: Layout, from: Seed[][]) => {
      const start = keptStart(l.on.kinds, from, floor, room, allowed, maxSets);
      return start && roomFor(fillOn(l, [least, floor], start));
    };
    // The plain week when that is enough. Else every way to make room for the emphasis, on each layout, and last by
    // keeping the exercises as they stand in the other week. The closest to the floor wins, and when equal the week that
    // spreads its sets best.
    const plain = finish(fillOn(layouts[0]), layouts[0]);
    best.filled = plain;
    const plainWeek = weekOf(plain);
    least = mapMuscles((m) => Math.min(plainWeek[m], input.own?.[m] ?? Math.min(goals.targets[m], BUDGET_ADVICE.minimum)));
    let lack = shortOf(plainWeek, floor);
    const present = presentWeek(input, layouts, room, allowed, maxSets, (l, week) =>
      !tooLow(week) && MUSCLE_GROUPS.every((m) => ((!RUNNING_LEGS.includes(m) && input.own?.[m] === undefined) || week[m] <= Math.max(l.targets[m], plainWeek[m], floor[m]) + CORE_OVER_ROOM + EPS)));
    if (lack > EPS) {
      const ways: ((l: Layout) => DayFill[] | undefined)[] = [
        (l) => roomFor(fillOn(l)),
        (l) => roomFor(fillOn(l, [least, floor])),
        (l) => kept(l, seedsOf(normal.days.map((d) => d.slots))),
        (l) => (input.running ? kept(l, seedsOf(input.running)) : undefined),
      ];
      let crowded = Infinity;
      for (const way of ways) {
        for (const l of layouts) {
          const days = way(l);
          if (!days) continue;
          const filled = finish(days, l);
          if (tooLow(weekOf(filled))) continue;
          const short = shortOf(weekOf(filled), floor);
          const full = crowding(filled);
          if (short > lack + EPS || (short > lack - EPS && full >= crowded)) continue;
          lack = short;
          crowded = full;
          best = { ...l, filled };
        }
      }
    }
    if (present) {
      // That block stays, unless with fewer running days or more sets per training an emphasis that fell short in it can
      // now get more.
      const [then, next] = [weekOf(present.days), weekOf(best.filled)];
      const gains = (m: MuscleGroup) => counts(m) && then[m] <= upToOwn(m, normal.week[m]) - HALF_SET && next[m] > then[m] + EPS;
      // Fewer heavy running days ask more of the legs again: a block that still holds them back makes way, unless one of
      // both would pay for the other.
      const legsFree = (m: MuscleGroup) => r < (input.sameHeavyRunDays ?? 0) && isRealShortfall(then[m], present.layout.targets[m]) && next[m] >= then[m] + HALF_SET - EPS;
      const legPays = (m: MuscleGroup) => next[m] < Math.min(then[m], present.layout.targets[m]) - EPS;
      if (!MUSCLE_GROUPS.some(gains) && !(RUNNING_LEGS.some(legsFree) && !RUNNING_LEGS.some(legPays))) best = { ...present.layout, filled: present.days };
    }
    const done = weekOf(best.filled);
    const noTime = best.filled.every((d) => minutes - dayMinutes(d) < MIN_PER_SET.compound);
    less = MUSCLE_GROUPS.filter(counts)
      .map((m): FewerSets => ({
        muscle: m, done: done[m], was: upToOwn(m, Math.max(normal.week[m], now[m])), than: now[m] > normal.week[m] ? 'nu' : 'normaal',
        why: done[m] >= floor[m] - EPS ? 'plafond' : noTime ? 'tijd' : 'training',
      }))
      .filter((x) => x.done < x.was - EPS);
  }

  const { targets, plan, filled, on } = best;
  const notes: string[] = [];
  if (input.days > 5) notes.push('Meer dan 5 krachtdagen: deze week rekent met 5.');
  if (on.fits && on.asked.some((k, i) => k !== best.asked[i])) notes.push(LIGHTER_DAY_NOTE);
  // Never silent about a day the planner refuses: a day that is taken has no time for two trainings.
  const onBusy = on.weekdays.filter((d) => busy.includes(d)).length;
  if (onBusy > 0) notes.push(`${BUSY_DAY_NOTE_START}${onBusy === 1 ? 'één krachtdag valt' : `${['twee', 'drie', 'vier', 'vijf'][onBusy - 2] ?? onBusy} krachtdagen vallen`} op een dag die al bezet is en ${onBusy === 1 ? 'komt' : 'komen'} niet in je planning.`);
  if (r >= 3) notes.push('Drie of meer zware loopdagen: je benen staan deze week op onderhoud.');

  const focusSet = new Set(best.focus);
  const week = weekOf(filled);
  const days: RulesDay[] = filled
    .map((d, i) => ({ d, weekday: on.weekdays[i] }))
    .sort((a, b) => a.weekday - b.weekday)
    .map(({ d, weekday }) => ({ weekday, kind: d.kind, label: DAY_KINDS[d.kind].label, patterns: [...PATTERNS[d.kind]], slots: toSlots(d, focusSet, weekday, input.aim, input.repsFollowAim === true, input.starter === true, input.levels !== undefined), minutes: dayMinutes(d) }));
  const lines: MuscleRuleLine[] = TARGET_MUSCLES.concat(MUSCLE_GROUPS.filter((m) => !TARGET_MUSCLES.includes(m) && targets[m] > 0)).map((m) => {
    const done = Math.round(week[m] * 100) / 100;
    return { muscle: m, done, target: targets[m], minimum: targets[m] > 0 ? Math.min(BUDGET_ADVICE.minimum, targets[m]) : 0, text: `${setsText(done)}/${setsText(targets[m])}` };
  });
  const short = MUSCLE_GROUPS.filter((m) => targets[m] > 0 && week[m] < targets[m] - EPS);
  const low = short.filter((m) => isRealShortfall(week[m], targets[m]));
  for (const m of low.slice(0, 3)) notes.push(`Je ${spokenMuscle(m)} ${verb(m, 'komt', 'komen')} op ${setsText(week[m])} van ${setsText(targets[m])}: meer past niet in deze week.`);
  return { days, r, targets, week, lines, short, low, notes, evidence: WEEK_RULES_EVIDENCE, asked: best.asked, less, ...(plan ? { plan } : {}) };
}

// What heavy running days ask less of.
export const RUNNING_LEGS: readonly MuscleGroup[] = ['quadriceps', 'hamstrings'];
// The week of the running block, when these are its choices and nothing around it (running days, a target of your own)
// asks for another one. Without this the block would change as soon as it is itself what the emphasis is compared with.
function presentWeek<L extends { asked: DayKind[]; on: PlacedKinds }>(
  input: WeekRulesInput, layouts: readonly L[], room: Room, allowed: (e: Exercise) => boolean, maxSets: number, still: (layout: L, week: Budget) => boolean,
): { layout: L; days: DayFill[] } | undefined {
  const { running, same } = input;
  if (!running || !same) return undefined;
  const from = seedsOf(running);
  const layout = layouts.find((l) => layoutOfKinds(l.asked) === same);
  if (!layout || running.some((d, i) => d.length !== from[i].length)) return undefined;
  const days = sameWeek(layout.on.kinds, from, room, allowed, maxSets);
  return days && still(layout, weekOf(days)) ? { layout, days } : undefined;
}

function withoutRunning(input: WeekRulesInput): WeekRulesInput {
  const { running: _running, same: _same, sameHeavyRunDays: _days, ...rest } = input;
  void [_same, _days];
  return rest;
}

/** The trunk is the muscle core. */
export const groupMuscles = (g: FocusLevelGroup): readonly MuscleGroup[] => (g === 'romp' ? ['core'] : FOCUS_GROUPS[g]);

// Without the kinds of day; every caller adds those.
function planInput(input: WeekRulesInput, r: number): FocusPlanInput {
  return focusPlanInput({
    aim: input.aim,
    days: input.days,
    minutes: input.minutes,
    levels: input.levels ?? {},
    legHeavyDays: r,
    phaseId: input.phaseId,
    places: input.places,
    setsPerSession: input.setsPerSession,
    spareLegs: input.spareLegs,
    fewerPlacesWhenRunning: input.fewerPlacesWhenRunning,
    own: input.own,
    groupLevels: input.groupLevels,
  });
}

// The muscles of the groups that are really on Meer (a refused choice stands on Normaal).
function moreMuscles(plan: FocusPlan): MuscleGroup[] {
  const out = new Set<MuscleGroup>();
  for (const [g, level] of Object.entries(plan.levels) as [FocusLevelGroup, string][]) if (level === 'meer') for (const m of groupMuscles(g)) out.add(m);
  return MUSCLE_GROUPS.filter((m) => out.has(m));
}
