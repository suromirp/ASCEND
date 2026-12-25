import type { ExerciseSetLog, SetLog } from '../../../../models/sessionMeasures';
import { exerciseOf, type WorkoutRow, type WorkoutExercise } from './workoutRow';
import { earliest } from './tickRow';

/**
 * The last moment of real work. A set you unticked and ticked again counts at the moment you first ticked it.
 * "Afronden" proposes the day of this moment.
 */
export function lastWorkMoment(workout: WorkoutExercise[]): number | undefined {
  const moments = workMoments(workout);
  return moments.length > 0 ? Math.max(...moments) : undefined;
}

/**
 * The last moment of real work on one day, for the time of the log on a chosen day. A set after midnight does not
 * count for the day before.
 */
export function lastWorkMomentOn(workout: WorkoutExercise[], day: string, dayOf: (ms: number) => string): number | undefined {
  const moments = workMoments(workout).filter((t) => dayOf(t) === day);
  return moments.length > 0 ? Math.max(...moments) : undefined;
}

/** Every ticked row at the moment you first ticked it, in the order of the rows. */
export function workMoments(workout: WorkoutExercise[]): number[] {
  return workout.flatMap((e) => e.rows.filter((r) => r.done).map((r) => earliest(r.firstDoneAt, r.doneAt))).filter((t): t is number => t !== undefined);
}

/** Only ticked rows with reps go into the log; a plank without a field for seconds does not. */
export function toStrengthData(workout: WorkoutExercise[]): ExerciseSetLog[] | undefined {
  const out: ExerciseSetLog[] = [];
  for (const ex of workout) {
    if (ex.timed) continue;
    // A hold goes in as seconds with reps 1, so that everything that counts reps keeps working. It has no RIR.
    const sets: SetLog[] = ex.rows
      .filter((r) => r.done && (ex.hold ? holdSeconds(r) !== undefined : (r.reps ?? 0) > 0))
      .map((r) => ({
        reps: ex.hold ? 1 : r.reps!,
        ...(ex.hold ? { seconds: holdSeconds(r)! } : {}),
        ...(r.weightKg !== undefined ? { weightKg: r.weightKg } : {}),
        ...(r.kind === 'work' && r.rir !== undefined && !ex.hold ? { rir: r.rir } : {}),
        ...(r.band !== undefined ? { band: r.band } : {}),
        ...(typeof r.clean === 'boolean' ? { clean: r.clean } : {}),
        kind: r.kind,
        rowId: r.id,
        ...supersetField(workout, ex, r),
        ...(typeof r.doneAt === 'number' && Number.isFinite(r.doneAt) ? { at: new Date(r.doneAt).toISOString() } : {}),
        ...(r.kind === 'work' && r.rir !== undefined && r.rirAssumed && !ex.hold ? { rirAssumed: true } : {}),
        // What Forge asked, on every work set and not only on one that was just ticked, because `assumedSets.ts` and
        // `forgeCalibration.ts` need it.
        ...(r.kind === 'work' && !ex.hold ? askedFields(r) : {}),
      }));
    if (sets.length > 0) out.push({ exerciseId: ex.exerciseId, exerciseName: ex.name, sets });
  }
  return out.length > 0 ? out : undefined;
}

// Only when the other exercise also has a set done in turns; linking alone says nothing about a set.
function supersetField(workout: WorkoutExercise[], ex: WorkoutExercise, r: WorkoutRow): Partial<SetLog> {
  const other = r.superset ? workout.find((e) => e.slot === r.superset) : undefined;
  return r.kind === 'work' && other?.rows.some((o) => o.done && o.superset === ex.slot) ? { superset: other.exerciseId } : {};
}

// `forgeKg` only when it differs from the weight of the prescription.
function askedFields(r: WorkoutRow): Partial<SetLog> {
  return {
    ...(r.forgeReps !== undefined && r.forgeReps > 0 && r.target.timedSec === undefined ? { repsAsked: r.forgeReps } : {}),
    ...(r.target.weightKg !== undefined ? { weightKgAsked: r.target.weightKg } : {}),
    ...(typeof r.forgeKg === 'number' && Number.isFinite(r.forgeKg) && r.forgeKg !== r.target.weightKg ? { forgeKg: r.forgeKg } : {}),
    ...(r.target.rir !== undefined && !r.target.failure ? { rirAsked: r.target.rir } : {}),
    ...(r.measure ? { measure: true as const } : {}),
  };
}

// The seconds of a hold: what you filled in when that is a valid number above 0, else the prescription.
function holdSeconds(r: WorkoutRow): number | undefined {
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
  return ok(r.seconds) ? r.seconds : ok(r.target.holdSec) ? r.target.holdSec : undefined;
}

/** The reps in reserve of the hardest work set on the legs, for the leg index. */
export function hardestLegRir(workout: WorkoutExercise[]): number | undefined {
  const rirs = workout
    .filter((ex) => exerciseOf(ex)?.loadsLegs)
    .flatMap((ex) => ex.rows.filter((r) => r.done && r.kind === 'work' && r.rir !== undefined).map((r) => r.rir!));
  return rirs.length > 0 ? Math.min(4, Math.min(...rirs)) : undefined;
}
