// The dumbbells, bars and plates of your gym, corrected during a training. Only an exercise that uses what changed is
// touched: what you did and what you typed stays, a set you did not start on yet gets the plan of now, and in an
// exercise under way an open set only moves when its weight is gone.

import type { Exercise } from '../../../models/exercise';
import { rowCandidates } from '../session/forgeAdjust';
import { isCalibrationRow } from '../session/calibration';
import { reckonWeight, type ReckonContext } from '../session/forgeReckon';
import { exerciseOf, forgeOwnKg, forgeWrites, type WorkoutExercise, type WorkoutRow } from '../session/forgeWorkout/workoutRow';
import { exerciseBar } from '../session/forgeWorkout/plateLoad';
import type { Candidate } from '../program/strengthWeights';
import type { GymProfile } from '../program/strengthSettings/gymProfile';
import { warmupStepCounts } from '../program/strengthModel/warmupSets';
import { yoursAtSwitch } from './gymSwitch';

export type GymGear = Pick<GymProfile, 'dumbbells' | 'barsKg' | 'platesKg'>;
export type GearKind = 'dumbbells' | 'bar';

/** Which part of your gym decides the weights of this exercise. Undefined: a machine with stands, or no weight. */
export function gearKindOf(exercise: Exercise | undefined): GearKind | undefined {
  if (exercise?.resistance === 'dumbbell') return 'dumbbells';
  return exercise?.resistance === 'barbell' || exercise?.resistance === 'machine_plates' ? 'bar' : undefined;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function gearChanged(exercise: Exercise | undefined, from: GymGear, to: GymGear): boolean {
  switch (exercise?.resistance) {
    case 'dumbbell':
      return !same(from.dumbbells, to.dumbbells);
    case 'barbell':
      return !same([from.barsKg, from.platesKg], [to.barsKg, to.platesKg]);
    case 'machine_plates':
    case 'bodyweight':
      return !same(from.platesKg, to.platesKg);
    default:
      return false;
  }
}

const EPS = 0.01;
const find = (list: readonly Candidate[], kg: number) => list.find((c) => Math.abs(c.externalKg - kg) < EPS);

// The weight that takes the place of one your gym turned out not to have: the heaviest that is not heavier. Undefined
// when the weight is still there, or was not one of this gym before either.
function insteadOf(ex: WorkoutExercise, kg: number | undefined, from: GymProfile, ctx: ReckonContext): number | undefined {
  if (kg === undefined) return undefined;
  const old = find(rowCandidates(ex, { ...ctx, profile: from }, kg, undefined) ?? [], kg);
  const now = rowCandidates(ex, ctx, kg, undefined);
  if (!old || !now || find(now, kg)) return undefined;
  return ([...now].reverse().find((c) => c.loadKg <= old.loadKg) ?? now[0]).externalKg;
}

function refitRow(ex: WorkoutExercise, row: WorkoutRow, from: GymProfile, ctx: ReckonContext): WorkoutExercise {
  if (row.done) return ex;
  const yours = !!row.edited && row.weightKg !== forgeOwnKg(row);
  const nearest = insteadOf(ex, row.target.weightKg, from, ctx);
  // A plan that lands on the weight you typed would make it look like Forge's own, and the next correction would move it.
  const planKg = yours && nearest === row.weightKg ? undefined : nearest;
  const kg = yours ? undefined : insteadOf(ex, row.weightKg, from, ctx);
  if (planKg === undefined && kg === undefined) return ex;
  const put = (e: WorkoutExercise, change: (r: WorkoutRow) => WorkoutRow): WorkoutExercise => ({ ...e, rows: e.rows.map((r) => (r.id === row.id ? change(r) : r)) });
  // First the reps, reckoned from the old plan; after that the plan itself.
  const moved = kg === undefined ? ex : reckonWeight(ex, put(ex, (r) => ({ ...r, weightKg: kg })), row.id, ctx);
  return put(moved, (r) => ({
    ...(kg === undefined ? r : forgeWrites(r, {})),
    ...(planKg !== undefined ? { target: { ...r.target, weightKg: planKg } } : {}),
    ...(kg !== undefined && r.forgeKg !== undefined ? { forgeKg: kg } : {}),
  }));
}

// Every set of an exercise is on the same bar, the one the plate line shows.
function onOneBar(ex: WorkoutExercise, profile: GymProfile): GymProfile {
  const bar = exerciseBar(ex, profile);
  return bar === undefined ? profile : { ...profile, barsKg: [bar] };
}

/** The open sets of one exercise whose weight is gone go to the nearest one below it. */
export function refitExercise(ex: WorkoutExercise, from: GymProfile, ctx: ReckonContext): WorkoutExercise {
  const now = { ...ctx, profile: onOneBar(ex, ctx.profile) };
  const next = ex.rows.reduce((e, r) => refitRow(e, r, onOneBar(ex, from), now), ex);
  return next === ex ? ex : { ...next, rows: withoutIdleWarmups(next.rows), raise: undefined };
}

// Warm-up sets that ended up on the weight of the set after them, or barely under it, warm nothing up any more.
function withoutIdleWarmups(rows: WorkoutRow[]): WorkoutRow[] {
  const first = rows.find((r) => r.kind === 'work')?.weightKg;
  if (first === undefined) return rows;
  let before: number | undefined;
  return rows.filter((r) => {
    if (r.kind !== 'warmup' || r.weightKg === undefined) return true;
    if (!r.done && !r.edited && !warmupStepCounts(r.weightKg, before, first)) return false;
    before = r.weightKg;
    return true;
  });
}

/** The exercises whose weights come from the part of the gym that changed, also when no set moved. */
export function gearSlots(workout: readonly WorkoutExercise[], from: GymGear, to: GymGear): Set<string> {
  return new Set(workout.filter((e) => gearChanged(exerciseOf(e), from, to)).map((e) => e.slot));
}

/**
 * The training after a change of the gear from `from` to the profile in `ctx`. `fresh` is the plan of now, `removed`
 * the ids of the rows you took away, and `skip` says which exercises something else already took care of.
 */
export function regearWorkout(current: readonly WorkoutExercise[], fresh: readonly WorkoutExercise[], removed: readonly string[], from: GymProfile, ctx: ReckonContext, skip: (exercise: Exercise | undefined) => boolean = () => false): WorkoutExercise[] {
  return current.map((c) => {
    const exercise = exerciseOf(c);
    if (skip(exercise) || !gearChanged(exercise, from, ctx.profile)) return c;
    const f = fresh.find((x) => x.slot === c.slot && x.exerciseId === c.exerciseId);
    if (f && !yoursAtSwitch(c, f, removed) && !c.rows.some(isCalibrationRow)) return f;
    return refitExercise(c, from, ctx);
  });
}

export interface GearChange { slot: string; name: string; fromKg: number; toKg: number }

/** Per exercise the first open work set that got another weight, to show what the change did. */
export function gearChanges(before: readonly WorkoutExercise[], after: readonly WorkoutExercise[]): GearChange[] {
  return after.flatMap((ex) => {
    const was = before.find((e) => e.slot === ex.slot);
    for (const r of ex.rows) {
      const old = was?.rows.find((x) => x.id === r.id);
      if (r.kind !== 'work' || r.done || old?.weightKg === undefined || r.weightKg === undefined || old.weightKg === r.weightKg) continue;
      return [{ slot: ex.slot, name: ex.name, fromKg: old.weightKg, toKg: r.weightKg }];
    }
    return [];
  });
}

/** The weights of the sets you still have to do in this exercise, per dumbbell, so that the sheet can point at them. */
export function openKgOf(ex: WorkoutExercise): number[] {
  const open = ex.rows.filter((r) => !r.done).flatMap((r) => (r.weightKg === undefined ? [] : [ex.dumbbellTotal ? r.weightKg / 2 : r.weightKg]));
  return [...new Set(open)];
}
