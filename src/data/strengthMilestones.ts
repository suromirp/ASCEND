// The strength milestones: three steps per main lift as a multiple of your body weight for 5 repetitions, for the two
// figures of engine/settings/figureSettings.ts. There is no scientific norm for recreational lifters. The steps lie
// on the careful side of large collections of training logs, and rounding to 0.05 is a guess.

import { EXERCISES, exerciseById } from './exercises';
import type { Exercise, MovementPattern, MuscleGroup } from '../models/exercise';
import type { Figure } from '../engine/settings/figureSettings';

/** The two parts with a level of their own. The keys are stored. */
export type StrengthPart = 'boven' | 'benen';
export const STRENGTH_PARTS: readonly StrengthPart[] = ['boven', 'benen'];
export const PART_LABEL: Record<StrengthPart, string> = { boven: 'Bovenlichaam', benen: 'Benen en bil' };

type LiftId = 'squat' | 'bankdrukken' | 'deadlift' | 'drukken' | 'roeien' | 'optrekken';

export interface LiftMilestone {
  id: LiftId;
  /** How the lift is named in a sentence: "Squat: 100 kg voor 5". */
  label: string;
  /** With its article, in the middle of a sentence: "1,25 keer je gewicht op de squat". */
  inSentence: string;
  part: StrengthPart;
  /**
   * The only exercises that count for this row. Another one, such as the Romanian deadlift or the leg press, never
   * counts, however much it looks like it.
   */
  exerciseIds: readonly string[];
  /** 'ratio': a multiple of your body weight for 5 repetitions. 'reps': repetitions with your own weight. */
  measure: 'ratio' | 'reps';
  steps: Record<Figure, readonly [number, number, number]>;
}

/**
 * Only a barbell counts for a step: a machine counts differently per gym (pulley, friction, its own weight) and a
 * dumbbell per hand is another number. Nothing is ever converted from one to the other. Machines do count for your own
 * progress and for endurance. A test fixes these numbers.
 */
export const LIFT_MILESTONES: readonly LiftMilestone[] = [
  { id: 'squat', label: 'Squat', inSentence: 'de squat', part: 'benen', exerciseIds: ['back-squat'], measure: 'ratio', steps: { man: [1.0, 1.25, 1.5], vrouw: [0.65, 0.85, 1.1] } },
  { id: 'bankdrukken', label: 'Bankdrukken', inSentence: 'de bankdruk', part: 'boven', exerciseIds: ['bench-press'], measure: 'ratio', steps: { man: [0.75, 0.9, 1.1], vrouw: [0.4, 0.5, 0.65] } },
  { id: 'deadlift', label: 'Deadlift', inSentence: 'de deadlift', part: 'benen', exerciseIds: ['deadlift', 'sumo-deadlift'], measure: 'ratio', steps: { man: [1.25, 1.5, 1.75], vrouw: [0.85, 1.1, 1.3] } },
  { id: 'drukken', label: 'Drukken boven het hoofd', inSentence: 'het drukken boven je hoofd', part: 'boven', exerciseIds: ['overhead-press'], measure: 'ratio', steps: { man: [0.45, 0.55, 0.7], vrouw: [0.3, 0.35, 0.45] } },
  { id: 'roeien', label: 'Roeien', inSentence: 'het roeien', part: 'boven', exerciseIds: ['barbell-row'], measure: 'ratio', steps: { man: [0.6, 0.75, 0.9], vrouw: [0.4, 0.5, 0.6] } },
  { id: 'optrekken', label: 'Optrekken', inSentence: 'optrekken', part: 'boven', exerciseIds: ['pull-up', 'chin-up', 'weighted-pull-up'], measure: 'reps', steps: { man: [3, 7, 12], vrouw: [1, 3, 6] } },
];

export const MILESTONE_REPS = 5;
/** Two trainings, at least this many days apart. */
export const MILESTONE_DAYS_APART = 7;
/** Own progress: a quarter above your start. A guess, without a source. */
export const PROGRESS_FACTOR = 1.25;
/** The start is the middle one of this many first trainings of that exercise. */
export const PROGRESS_START_SESSIONS = 3;
/** Endurance: this many strength trainings. */
export const ENDURANCE_COUNTS: readonly number[] = [50, 150, 300];
/** In kg. The app calculates with at most 113; below 50 or above 113 a sentence says so. The limits are a guess. */
export const BODY_KG_MIN = 50;
export const BODY_KG_MAX = 113;

const LEG_MUSCLES: ReadonlySet<MuscleGroup> = new Set(['quadriceps', 'hamstrings', 'glutes', 'calves', 'tibialis', 'hip_abductors', 'hip_adductors']);
const UPPER_MUSCLES: ReadonlySet<MuscleGroup> = new Set(['chest', 'lats', 'upper_back', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms', 'traps']);
const LEG_PATTERNS: ReadonlySet<MovementPattern> = new Set(['squat', 'hinge', 'lunge_step', 'calf', 'shin', 'hip', 'isolation_leg', 'balance']);

function tally(muscles: readonly MuscleGroup[]): StrengthPart | undefined {
  const legs = muscles.filter((m) => LEG_MUSCLES.has(m)).length;
  const upper = muscles.filter((m) => UPPER_MUSCLES.has(m)).length;
  if (legs > upper) return 'benen';
  if (upper > legs) return 'boven';
  return undefined;
}

/**
 * Every exercise belongs to one part at most: first by the main muscles, when those are equal by the helping muscles,
 * then by the movement. Core and lower back do not count, and a core exercise has no part. So a deadlift belongs to
 * the legs, although the back works too.
 */
export function partOfExercise(exercise: Pick<Exercise, 'primary' | 'secondary' | 'pattern'>): StrengthPart | undefined {
  if (exercise.pattern === 'core') return undefined;
  const byMuscles = tally(exercise.primary) ?? tally(exercise.secondary);
  if (byMuscles) return byMuscles;
  return LEG_PATTERNS.has(exercise.pattern) ? 'benen' : 'boven';
}

let partIndex: Map<string, StrengthPart | undefined> | undefined;
/** An exercise the list does not know has no part; it only counts when the setting uses one level for everything. */
export function partOfExerciseId(id: string): StrengthPart | undefined {
  partIndex ??= new Map(EXERCISES.map((e) => [e.id, partOfExercise(e)]));
  if (partIndex.has(id)) return partIndex.get(id);
  const ex = exerciseById(id);
  return ex ? partOfExercise(ex) : undefined;
}

export function liftOfExercise(id: string): LiftMilestone | undefined {
  return LIFT_MILESTONES.find((l) => l.exerciseIds.includes(id));
}
