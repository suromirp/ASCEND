// Sets per muscle group per week, Monday to Sunday by the day of the training. A set counts when it is a work set
// with at most 4 reps left; a set without a known RIR counts too. The one source for the weight per muscle is the
// list the muscle stands in (primary 1, secondary 0.5, light 0.25), times the factor of the exercise in
// data/exerciseTraits.ts: 0 for a hold, half for a light hold.

import { exerciseById } from '../../../data/exercises';
import { MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import type { ExerciseSetLog, SetLog } from '../../../models/sessionMeasures';
import { mondayOfWeek } from '../../../utils/dates';
import { matchExercise } from '../exercises/exerciseMatch';
import { isWorkSet } from '../session/workSets';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { traitsOf } from '../../../data/exerciseTraits';

// The most reps in reserve at which a set still counts as hard enough.
export const HARD_SET_MAX_RIR = 4;
const PRIMARY_WEIGHT = 1;
const SECONDARY_WEIGHT = 0.5;
const LIGHT_WEIGHT = 0.25;
const VOLUME_FACTOR = { none: 0, half: 0.5 } as const;

/** The leg muscles that a hard run or trip on the next day needs fresh. */
export const LEG_MUSCLES: ReadonlySet<MuscleGroup> = new Set(['quadriceps', 'hamstrings', 'glutes', 'calves']);

/**
 * The main muscles for behaviour such as Ruilen: the heaviest list the exercise has. A hold or the seated calf raise
 * has no primary list, a balance exercise only a light one.
 */
export function topMuscles(exercise: Pick<Exercise, 'primary' | 'secondary' | 'light'>): MuscleGroup[] {
  if (exercise.primary.length > 0) return exercise.primary;
  if (exercise.secondary.length > 0) return exercise.secondary;
  return exercise.light ?? [];
}

/** Muscles an exercise really serves: a list weight of at least 0.5. Light help (0.25) is not enough. */
export const servesMuscle = (exercise: Pick<Exercise, 'primary' | 'secondary'>, muscle: MuscleGroup): boolean =>
  exercise.primary.includes(muscle) || exercise.secondary.includes(muscle);

/** What one hard set of this exercise counts for this muscle. */
export function weightOf(exercise: Exercise, muscle: MuscleGroup): number {
  const list = exercise.primary.includes(muscle)
    ? PRIMARY_WEIGHT
    : exercise.secondary.includes(muscle)
      ? SECONDARY_WEIGHT
      : (exercise.light ?? []).includes(muscle)
        ? LIGHT_WEIGHT
        : 0;
  const volume = traitsOf(exercise.id).volume;
  return volume ? list * VOLUME_FACTOR[volume] : list;
}

// A hold with a threshold (L-sit, front lever) counts from that many seconds; a set without seconds just counts.
const holdCounts = (exercise: Exercise, set: SetLog): boolean => {
  const from = traitsOf(exercise.id).holdFromSeconds;
  return from === undefined || set.seconds === undefined || set.seconds >= from;
};

type MuscleVolume = Record<MuscleGroup, number>;

const emptyMuscleVolume = (): MuscleVolume => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as MuscleVolume;

export const countsAsHardSet = (set: SetLog): boolean => isWorkSet(set) && (set.rir === undefined || set.rir <= HARD_SET_MAX_RIR);

// By its own id when that is one of ours, else by its name. Absent when the list does not know it for sure.
function exerciseOfEntry(entry: ExerciseSetLog): Exercise | undefined {
  const byId = exerciseById(entry.exerciseId);
  if (byId) return byId;
  const matched = matchExercise(entry.exerciseName);
  return matched ? exerciseById(matched) : undefined;
}

export interface WeekVolume {
  /** The Monday of the week. */
  weekStart: string;
  sets: MuscleVolume;
  /** Hard work sets of exercises the list does not know; they count nowhere. */
  unknownSets: number;
}

/**
 * What one log counts. `counted` is false without a hard set, and such a log makes no week. The sum over the logs
 * equals the week volume, so Week per spier can calculate per day with the same rules.
 */
export interface LogVolume {
  counted: boolean;
  sets: MuscleVolume;
  unknownSets: number;
  /** The names of the unknown exercises with hard sets. */
  unknownNames: string[];
  /** Per exercise: the value per muscle, the value of one set, and how many work sets were not hard enough. */
  parts: { name: string; value: MuscleVolume; perSet: MuscleVolume; soft: number }[];
}

export function muscleVolumeOfLog(log: SessionLog): LogVolume {
  const out: LogVolume = { counted: false, sets: emptyMuscleVolume(), unknownSets: 0, unknownNames: [], parts: [] };
  const data = effectiveStrengthData(log);
  if (!data || data.length === 0) return out;
  for (const entry of data) {
    const hardSets = entry.sets.filter(countsAsHardSet);
    const soft = entry.sets.filter((s) => isWorkSet(s) && !countsAsHardSet(s)).length;
    if (hardSets.length === 0) continue;
    out.counted = true;
    const exercise = exerciseOfEntry(entry);
    if (!exercise) {
      out.unknownSets += hardSets.length;
      out.unknownNames.push(entry.exerciseName);
      continue;
    }
    // Balance work is no hard set for a muscle; it counts apart in balanceSetsByWeek.
    if (exercise.pattern === 'balance') continue;
    const hard = hardSets.filter((set) => holdCounts(exercise, set)).length;
    if (hard === 0) continue;
    const value = emptyMuscleVolume();
    const perSet = emptyMuscleVolume();
    for (const m of MUSCLE_GROUPS) {
      const w = weightOf(exercise, m);
      if (w > 0) {
        out.sets[m] += hard * w;
        value[m] = hard * w;
        perSet[m] = w;
      }
    }
    out.parts.push({ name: entry.exerciseName, value, perSet, soft });
  }
  return out;
}

export function muscleVolumeByWeek(logs: SessionLog[]): WeekVolume[] {
  const weeks = new Map<string, WeekVolume>();
  for (const log of logs) {
    const one = muscleVolumeOfLog(log);
    if (!one.counted) continue;
    const weekStart = mondayOfWeek(log.completedDate);
    const week = weeks.get(weekStart) ?? weeks.set(weekStart, { weekStart, sets: emptyMuscleVolume(), unknownSets: 0 }).get(weekStart)!;
    week.unknownSets += one.unknownSets;
    for (const m of MUSCLE_GROUPS) week.sets[m] += one.sets[m];
  }
  return [...weeks.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

/** Empty when nothing was logged in the week. */
export function muscleVolumeForWeek(logs: SessionLog[], weekStart: string): WeekVolume {
  return muscleVolumeByWeek(logs).find((w) => w.weekStart === weekStart) ?? { weekStart, sets: emptyMuscleVolume(), unknownSets: 0 };
}
