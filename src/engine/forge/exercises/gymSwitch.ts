// Switching gym during a training: what you did stays, what you did not do yet is calculated again. Only an exercise
// on a machine (`gymBound`) depends on the gym; the others stay untouched.
// A machine whose sets you added, removed or swapped no longer fits the plan of now. It stays as it is and goes into
// `kept`, so that the screen can say so.

import { exerciseById } from '../../../data/exercises';
import { isCalibrationRow, withCalibrationTarget } from '../session/calibration';
import { gymBound } from './gymDevice';
import { yoursInTraining } from '../session/forgeInput';
import { isOwnRow } from '../session/forgeRows';
import { sessionPrescription } from '../session/addedExercises';
import { reckonWeight, type ReckonContext } from '../session/forgeReckon';
import { planExercise } from '../session/forgeWorkout/planExercise';
import { addRow } from '../session/forgeWorkout/tickRow';
import { planStateBefore, type PlanContext } from '../session/forgeWorkout/planState';
import type { ExercisePrescription } from '../../../models/training';
import { forgeOwnKg, type WorkoutExercise, type WorkoutRow } from '../session/forgeWorkout/workoutRow';

export interface Regym {
  workout: WorkoutExercise[];
  // The slots of exercises that were not calculated again because you changed their sets.
  kept: string[];
}

const workRows = (rows: readonly WorkoutRow[]) => rows.filter((r) => r.kind === 'work');

/** A set of the plan you took away, by the ids in the course; not when it is back, and not a set you had added. */
const tookAway = (e: WorkoutExercise, removed: readonly string[]): boolean =>
  removed.some((id) => id.startsWith(`${e.slot}:`) && !isOwnRow({ id }) && !isCalibrationRow({ id }) && !e.rows.some((r) => r.id === id));

/** Whether something in this exercise is yours. The number of rows never tells: warm-up sets differ per gym. */
export const yoursAtSwitch = (e: WorkoutExercise, f: WorkoutExercise, removed: readonly string[]): boolean => yoursInTraining(e, f) || tookAway(e, removed);

/**
 * The new plan with the machines you swapped to, planned for the new gym as a swap does. Without this a swapped
 * machine has another `exerciseId` than the plan and would keep the weights of the old gym.
 */
export function freshWithSwaps(current: readonly WorkoutExercise[], fresh: readonly WorkoutExercise[], slots: readonly ExercisePrescription[], ctx: PlanContext): WorkoutExercise[] {
  const out = [...fresh];
  out.forEach((f, i) => {
    const c = current.find((x) => x.slot === f.slot);
    if (!c?.swappedFrom) return;
    const to = exerciseById(c.exerciseId);
    // Not on a machine: it stays as it is, and it is what the exercises after it reckon with.
    if (!gymBound(to)) {
      out[i] = c;
      return;
    }
    const prescription = sessionPrescription(slots, c);
    if (prescription) out[i] = { ...planExercise(prescription, ctx, planStateBefore(ctx, out, f.slot), to), ...(f.superset ? { superset: f.superset } : {}) };
  });
  return out;
}

// `edited` does not say that the weight is yours: "Plan overnemen" and typing reps set it too.
const typedKg = (r: WorkoutRow): boolean => !!r.edited && r.weightKg !== forgeOwnKg(r);

const onceDone = (r: WorkoutRow | undefined) => (r?.firstDoneAt !== undefined ? { firstDoneAt: r.firstDoneAt } : {});

// The calibration set exactly as Forge would add it to the plan of the new gym. It asks no number of reps, so it must
// not get the one of a neighbour, or the log would say that Forge asked it.
const calibrationPlan = (f: WorkoutExercise): WorkoutRow | undefined => withCalibrationTarget(addRow(f, 'work')).rows.at(-1);

// An open set on the plan of the new gym. Only what you typed stays, and a set you unticked again is just open. Of an
// old weight of Forge nothing stays, so "Plan" and what Forge asks never hold the numbers of the old gym.
function openOnNewPlan(r: WorkoutRow, next: WorkoutRow): WorkoutRow {
  const kg = typedKg(r);
  const reps = !!r.edited && !r.repsEstimated && r.reps !== r.forgeReps;
  return {
    ...next, id: r.id,
    ...onceDone(r),
    ...(r.rir !== undefined && r.rirAssumed === false ? { rir: r.rir, rirAssumed: false } : {}),
    ...(r.band !== undefined ? { band: r.band } : {}),
    ...(kg ? { weightKg: r.weightKg } : {}),
    ...(reps ? { reps: r.reps, ...(r.seconds !== undefined ? { seconds: r.seconds } : {}) } : {}),
    ...(kg || reps ? { edited: true } : {}),
    ...(kg && !reps ? { repsEstimated: true } : {}),
  };
}

/**
 * `removed` holds the ids of the rows you took away, from the course of the training. With `reckon` (the context of
 * the new gym) the reps Forge asks at a weight you typed are estimated again.
 */
export function regymWorkout(current: readonly WorkoutExercise[], fresh: readonly WorkoutExercise[], removed: readonly string[] = [], reckon?: ReckonContext): Regym {
  const kept: string[] = [];
  const workout = current.map((c) => {
    const f = fresh.find((x) => x.slot === c.slot);
    if (!f || !gymBound(exerciseById(c.exerciseId))) return c;
    // Another gym often gives another number of warm-up sets. That is no change of yours, so it does not keep the old
    // plan; already begun, the warm-up sets stay as they are. They also stay under a first set you typed yourself,
    // because they were set to that weight.
    const work = workRows(f.rows);
    if (f.exerciseId !== c.exerciseId || c.swappedFrom !== f.swappedFrom || (c.dropped?.length ?? 0) > 0 || tookAway(c, removed) || workRows(c.rows).filter((r) => !isCalibrationRow(r)).length !== work.length || c.rows.some((r) => r.kind !== 'work' && isOwnRow(r))) {
      kept.push(c.slot);
      return c;
    }
    // The rows keep their id, so that the set whose turn it is stays the same.
    const oldWarmup = c.rows.filter((r) => r.kind !== 'work');
    const newWarmup = f.rows.filter((r) => r.kind !== 'work');
    const first = workRows(c.rows)[0];
    const typedFirst = !!first && !first.done && first.weightKg !== undefined && typedKg(first);
    const begun = c.rows.some((r) => r.done) || oldWarmup.some((r) => r.edited);
    const paired = oldWarmup.length === newWarmup.length ? oldWarmup.map((r, i) => (r.done || r.edited ? r : { ...newWarmup[i], id: r.id, ...onceDone(r) })) : undefined;
    const warmup = typedFirst ? oldWarmup : (paired ?? (begun ? oldWarmup : newWarmup.map((r, i) => ({ ...r, ...onceDone(oldWarmup[i]) }))));
    let at = 0;
    const typed: { id: string; next: WorkoutRow }[] = [];
    const rows = [...warmup, ...workRows(c.rows).map((r) => {
      const next = isCalibrationRow(r) ? calibrationPlan(f) : work[at++];
      if (r.done || !next) return r;
      typed.push({ id: r.id, next });
      return openOnNewPlan(r, next);
    })];
    // What the machine says in this gym belongs to the plan of now; the rest of the exercise stays yours.
    const ex: WorkoutExercise = { ...c, rows, usedKg: f.usedKg, reason: f.reason, notice: f.notice, previous: f.previous, trainings: f.trainings, gymLine: f.gymLine, strengthKg: f.strengthKg, fatiguePerSet: f.fatiguePerSet, fatigueAfterHard: f.fatigueAfterHard, raise: undefined };
    if (!reckon) return ex;
    return typed.reduce((e, { id, next }) => reckonWeight({ ...e, rows: e.rows.map((r) => (r.id === id ? { ...r, weightKg: next.weightKg } : r)) }, e, id, reckon), ex);
  });
  return { workout, kept };
}

/**
 * The same as `regymWorkout`, with nothing ticked yet, for another gym or another setup of a machine: every exercise you did not touch
 * gets the new plan, and sets you changed, added or removed stay. The calibration set is left out, because
 * `syncCalibrationFor` puts it back, except when you typed in it: a fresh one would lose what you are typing.
 */
export function regymOpen(current: readonly WorkoutExercise[], fresh: readonly WorkoutExercise[], removed: readonly string[] = [], reckon?: ReckonContext): Regym {
  const kept: string[] = [];
  const workout = fresh.map((f) => {
    const c = current.find((x) => x.slot === f.slot);
    if (!c || !yoursAtSwitch(c, f, removed)) return f;
    const one = regymWorkout([{ ...c, rows: c.rows.filter((r) => !isCalibrationRow(r) || r.edited) }], [f], removed, reckon);
    kept.push(...one.kept);
    return one.workout[0];
  });
  return { workout, kept };
}

/** The sentence about exercises that were not calculated again; empty when there are none. */
export function keptLine(workout: readonly WorkoutExercise[], kept: readonly string[]): string {
  const names = kept.map((slot) => workout.find((e) => e.slot === slot)?.name).filter((n): n is string => !!n);
  return names.length === 0 ? '' : `${names.join(', ')} ${names.length === 1 ? 'rekent' : 'rekenen'} niet opnieuw, want je paste de sets aan.`;
}

// `started` means that something is ticked already.
export function gymSwitchLine(started: boolean, name?: string): string {
  if (!started) return 'Forge rekent de toestellen met wat je in die sportschool deed.';
  return name
    ? `Je gedane sets blijven staan. Wat je nog niet deed rekent opnieuw met ${name}, en dit log hoort bij ${name}.`
    : 'Je gedane sets blijven staan. Wat je nog niet deed rekent opnieuw met de nieuwe sportschool, en dit log hoort bij die sportschool.';
}
