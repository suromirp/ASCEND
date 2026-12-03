// ASCEND: sets per muscle group per week, rule KR-10 of
// docs/onderzoek/Kracht loggen en progressie.md. Pure. Read by engine/mountainMuscles.ts (the notice in the
// week review and the order of Ruilen in Forge).
//
// A set counts when it is a working set (not a warm-up) and at most 4 reps were
// left (RIR 4 or less); a set without a known RIR counts too. The week is Monday to Sunday,
// by the day the training was done.
//
// Eén bron voor het gewicht per spier (weightOf, stap 1 van docs/visie/Forge zonder vast schema.md): de lijst
// waarin de spier staat in data/exercises.ts (primary 1, secondary 0,5, light 0,25, nergens 0), maal het kenmerk
// van de oefening in data/exerciseTraits.ts (een houding 0, een lichte houding de helft). Een houding met een
// drempel (L-sit, front lever) telt pas vanaf 10 seconden.

import { exerciseById } from '../data/exercises';
import { MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '../models/exercise';
import type { ExerciseSetLog, SessionLog, SetLog } from '../models/training';
import { mondayOfWeek } from '../utils/dates';
import { matchExercise } from './exerciseMatch';
import { isWorkSet } from './workSets';
import { effectiveStrengthData } from './exerciseCorrection';
import { traitsOf } from '../data/exerciseTraits';

// The most reps in reserve at which a set still counts as hard enough.
const HARD_SET_MAX_RIR = 4;
const PRIMARY_WEIGHT = 1;
const SECONDARY_WEIGHT = 0.5;
const LIGHT_WEIGHT = 0.25;
const VOLUME_FACTOR = { none: 0, half: 0.5 } as const;

// De hoofdspieren voor gedrag (Ruilen, families, eerder gedaan): de zwaarste lijst die de oefening heeft. Meestal
// primary; zonder primary (een houding, de zittende kuitheffing) secondary, en anders light (evenwicht).
export function topMuscles(exercise: Pick<Exercise, 'primary' | 'secondary' | 'light'>): MuscleGroup[] {
  if (exercise.primary.length > 0) return exercise.primary;
  if (exercise.secondary.length > 0) return exercise.secondary;
  return exercise.light ?? [];
}

// Spieren die een oefening echt bedient: een lijstgewicht van minstens 0,5 (primary of secondary). Voor het
// bergdoel en de reden bij Ruilen; licht meehelpen (0,25) is niet genoeg om een spier te bedienen.
export const servesMuscle = (exercise: Pick<Exercise, 'primary' | 'secondary'>, muscle: MuscleGroup): boolean =>
  exercise.primary.includes(muscle) || exercise.secondary.includes(muscle);

// Wat één harde set van deze oefening telt voor deze spier: het lijstgewicht maal de factor van de oefening.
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

// Een houding met een drempel telt pas vanaf zoveel seconden; een set zonder seconden telt gewoon.
const holdCounts = (exercise: Exercise, set: SetLog): boolean => {
  const from = traitsOf(exercise.id).holdFromSeconds;
  return from === undefined || set.seconds === undefined || set.seconds >= from;
};

type MuscleVolume = Record<MuscleGroup, number>;

const emptyMuscleVolume = (): MuscleVolume => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as MuscleVolume;

export const countsAsHardSet = (set: SetLog): boolean => isWorkSet(set) && (set.rir === undefined || set.rir <= HARD_SET_MAX_RIR);

// The exercise of a stored entry: by its own id when that is one of ours, else
// by its name. Absent when the list does not know it for sure.
function exerciseOfEntry(entry: ExerciseSetLog): Exercise | undefined {
  const byId = exerciseById(entry.exerciseId);
  if (byId) return byId;
  const matched = matchExercise(entry.exerciseName);
  return matched ? exerciseById(matched) : undefined;
}

export interface WeekVolume {
  // Monday of the week.
  weekStart: string;
  sets: MuscleVolume;
  // Hard working sets of exercises the list does not know: not counted anywhere.
  unknownSets: number;
}

// Wat één log telt: per spier, per oefening en wat niet telde. `counted` is onwaar als er geen harde set in zat (zo'n
// log maakt geen week aan). De telling van muscleVolumeByWeek, uitgelicht zodat Forge week per spier (engine/
// muscleWeek.ts) per dag kan rekenen met dezelfde regels: de som over de logs is gelijk aan het weekvolume.
export interface LogVolume {
  counted: boolean;
  sets: MuscleVolume;
  unknownSets: number;
  // De namen van de onbekende oefeningen met harde sets.
  unknownNames: string[];
  // Per oefening van de log: de waarde per spier, de waarde van één set en hoeveel werksets niet zwaar genoeg waren.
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
    // Evenwicht (op één been staan, reiken) is geen harde set voor een spier; het telt apart voor de rij Enkel en
    // evenwicht (engine/mountainMuscles.ts#balanceSetsByWeek).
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

// One week, empty when nothing was logged in it.
export function muscleVolumeForWeek(logs: SessionLog[], weekStart: string): WeekVolume {
  return muscleVolumeByWeek(logs).find((w) => w.weekStart === weekStart) ?? { weekStart, sets: emptyMuscleVolume(), unknownSets: 0 };
}
