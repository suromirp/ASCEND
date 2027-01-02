// The short version in the open training: what it starts from, and the training after your choice. Ticked sets always
// stay, and so does what you changed; your planning and your next trainings know nothing of it.

import { isCalibrationRow } from './calibration';
import { yoursInTraining } from './forgeInput';
import { exerciseOf, type WorkoutExercise, type WorkoutRow } from './forgeWorkout/workoutRow';
import { isOwnRow } from './forgeRows';
import { isShorter, type ShortChoice, type ShortInput, type ShortSets, type ShortView } from './shortVersion';
import { pairsOf, withPairs, type SupersetPair } from './superset';

/** The short version this session has, kept in the draft. */
export interface ShortVersion extends ShortChoice {
  // Only the exercises that do fewer sets than the whole training asks; 0 is not today.
  sets: ShortSets;
  // The supersets it made, apart from your own, so that your own come back with the whole training.
  made: readonly SupersetPair[];
  own: readonly SupersetPair[];
  // What is not done today but was yours: numbers you typed, sets you added, an exercise you swapped.
  away?: readonly WorkoutExercise[];
}

const isWork = (r: WorkoutRow) => r.kind === 'work';
const samePair = ([a, b]: SupersetPair, [c, d]: SupersetPair) => (a === c && b === d) || (a === d && b === c);
const isIn = (pairs: readonly SupersetPair[], p: SupersetPair) => pairs.some((q) => samePair(p, q));

/** The open training with what the short version took out of it. */
export function withAway(now: readonly WorkoutExercise[], away: readonly WorkoutExercise[] = []): WorkoutExercise[] {
  return [
    ...now.map((e) => {
      const rows = away.find((a) => a.slot === e.slot && a.exerciseId === e.exerciseId)?.rows.filter((r) => !e.rows.some((x) => x.id === r.id)) ?? [];
      return rows.length === 0 ? e : { ...e, rows: [...e.rows, ...rows] };
    }),
    ...away.filter((a) => !now.some((e) => e.slot === a.slot)),
  ];
}

/** What was there and is not in the training any more, to give back later. */
const awayFrom = (before: readonly WorkoutExercise[], after: readonly WorkoutExercise[]): WorkoutExercise[] =>
  before.flatMap((e) => {
    const rows = e.rows.filter((r) => !after.find((x) => x.slot === e.slot)?.rows.some((x) => x.id === r.id));
    return rows.some((r) => r.edited || isOwnRow(r)) || (e.swappedFrom && !after.some((x) => x.slot === e.slot)) ? [{ ...e, rows }] : [];
  });

/** The work sets in the training now, 0 for an exercise that is not there. */
export const setsNow = (input: ShortInput, now: readonly WorkoutExercise[]): ShortSets =>
  Object.fromEntries(input.exercises.map((x) => [x.slot, now.find((e) => e.slot === x.slot)?.rows.filter(isWork).length ?? 0]));

/** `whole` is the whole training as Forge plans it now, without a short version; `removed` are the sets you took away yourself. */
export function shortInput(whole: readonly WorkoutExercise[], now: readonly WorkoutExercise[], minutesPerSet: number, current?: ShortVersion, removed: readonly string[] = []): ShortInput {
  const here = new Map(now.map((e) => [e.slot, e]));
  const all = [...whole, ...now.filter((e) => !whole.some((w) => w.slot === e.slot))];
  const before = new Map(withAway(now, current?.away).map((e) => [e.slot, e]));
  return {
    minutesPerSet,
    own: [...pairsOf(now).filter((p) => !isIn(current?.made ?? [], p)), ...(current?.own ?? []).filter((p) => p.some((slot) => !here.has(slot)))],
    exercises: all.map((w) => {
      const e = here.get(w.slot);
      const have = before.get(w.slot)?.rows.filter(isWork) ?? [];
      const gone = new Set([...removed, ...(e?.dropped ?? []).map((d) => d.row.id)]);
      // A set you added yourself belongs to the whole training too. Another exercise in this place has rows of its own.
      const missing = e && e.exerciseId !== w.exerciseId ? [] : w.rows.filter((r) => isWork(r) && !isCalibrationRow(r) && !gone.has(r.id) && !have.some((x) => x.id === r.id));
      return {
        slot: w.slot,
        exercise: exerciseOf(e ?? w),
        full: have.length + missing.length,
        done: e?.rows.filter((r) => isWork(r) && r.done).length ?? 0,
        begun: !!e?.rows.some((r) => r.done),
      };
    }),
  };
}

/** Undefined when nothing is shorter and nothing goes in turns: then it is simply the whole training. */
export function shortVersionOf(input: ShortInput, choice: ShortChoice, sets: ShortSets, view: Pick<ShortView, 'today'>): ShortVersion | undefined {
  const made = view.today.flatMap((g): SupersetPair[] => (g.length === 2 && !isIn(input.own, [g[0], g[1]]) ? [[g[0], g[1]]] : []));
  if (!isShorter(input, sets) && made.length === 0) return undefined;
  return { ...choice, sets: Object.fromEntries(input.exercises.flatMap((x) => (sets[x.slot] < x.full ? [[x.slot, sets[x.slot]]] : []))), made, own: input.own };
}

/** Whether you do less than the whole training; only doing it in turns is not less. */
export const doesLess = (short: ShortVersion | undefined): boolean => !!short && Object.keys(short.sets).length > 0;

// An exercise you touched keeps its rows. Open sets above the number go from the back; missing ones come from the plan,
// at the weight you are working with.
function withSets(e: WorkoutExercise, planned: WorkoutExercise, keep: number | undefined, removed: readonly string[]): WorkoutExercise {
  const work = e.rows.filter(isWork);
  if (keep !== undefined && work.length > keep) {
    const go = new Set(work.filter((r) => !r.done).slice(-(work.length - keep)).map((r) => r.id));
    return { ...e, rows: e.rows.filter((r) => !go.has(r.id)) };
  }
  if (e.exerciseId !== planned.exerciseId) return e;
  const last = work.at(-1);
  const same = planned.rows.find((r) => r.id === last?.id);
  const moved = last && same && last.weightKg !== undefined && last.weightKg !== same.weightKg ? last.weightKg : undefined;
  const missing = planned.rows.filter((r) => isWork(r) && !isCalibrationRow(r) && !e.rows.some((x) => x.id === r.id) && !removed.includes(r.id) && !e.dropped?.some((d) => d.row.id === r.id)).slice(0, keep === undefined ? undefined : keep - work.length);
  return missing.length === 0 ? e : { ...e, rows: [...e.rows, ...missing.map((r) => (moved === undefined ? r : { ...r, weightKg: moved }))] };
}

/**
 * The training after your choice. `planned` is the plan with the short version in it, in the order of the supersets,
 * and with the exercises you swapped; `removed` are the sets you took away yourself. What leaves and was yours comes
 * back in `away`, to keep in the draft.
 */
export function withShortVersion(now: readonly WorkoutExercise[], planned: readonly WorkoutExercise[], short: ShortVersion | undefined, pairs: readonly SupersetPair[], removed: readonly string[]): { workout: WorkoutExercise[]; away: WorkoutExercise[] } {
  const next = planned.map((f) => {
    const e = now.find((x) => x.slot === f.slot);
    if (!e) return f;
    const mine = yoursInTraining(e, f) || e.rows.some((r) => isCalibrationRow(r)) || e.rows.some((r) => r.kind === 'warmup' && r.done) || removed.some((id) => id.startsWith(`${e.slot}:`));
    // The rest may be a choice from this training, which the plan does not know yet.
    return mine ? withSets(e, f, short?.sets[e.slot], removed) : { ...f, restSec: e.restSec };
  });
  const kept = now.filter((e) => !next.some((n) => n.slot === e.slot) && e.rows.some((r) => r.done));
  const workout = withPairs([...next, ...kept], pairs);
  return { workout, away: awayFrom(now, workout) };
}

/** A draft can be from another version of the app. */
export function shortFromDraft(raw: unknown): ShortVersion | undefined {
  const s = raw as Partial<ShortVersion> | undefined;
  if (!s || typeof s !== 'object' || typeof s.minutes !== 'number' || !s.sets || typeof s.sets !== 'object') return undefined;
  const pairs = (list: unknown): SupersetPair[] => (Array.isArray(list) ? list.filter((p): p is SupersetPair => Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'string')) : []);
  return { minutes: s.minutes, turns: s.turns !== false, sets: Object.fromEntries(Object.entries(s.sets).filter(([, n]) => typeof n === 'number' && n >= 0)), made: pairs(s.made), own: pairs(s.own), ...(Array.isArray(s.away) ? { away: s.away.filter((e) => typeof e?.slot === 'string' && Array.isArray(e.rows)) } : {}) };
}
