// The id of a workout holds its name, so a workout that is renamed in MacroFactor or moved to another program gets a
// new id for the same training. A log from MacroFactor around the same day with nearly the same working sets is
// therefore the same workout. The log keeps its own id.

import type { SessionLog } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { cleanExerciseName } from '../forge/exercises/exerciseMatch';
import { nameKey, type MacroFactorWorkout } from './macrofactorImport';
import { dayNearest } from '../history/dayCorrection';
import { isWorkSet } from '../forge/session/workSets';

// The share of the working sets that must be the same.
const SAME_SETS_RATIO = 0.8;

// A log that came from a MacroFactor file, or that took over its numbers.
const isMacroFactorLog = (l: SessionLog) => !!l.externalId?.startsWith('macrofactor:') || !!l.manualMeasured?.strength;

const setKey = (exercise: string, reps: number, weightKg: number | undefined) => `${nameKey(cleanExerciseName(exercise))}|${reps}|${Math.round((weightKg ?? 0) * 100)}`;

function workoutKeys(workout: MacroFactorWorkout): string[] {
  return workout.exercises.flatMap((e) => e.sets.map((s) => setKey(e.name, s.reps, s.weightKg)));
}

function logKeys(log: SessionLog): string[] {
  return (log.strengthData ?? []).flatMap((e) => e.sets.filter(isWorkSet).map((s) => setKey(e.exerciseName, s.reps, s.weightKg)));
}

/** The share of the larger list that the two have in common, 0 to 1. */
export function setOverlap(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const left = new Map<string, number>();
  for (const k of a) left.set(k, (left.get(k) ?? 0) + 1);
  let shared = 0;
  for (const k of b) {
    const n = left.get(k) ?? 0;
    if (n > 0) {
      shared++;
      left.set(k, n - 1);
    }
  }
  return shared / Math.max(a.length, b.length);
}

/**
 * Looks one day before and after too, because "Duur aanpassen" can move a log to another day. `taken` holds the logs
 * that another workout of the same file already matched.
 */
export function findSameWorkoutLog(workout: MacroFactorWorkout, logs: SessionLog[], taken: ReadonlySet<string> = new Set()): SessionLog | undefined {
  const keys = workoutKeys(workout);
  let best: { log: SessionLog; overlap: number } | undefined;
  for (const log of logs) {
    if (Math.abs(daysBetween(dayNearest(log, workout.date), workout.date)) > 1 || taken.has(log.id) || !isMacroFactorLog(log)) continue;
    const overlap = setOverlap(keys, logKeys(log));
    if (overlap >= SAME_SETS_RATIO && (!best || overlap > best.overlap)) best = { log, overlap };
  }
  return best?.log;
}

/**
 * Logs that belong to a workout of this file by id or by takeover. A renamed workout may never pick one: two workouts
 * on one day with nearly the same sets are then two trainings. Pass the result as `taken` to findSameWorkoutLog.
 */
export function logsOfWorkoutsInFile(workouts: MacroFactorWorkout[], logs: SessionLog[]): Set<string> {
  const inFile = new Set(workouts.map((w) => w.externalId));
  const ids = new Set<string>();
  for (const l of logs) {
    if ((l.externalId && inFile.has(l.externalId)) || (l.manualMeasured?.strength?.workoutId && inFile.has(l.manualMeasured.strength.workoutId))) ids.add(l.id);
  }
  return ids;
}
