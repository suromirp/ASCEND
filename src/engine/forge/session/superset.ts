// A superset in a running training: two exercises you do in turns, set by set. It is always your own choice; no plan
// makes one, only the proposal of a short version (`shortVersion.ts`), for that training. Both exercises hold the slot
// of the other, and stand next to each other in the training.

import { leftAlone, warmNow } from './warmupLater';
import { shareMuscles } from './muscleShare';
import { exerciseOf, type WorkoutExercise, type WorkoutRow } from './forgeWorkout/workoutRow';

export type SupersetPair = readonly [string, string];

/** The other exercise of the superset, only when both point at each other. */
export function partnerOf(workout: readonly WorkoutExercise[], ex: WorkoutExercise | undefined): WorkoutExercise | undefined {
  if (!ex?.superset || ex.superset === ex.slot) return undefined;
  const other = workout.find((e) => e.slot === ex.superset);
  return other?.superset === ex.slot ? other : undefined;
}

export function pairsOf(workout: readonly WorkoutExercise[]): SupersetPair[] {
  return workout.flatMap((e, i) => {
    const other = partnerOf(workout, e);
    return other && workout.indexOf(other) > i ? [[e.slot, other.slot] as const] : [];
  });
}

// Each id at most once, and only when both are in the list.
function validPairs(ids: readonly string[], pairs: readonly SupersetPair[]): SupersetPair[] {
  const used = new Set<string>();
  return pairs.filter(([a, b]) => {
    if (a === b || used.has(a) || used.has(b) || !ids.includes(a) || !ids.includes(b)) return false;
    used.add(a);
    used.add(b);
    return true;
  });
}

/** The later one of each pair moves up to right behind the first; everything else keeps its order. */
export function inPairOrder<T>(list: readonly T[], idOf: (item: T) => string, pairs: readonly SupersetPair[]): T[] {
  const partner = new Map(validPairs(list.map(idOf), pairs).flatMap(([a, b]) => [[a, b], [b, a]] as const));
  const placed = new Set<string>();
  return list.flatMap((item) => {
    const id = idOf(item);
    if (placed.has(id)) return [];
    placed.add(id);
    const other = list.find((x) => idOf(x) === partner.get(id));
    if (!other) return [item];
    placed.add(idOf(other));
    return [item, other];
  });
}

/** Exactly these supersets, and no other. An exercise that is gone takes its superset along. */
export function withPairs(workout: readonly WorkoutExercise[], pairs: readonly SupersetPair[]): WorkoutExercise[] {
  const partner = new Map(validPairs(workout.map((e) => e.slot), pairs).flatMap(([a, b]) => [[a, b], [b, a]] as const));
  const linked = workout.map((e) => {
    const other = partner.get(e.slot);
    if (e.superset === other) return e;
    const { superset: _old, ...rest } = e;
    void _old;
    return other ? { ...rest, superset: other } : rest;
  });
  return inPairOrder(linked, (e) => e.slot, pairs);
}

/** Back to two loose exercises, each in its place of the plan. Sets you did stay as they were done. */
export function unpaired(workout: readonly WorkoutExercise[], slot: string, planOrder: readonly string[]): WorkoutExercise[] {
  const place = (e: WorkoutExercise) => (planOrder.includes(e.slot) ? planOrder.indexOf(e.slot) : planOrder.length);
  const sorted = [...workout].sort((a, b) => place(a) - place(b));
  return withPairs(sorted, pairsOf(workout).filter((p) => !p.includes(slot)));
}

const isWork = (r: WorkoutRow) => r.kind === 'work';
const hasOpenWork = (ex: WorkoutExercise) => ex.rows.some((r) => isWork(r) && !r.done);

/** Whether these two can become a superset: both still have work to do and neither is in one. */
function canPair(workout: readonly WorkoutExercise[], a: WorkoutExercise, b: WorkoutExercise): boolean {
  return a.slot !== b.slot && a.exerciseId !== b.exerciseId && hasOpenWork(a) && hasOpenWork(b) && !partnerOf(workout, a) && !partnerOf(workout, b);
}

// The next open row behind the last done one, so that a row you skipped does not come first.
function openBehind(rows: readonly WorkoutRow[]): WorkoutRow | undefined {
  const last = rows.map((r) => r.done).lastIndexOf(true);
  return rows.slice(last + 1).find((r) => !r.done);
}

const lastWorkAt = (ex: WorkoutExercise): number => Math.max(-1, ...ex.rows.filter((r) => isWork(r) && r.done).map((r) => r.doneAt ?? 0));

/**
 * Whose turn it is: first the warm-up of both, then the exercise you did not do last. When one has no sets left, the
 * other goes on alone. Undefined without a superset, or when it is done. It follows from the ticked sets, so it is
 * the same after a reload.
 */
export function supersetTurn(workout: WorkoutExercise[], ex: WorkoutExercise | undefined): { slot: string; row: WorkoutRow } | undefined {
  const other = partnerOf(workout, ex);
  if (!ex || !other) return undefined;
  const pair = workout.indexOf(ex) < workout.indexOf(other) ? [ex, other] : [other, ex];
  for (const e of pair) {
    if (e.rows.some((r) => isWork(r) && r.done)) continue;
    const warm = warmNow(workout, e);
    const row = openBehind(e.rows.filter((r) => !isWork(r) && (r.done || !leftAlone(r, warm))));
    if (row) return { slot: e.slot, row };
  }
  const [first, second] = pair;
  const turns = lastWorkAt(first) > lastWorkAt(second) ? [second, first] : [first, second];
  for (const e of turns) {
    const work = e.rows.filter(isWork);
    const row = openBehind(work) ?? work.find((r) => !r.done);
    if (row) return { slot: e.slot, row };
  }
  return undefined;
}

// The sets done in this superset; sets from before linking do not count.
const inTurns = (ex: WorkoutExercise, other: WorkoutExercise): number => ex.rows.filter((r) => isWork(r) && r.done && r.superset === other.slot).length;

/**
 * The slot a set you tick now was done in turns with. Undefined for a warm-up set and for the sets you do alone after
 * the other exercise is done, or before the other one had its turn. `workout` is from before the tick.
 */
export function turnMark(workout: readonly WorkoutExercise[], ex: WorkoutExercise, row: WorkoutRow): string | undefined {
  const other = partnerOf(workout, ex);
  if (!other || !isWork(row)) return undefined;
  const [mine, theirs] = [inTurns(ex, other), inTurns(other, ex)];
  // A second set before the other exercise had its turn is an ordinary set.
  return theirs > mine || (theirs === mine && hasOpenWork(other)) ? other.slot : undefined;
}

/** The same for all sets at once: at most as many as the other exercise has. */
export function turnMarkAt(workout: readonly WorkoutExercise[], ex: WorkoutExercise, row: WorkoutRow): string | undefined {
  const other = partnerOf(workout, ex);
  if (!other || !isWork(row)) return undefined;
  return ex.rows.filter(isWork).indexOf(row) < other.rows.filter(isWork).length ? other.slot : undefined;
}

/** The rest after both: the longer one of the two, because the other set is no rest for a heavy exercise. */
const supersetRestSec = (a: Pick<WorkoutExercise, 'restSec'>, b: Pick<WorkoutExercise, 'restSec'>): number => Math.max(a.restSec, b.restSec);

/**
 * The rest after a set in a superset, on the training with that set ticked: 0 is straight on to the other exercise.
 * Undefined leaves it to the ordinary rest, also when one of the two goes on alone.
 */
export function supersetRest(workout: WorkoutExercise[], slot: string, row: Pick<WorkoutRow, 'kind' | 'superset'>): number | undefined {
  const ex = workout.find((e) => e.slot === slot);
  const other = partnerOf(workout, ex);
  const turn = supersetTurn(workout, ex);
  if (!ex || !other || !turn) return undefined;
  if (row.kind === 'warmup') return turn.slot === other.slot && turn.row.kind === 'warmup' ? 0 : undefined;
  if (!hasOpenWork(other) || row.superset !== other.slot) return undefined;
  return inTurns(ex, other) > inTurns(other, ex) ? 0 : supersetRestSec(ex, other);
}

/** What the card shows for as long as both have sets left: the other exercise, whether that one is next, and the rest. */
export function supersetView(workout: readonly WorkoutExercise[], ex: WorkoutExercise): { name: string; restSec: number; otherNext: boolean } | undefined {
  const other = partnerOf(workout, ex);
  if (!other || !hasOpenWork(ex) || !hasOpenWork(other)) return undefined;
  // Only once you began, or the second exercise would point away before the first set.
  const begun = [ex, other].some((e) => e.rows.some((r) => r.done));
  return { name: other.name, restSec: supersetRestSec(ex, other), otherNext: begun && supersetTurn([...workout], ex)?.slot === other.slot };
}

export interface SupersetChoice {
  ex: WorkoutExercise;
  // Both work the same muscles, so you do fewer reps.
  sameMuscles: boolean;
}

/** What this exercise can go in turns with: other muscles first, then in the order of the training. */
export function supersetChoices(workout: readonly WorkoutExercise[], ex: WorkoutExercise): SupersetChoice[] {
  const all = workout.filter((o) => canPair(workout, ex, o)).map((o) => ({ ex: o, sameMuscles: shareMuscles(exerciseOf(ex), exerciseOf(o)) }));
  return [...all.filter((c) => !c.sameMuscles), ...all.filter((c) => c.sameMuscles)];
}
