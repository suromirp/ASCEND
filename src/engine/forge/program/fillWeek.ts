// Filling a strength week: which exercises give which muscle its sets, set by set, within the time. weekFromRules.ts
// chooses the days and the targets; this puts the exercises on them. Deterministic, as everything there.

import { EXERCISES } from '../../../data/exercises';
import { MUSCLE_GROUPS, type Exercise, type MovementPattern, type MuscleGroup } from '../../../models/exercise';
import { DAY_KINDS, type DayKind } from './blockLayout';
import { BUDGET_ADVICE, type Budget } from '../muscles/muscleBudget';
import { weightOf } from '../muscles/muscleVolume';

const UPPER: readonly MovementPattern[] = ['push_horizontal', 'push_vertical', 'pull_horizontal', 'pull_vertical', 'isolation_shoulder', 'isolation_arm', 'isolation_upper'];
const HEAVY_LEGS: readonly MovementPattern[] = ['squat', 'hinge', 'lunge_step'];
const LIGHT_LEGS: readonly MovementPattern[] = ['isolation_leg', 'hip'];
// Calves and shins fit on every day.
const LOWER_LEG: readonly MovementPattern[] = ['calf', 'shin'];
// The trunk fits on every day too, but last, after the big exercises. Only "Sterk voor de berg" gives the trunk
// a target.
const TRUNK: readonly MovementPattern[] = ['core'];

// The patterns per kind of day, in this order: heavy legs, upper body, light legs, calves and shins, and the trunk
// last.
const patternsOf = (k: DayKind): readonly MovementPattern[] => {
  const d = DAY_KINDS[k];
  return [...(d.legs === 'zwaar' ? HEAVY_LEGS : []), ...(d.upper ? UPPER : []), ...(d.legs !== 'geen' ? LIGHT_LEGS : []), ...LOWER_LEG, ...TRUNK];
};
export const PATTERNS = Object.fromEntries(Object.keys(DAY_KINDS).map((k) => [k, patternsOf(k as DayKind)])) as Record<DayKind, readonly MovementPattern[]>;
// A day of push or pull takes only the exercises whose main muscles are all of that half. Patterns alone cannot tell,
// because curls and triceps share one.
const HALF_MUSCLES: Record<'push' | 'pull', ReadonlySet<MuscleGroup>> = {
  push: new Set<MuscleGroup>(['chest', 'front_delts', 'side_delts', 'triceps']),
  pull: new Set<MuscleGroup>(['lats', 'upper_back', 'rear_delts', 'traps', 'biceps', 'forearms']),
};
const fitsKind = (k: DayKind, e: Exercise): boolean => {
  const half = DAY_KINDS[k].half;
  return PATTERNS[k].includes(e.pattern) && (!half || !UPPER.includes(e.pattern) || e.primary.every((m) => HALF_MUSCLES[half].has(m)));
};
// The preference per muscle: machine and cable first, compound before isolation. Only exercises with the muscle as a
// main muscle count for it. For the trunk the pallof press comes first, because a backpack asks you to resist
// turning, and the plank last, for a gym without a cable. Pallof press and plank count half (exerciseTraits.ts), so
// there the trunk needs twice the sets for the same 2.
const PREFERENCE: Partial<Record<MuscleGroup, readonly string[]>> = {
  quadriceps: ['leg-press', 'hack-squat', 'bulgarian-split-squat', 'leg-extension'],
  hamstrings: ['romanian-deadlift', 'seated-leg-curl'],
  glutes: ['hip-thrust', 'leg-press', 'bulgarian-split-squat'],
  calves: ['standing-calf-raise'],
  tibialis: ['tibialis-raise'],
  chest: ['machine-chest-press', 'dumbbell-bench-press'],
  lats: ['lat-pulldown', 'seated-cable-row'],
  upper_back: ['chest-supported-row', 'machine-row'],
  side_delts: ['lateral-raise'],
  rear_delts: ['rear-delt-fly', 'face-pull'],
  biceps: ['dumbbell-preacher-curl'],
  triceps: ['overhead-triceps-extension', 'triceps-pushdown'],
  core: ['pallof-press', 'cable-crunch', 'hanging-leg-raise', 'plank'],
};
// The first block of somebody who starts with strength: no barbell, and no movement that takes a while to learn
// (ascend-admin/docs/decisions/2026-12-23-an-unknown-level-starts-careful.md). A muscle that is not here uses the list above.
const STARTER_PREFERENCE: typeof PREFERENCE = {
  quadriceps: ['leg-press', 'goblet-squat', 'leg-extension'],
  hamstrings: ['seated-leg-curl', 'dumbbell-rdl'],
  glutes: ['glute-bridge', 'leg-press', 'step-up'],
};
const choicesFor = (m: MuscleGroup, room: Room): readonly string[] => (room.starter && STARTER_PREFERENCE[m]) || PREFERENCE[m] || [];
export const RULE_EXERCISE_IDS: readonly string[] = [...new Set([PREFERENCE, STARTER_PREFERENCE].flatMap((p) => Object.values(p).flat()))];
const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));

export const COMPOUND: ReadonlySet<MovementPattern> = new Set(['squat', 'hinge', 'lunge_step', 'push_horizontal', 'push_vertical', 'pull_horizontal', 'pull_vertical']);
// Minutes per working set, and for the warm-up.
export const MIN_PER_SET = { compound: 3, isolation: 2, warmup: 8 } as const;
const minutesPerSet = (e: Exercise): number => (COMPOUND.has(e.pattern) ? MIN_PER_SET.compound : MIN_PER_SET.isolation);
export const NEW_SETS = 2;
/** Less than this is no difference you can do. */
export const HALF_SET = 0.5;
const SESSION_CAP = BUDGET_ADVICE.sessionCap;
export const EPS = 1e-9;
// An exercise drives a muscle when that is a main muscle and the set counts for it. Pallof press and plank count half
// and still drive the trunk. The plank is not a hold in the list (no measure 'hold') but is done on time.
export const TIMED: ReadonlySet<string> = new Set(['plank']);
const drives = (e: Exercise, m: MuscleGroup): boolean => e.primary.includes(m) && weightOf(e, m) > EPS;
export const emptyBudget = (): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;

export function permutations<T>(items: readonly T[]): T[][] {
  if (items.length <= 1) return [[...items]];
  const out: T[][] = [];
  const seen = new Set<T>();
  items.forEach((x, i) => {
    if (seen.has(x)) return;
    seen.add(x);
    for (const rest of permutations([...items.slice(0, i), ...items.slice(i + 1)])) out.push([x, ...rest]);
  });
  return out;
}

export interface DayFill {
  kind: DayKind;
  slots: { exercise: Exercise; sets: number }[];
}
// The room of one training: the minutes, as a ceiling, and the number of sets that "Sets per training" gives. A set
// is a set as you do it, also when an exercise hits two muscles.
export interface Room {
  minutes: number;
  sets: number;
  /** The most sets per week for one muscle. */
  week: number;
  /** Somebody who starts with strength gets other exercises. */
  starter?: boolean;
}
const daySets = (d: DayFill): number => d.slots.reduce((n, s) => n + s.sets, 0);
export const dayMinutes = (d: DayFill): number => (d.slots.length === 0 ? 0 : MIN_PER_SET.warmup + d.slots.reduce((n, s) => n + s.sets * minutesPerSet(s.exercise), 0));
// What one set of an exercise counts for, per muscle it hits. Kept, because a week asks this thousands of times.
const HITS = new Map<string, readonly (readonly [MuscleGroup, number])[]>();
const hitsOf = (e: Exercise): readonly (readonly [MuscleGroup, number])[] => {
  let hits = HITS.get(e.id);
  if (!hits) HITS.set(e.id, (hits = MUSCLE_GROUPS.map((m) => [m, weightOf(e, m)] as const).filter(([, w]) => w > 0)));
  return hits;
};
const dayValue = (d: DayFill): Budget => {
  const v = emptyBudget();
  for (const s of d.slots) for (const [m, w] of hitsOf(s.exercise)) v[m] += s.sets * w;
  return v;
};
export const fitsCap = (d: DayFill, e: Exercise, sets: number): boolean => {
  const v = dayValue(d);
  return hitsOf(e).every(([m, w]) => v[m] + sets * w <= SESSION_CAP + EPS);
};
// No muscle above the most per week, also not one that only helps: every leg exercise gives the glutes half a set.
const fitsWeek = (week: Budget, e: Exercise, sets: number, max: number): boolean => hitsOf(e).every(([m, w]) => week[m] + sets * w <= max + EPS);
export const fitsTime = (d: DayFill, e: Exercise, sets: number, room: Room): boolean =>
  (d.slots.length === 0 ? MIN_PER_SET.warmup : dayMinutes(d)) + sets * minutesPerSet(e) <= room.minutes + EPS && daySets(d) + sets <= room.sets;

// Fills set by set, always the target muscle with the lowest share of its target (when equal, the order of
// MUSCLE_GROUPS). While a muscle has too few days, a day where it is no main muscle yet goes first, else a day where
// it already is; then the day with the most time left; then the earliest. On that day first a set on an exercise that
// has it as main muscle, else a new exercise of 2 sets from the preference. When nothing fits, the muscle stays
// short. `before` holds goals that go first, one after the other. `start` holds exercises that already stand there.
export function fillWeek(kinds: readonly DayKind[], targets: Budget, room: Room, twice: ReadonlySet<MuscleGroup>, allowed: (e: Exercise) => boolean, maxSets: number, before: readonly Budget[] = [], start?: DayFill[]): DayFill[] {
  const days: DayFill[] = start ?? kinds.map((kind) => ({ kind, slots: [] }));
  const week = weekOf(days);
  const goals = [...before, targets];
  const blocked = new Set<MuscleGroup>();
  const muscles = MUSCLE_GROUPS.filter((m) => targets[m] > 0);
  const pool = (m: MuscleGroup): Exercise[] =>
    choicesFor(m, room).map((id) => BY_ID.get(id)).filter((e): e is Exercise => !!e && drives(e, m) && allowed(e));
  const add = (d: DayFill, e: Exercise, sets: number) => {
    const slot = d.slots.find((s) => s.exercise.id === e.id);
    if (slot) slot.sets += sets;
    else d.slots.push({ exercise: e, sets });
    for (const x of MUSCLE_GROUPS) week[x] += sets * weightOf(e, x);
  };
  for (let guard = 0; guard < 500; guard++) {
    const lowest = (goal: Budget): MuscleGroup | undefined => muscles
      .filter((x) => !blocked.has(x) && week[x] < goal[x] - EPS)
      .sort((a, b) => week[a] / goal[a] - week[b] / goal[b] || MUSCLE_GROUPS.indexOf(a) - MUSCLE_GROUPS.indexOf(b))[0];
    let m: MuscleGroup | undefined;
    for (const goal of goals) if ((m = lowest(goal)) !== undefined) break;
    if (m === undefined) break;
    const candidates = pool(m);
    const hasM = (d: DayFill) => d.slots.some((s) => drives(s.exercise, m));
    const need = twice.has(m) ? 2 : 1;
    const spread = days.filter(hasM).length < need;
    const order = days
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => candidates.some((e) => fitsKind(d.kind, e)))
      .sort((a, b) => Number(hasM(a.d) === spread) - Number(hasM(b.d) === spread) || dayMinutes(a.d) - dayMinutes(b.d) || a.i - b.i);
    let done = false;
    for (const { d } of order) {
      const own = d.slots.find((s) => drives(s.exercise, m) && s.sets < maxSets && fitsCap(d, s.exercise, 1) && fitsWeek(week, s.exercise, 1, room.week) && fitsTime(d, s.exercise, 1, room));
      if (own) {
        add(d, own.exercise, 1);
        done = true;
        break;
      }
      const fresh = candidates.find((e) => fitsKind(d.kind, e) && !d.slots.some((s) => s.exercise.id === e.id) && fitsCap(d, e, NEW_SETS) && fitsWeek(week, e, NEW_SETS, room.week) && fitsTime(d, e, NEW_SETS, room));
      if (fresh) {
        add(d, fresh, NEW_SETS);
        done = true;
        break;
      }
    }
    if (!done) blocked.add(m);
  }
  return days;
}

export const weekOf = (days: readonly DayFill[]): Budget => days.reduce((acc, d) => {
  for (const s of d.slots) for (const [m, w] of hitsOf(s.exercise)) acc[m] += s.sets * w;
  return acc;
}, emptyBudget());

// Above this many sets for one muscle a training is crowded, and above this difference between two trainings uneven.
const CROWDED_SETS = 8;
const UNEVEN_SETS = 4;
/** How many muscles have a crowded training or uneven trainings, plus the trainings of one exercise. */
export function crowding(days: readonly DayFill[]): number {
  const values = days.map(dayValue);
  return MUSCLE_GROUPS.filter((m) => {
    const sets = values.map((v) => v[m]).filter((n) => n > 0);
    return sets.length > 0 && (Math.max(...sets) > CROWDED_SETS + EPS || Math.max(...sets) - Math.min(...sets) > UNEVEN_SETS + EPS);
  }).length + days.filter((d) => d.slots.length < 2).length;
}

/** How far the muscles in `floor` stay below it, as shares; 0 when every one of them gets there. */
export const shortOf = (week: Budget, floor: Budget): number => MUSCLE_GROUPS.reduce((n, m) => n + (week[m] < floor[m] - EPS ? 1 - week[m] / floor[m] : 0), 0);

/**
 * Makes room for a muscle that is still below `floor`: a set for it, in place of sets that the emphasis does not need.
 * No other muscle goes below `least`, and none in `floor` below that.
 */
export function makeRoom(days: DayFill[], floor: Budget, least: Budget, room: Room, allowed: (e: Exercise) => boolean, maxSets: number): void {
  const bottom = (m: MuscleGroup) => (floor[m] > 0 ? floor[m] : least[m]);
  const place = (d: DayFill, m: MuscleGroup): boolean => {
    for (const e of choicesFor(m, room).map((id) => BY_ID.get(id))) {
      if (!e || !drives(e, m) || !allowed(e) || !fitsKind(d.kind, e)) continue;
      const own = d.slots.find((s) => s.exercise.id === e.id);
      if (own && own.sets >= maxSets) continue;
      const sets = own ? 1 : NEW_SETS;
      const before = d.slots.map((s) => ({ ...s }));
      const was = weekOf(days);
      const fits = () => fitsTime(d, e, sets, room) && fitsCap(d, e, sets) && fitsWeek(weekOf(days), e, sets, room.week);
      while (!fits()) {
        const week = weekOf(days);
        // The exercise that costs its muscles the smallest share goes first.
        const giver = d.slots
          .filter((s) => s.exercise.id !== e.id)
          .map((s) => {
            const n = s.sets > NEW_SETS ? 1 : s.sets;
            const hit = MUSCLE_GROUPS.filter((x) => weightOf(s.exercise, x) > 0);
            const may = hit.every((x) => week[x] - n * weightOf(s.exercise, x) + sets * weightOf(e, x) >= Math.min(was[x], bottom(x)) - EPS);
            return { s, n, may, cost: Math.max(...hit.map((x) => (n * weightOf(s.exercise, x)) / week[x])) };
          })
          .filter((g) => g.may)
          .sort((a, b) => a.cost - b.cost)[0];
        if (!giver) break;
        giver.s.sets -= giver.n;
        if (giver.s.sets <= 0) d.slots.splice(d.slots.indexOf(giver.s), 1);
      }
      if (fits()) {
        const slot = d.slots.find((s) => s.exercise.id === e.id);
        if (slot) slot.sets += sets;
        else d.slots.push({ exercise: e, sets });
        // Only a step closer to the floor counts, so this always ends.
        if (shortOf(weekOf(days), floor) < shortOf(was, floor) - EPS) return true;
      }
      d.slots.splice(0, d.slots.length, ...before);
    }
    return false;
  };
  for (;;) {
    const week = weekOf(days);
    const short = MUSCLE_GROUPS.filter((m) => week[m] < floor[m] - EPS).sort((a, b) => week[a] / floor[a] - week[b] / floor[b]);
    // On the day with the fewest sets for that muscle first, so the work stays spread.
    const byRoom = (m: MuscleGroup) => days.map((d) => ({ d, has: dayValue(d)[m] })).sort((a, b) => a.has - b.has);
    if (!short.some((m) => byRoom(m).some(({ d }) => place(d, m)))) return;
  }
}

/** An exercise with its sets, from a week that already stands. */
export interface Seed { id: string; sets: number }

/**
 * The start of a week that keeps the exercises for the muscles in `floor` as they stand in another week. Undefined when
 * those trainings do not fit on these kinds of day.
 */
export function keptStart(kinds: readonly DayKind[], from: readonly (readonly Seed[])[], floor: Budget, room: Room, allowed: (e: Exercise) => boolean, maxSets: number): DayFill[] | undefined {
  if (from.length !== kinds.length) return undefined;
  const wanted = from.map((day) => day.flatMap((s) => {
    const exercise = RULE_EXERCISE_IDS.includes(s.id) ? BY_ID.get(s.id) : undefined;
    return exercise && allowed(exercise) && MUSCLE_GROUPS.some((m) => floor[m] > 0 && weightOf(exercise, m) > 0) ? [{ exercise, sets: Math.min(s.sets, maxSets) }] : [];
  }));
  const order = permutations(wanted.map((_, i) => i)).find((o) => o.every((i, k) => wanted[i].every((s) => fitsKind(kinds[k], s.exercise))));
  if (!order) return undefined;
  const days: DayFill[] = kinds.map((kind) => ({ kind, slots: [] }));
  order.forEach((i, k) => {
    for (const { exercise, sets } of wanted[i]) {
      let n = sets;
      while (n >= NEW_SETS && !(fitsTime(days[k], exercise, n, room) && fitsCap(days[k], exercise, n) && fitsWeek(weekOf(days), exercise, n, room.week))) n--;
      if (n >= NEW_SETS) days[k].slots.push({ exercise, sets: n });
    }
  });
  return days;
}

/** The week of `from` with exactly its exercises and sets on these kinds of day, or undefined when that does not fit. */
export function sameWeek(kinds: readonly DayKind[], from: readonly (readonly Seed[])[], room: Room, allowed: (e: Exercise) => boolean, maxSets: number): DayFill[] | undefined {
  const every = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 1])) as Budget;
  const days = keptStart(kinds, from, every, room, allowed, maxSets);
  const list = (all: readonly Seed[]) => all.map((s) => `${s.id} ${s.sets}`).sort().join();
  const same = days && list(days.flatMap((d) => d.slots.map((s) => ({ id: s.exercise.id, sets: s.sets })))) === list(from.flat());
  return same ? days : undefined;
}
