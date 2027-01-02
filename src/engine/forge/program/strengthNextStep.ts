// "Je volgende stap" of the goal "Sterker worden": for at most three of your own big exercises, the best set of each of
// the last four weeks and the next weight above it. A step is only a mark for the meter "Krachttrend"
// (strengthReadiness.ts); it changes no training and promises no date. One exercise is never converted to another.

import { EXERCISES } from '../../../data/exercises';
import type { Exercise } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import { addDays, daysBetween } from '../../../utils/dates';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { matchExercise } from '../exercises/exerciseMatch';
import { isCompound } from '../session/warmup';
import { learnedWeightJump, weightStepFor } from '../session/forgeInput';
import { isWorkSet } from '../session/workSets';
import type { GymProfile } from './strengthSettings/gymProfile';
import { strengthNeeded, strengthNow } from './strengthReadiness';
import { MAX_STRENGTH_TARGETS, type StrengthTarget } from './strengthTargetsDraft';

const WEEKS = 4;
const WINDOW_DAYS = WEEKS * 7;
const MAX_NEXT_STEPS = 3;
// Only when the gym gives no step at all.
const DEFAULT_STEP_KG = 2.5;

export interface NextStep {
  /** The name from the list, as the target stores it. */
  exercise: string;
  /** The heaviest work set of the last four weeks, and the most reps you did with it. */
  nowKg: number;
  reps: number;
  /** The heaviest weight of each week that has one, oldest first. */
  points: number[];
  nextKg: number;
}

const byId = new Map(EXERCISES.map((e) => [e.id, e]));
const listed = (id: string, name: string): Exercise | undefined => byId.get(id) ?? byId.get(matchExercise(name) ?? '') ?? byId.get(matchExercise(id) ?? '');

const r2 = (kg: number) => Math.round(kg * 100) / 100;

/**
 * The next weight your gym can make for this exercise, up or down: where plus and minus go in Forge. A machine with
 * stands and a rack with a gap go from stand to stand, the rest by the step of the gym.
 */
export function kgBeside(exerciseName: string, kg: number, profile: GymProfile, direction: 1 | -1): number {
  const exercise = byId.get(matchExercise(exerciseName) ?? '');
  const stand = learnedWeightJump(exercise, profile, kg, direction);
  if (stand !== undefined && Math.abs(stand - kg) > 0.001) return r2(stand);
  const step = weightStepFor(exercise, profile, kg);
  return r2(kg + direction * (step > 0 ? step : DEFAULT_STEP_KG));
}

/** The weight one step above `kg` for this exercise. */
export const stepAbove = (exerciseName: string, kg: number, profile: GymProfile): number => kgBeside(exerciseName, kg, profile, 1);

// Sets of more reps than a target can hold are no measure of strength.
const MAX_REPS = 30;
const MAX_CLIMB = 40;

/**
 * The first weight above `kg` that the meter does not count as reached already. A set with reps left in it says you
 * can do more than you lifted, so the step after it can be more than one stand up.
 */
function firstOpenStep(exerciseName: string, kg: number, reps: number, now: number | undefined, profile: GymProfile): number {
  let next = stepAbove(exerciseName, kg, profile);
  for (let i = 0; i < MAX_CLIMB && now !== undefined && strengthNeeded({ kg: next, reps }) <= now; i++) {
    const higher = stepAbove(exerciseName, next, profile);
    if (!(higher > next)) break;
    next = higher;
  }
  return next;
}

interface Read { exercise: Exercise; days: Set<string>; weeks: (number | undefined)[]; kg: number; reps: number }

/**
 * At most three, the ones you trained on the most days first, and one per movement before a second of the same. Only
 * big exercises with a weight count: body weight has no kilos to step up.
 */
export function nextSteps(logs: readonly SessionLog[], today: string, profile: GymProfile): NextStep[] {
  const from = addDays(today, -WINDOW_DAYS + 1);
  const reads = new Map<string, Read>();
  for (const log of logs) {
    if (log.completedDate < from || log.completedDate > today) continue;
    const week = WEEKS - 1 - Math.floor(daysBetween(log.completedDate, today) / 7);
    for (const entry of effectiveStrengthData(log) ?? []) {
      const exercise = listed(entry.exerciseId, entry.exerciseName);
      if (!exercise || !isCompound(exercise) || exercise.resistance === 'bodyweight' || exercise.resistance === 'assisted_bodyweight' || exercise.measure === 'hold') continue;
      for (const set of entry.sets) {
        const kg = set.weightKg;
        if (!isWorkSet(set) || set.seconds !== undefined || kg === undefined || !(kg > 0) || !(set.reps > 0) || set.reps > MAX_REPS) continue;
        const read = reads.get(exercise.id) ?? { exercise, days: new Set<string>(), weeks: Array.from({ length: WEEKS }, () => undefined), kg: 0, reps: 0 };
        read.days.add(log.completedDate);
        read.weeks[week] = Math.max(read.weeks[week] ?? 0, kg);
        if (kg > read.kg || (kg === read.kg && set.reps > read.reps)) { read.kg = kg; read.reps = set.reps; }
        reads.set(exercise.id, read);
      }
    }
  }
  const ranked = [...reads.values()].sort((a, b) => b.days.size - a.days.size || b.kg - a.kg || a.exercise.name.localeCompare(b.exercise.name));
  const seen = new Set<string>();
  const first = ranked.filter((r) => !seen.has(r.exercise.pattern) && !!seen.add(r.exercise.pattern));
  const picked = [...first, ...ranked.filter((r) => !first.includes(r))].slice(0, MAX_NEXT_STEPS);
  return picked.map((r) => ({
    exercise: r.exercise.name, nowKg: r.kg, reps: r.reps, points: r.weeks.filter((kg): kg is number => kg !== undefined), nextKg: firstOpenStep(r.exercise.name, r.kg, r.reps, strengthNow(r.exercise.name, logs, today)?.best, profile),
  }));
}

export const targetOfStep = (step: NextStep): StrengthTarget => ({ exercise: step.exercise, kg: step.nextKg, reps: step.reps });

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Whether this step is among the targets, with its own weight and reps. */
export const stepTaken = (targets: readonly StrengthTarget[], step: NextStep): boolean => targets.some((t) => same(t.exercise, step.exercise) && t.kg === step.nextKg && t.reps === step.reps);

/**
 * A tap takes the step or leaves it out. A weight you chose yourself for that exercise makes room for the step. A
 * list that is full stays as it is: see `stepFits`.
 */
export function toggleStep(targets: readonly StrengthTarget[], step: NextStep): StrengthTarget[] {
  const rest = targets.filter((t) => !same(t.exercise, step.exercise));
  if (stepTaken(targets, step)) return rest;
  return stepFits(targets, step) ? [...rest, targetOfStep(step)] : [...targets];
}

/** Whether this step can still be taken: a goal holds no more targets than storage reads back. */
export const stepFits = (targets: readonly StrengthTarget[], step: NextStep): boolean => targets.filter((t) => !same(t.exercise, step.exercise)).length < MAX_STRENGTH_TARGETS;

/** The targets that are no step of now: a weight you chose yourself, or a step of an earlier day. */
export const ownStepTargets = (targets: readonly StrengthTarget[], steps: readonly NextStep[]): StrengthTarget[] => targets.filter((t) => !steps.some((s) => stepTaken([t], s)));

/** The weight you would start choosing from for this exercise: its step, or else its name alone. */
export function exercisesToChoose(steps: readonly NextStep[], logs: readonly SessionLog[], today: string): { exercise: string; kg?: number; reps?: number }[] {
  const from = addDays(today, -WINDOW_DAYS * 3);
  const used = new Map<string, { kg: number; reps: number }>();
  for (const log of logs) {
    if (log.completedDate < from || log.completedDate > today) continue;
    for (const entry of effectiveStrengthData(log) ?? []) {
      const exercise = listed(entry.exerciseId, entry.exerciseName);
      if (!exercise || exercise.resistance === 'bodyweight' || exercise.measure === 'hold') continue;
      for (const set of entry.sets) {
        if (!isWorkSet(set) || set.weightKg === undefined || !(set.weightKg > 0) || !(set.reps > 0) || set.reps > MAX_REPS) continue;
        const best = used.get(exercise.name);
        if (!best || set.weightKg > best.kg) used.set(exercise.name, { kg: set.weightKg, reps: set.reps });
      }
    }
  }
  const fromSteps = steps.map((s) => ({ exercise: s.exercise, kg: s.nextKg, reps: s.reps }));
  const rest = [...used].filter(([name]) => !steps.some((s) => s.exercise === name)).sort(([a], [b]) => a.localeCompare(b)).map(([exercise, best]) => ({ exercise, ...best }));
  return [...fromSteps, ...rest];
}
