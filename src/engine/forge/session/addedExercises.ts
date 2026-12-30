// An exercise you added to a strength training by accepting a proposal. The built-in templates are made equal to
// their definition at every start, so it cannot live in the template: it is a preference in
// `StrengthSettings.addedExercises`, a short list of exercise ids per template id. The field is optional and read
// with care, because an old backup does not have it.

import { exerciseById } from '../../../data/exercises';
import { SKILL_FLOOR_REPS, SKILL_FLOOR_SECONDS, skillLadderById } from '../../../data/skillLadders';
import type { Exercise } from '../../../models/exercise';
import type { ExercisePrescription } from '../../../models/training';
import { isRecord } from '../../../utils/guards';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { matchExercise } from '../exercises/exerciseMatch';

// An addition, not a second program.
export const MAX_ADDED_PER_TEMPLATE = 3;
// More than this is dropped on reading.
export const MAX_ADDED_TEMPLATES = 20;
const SLOT_PREFIX = 'plus:';

export type AddedExercises = Record<string, string[]>;

/** Keeps known exercises only, without doubles, under template ids of a sane length. */
export function normalizeAddedExercises(raw: unknown): AddedExercises | undefined {
  if (!isRecord(raw)) return undefined;
  const out: AddedExercises = {};
  let n = 0;
  for (const [templateId, list] of Object.entries(raw)) {
    if (templateId.length === 0 || templateId.length > 60 || !Array.isArray(list) || n >= MAX_ADDED_TEMPLATES) continue;
    const ids = [...new Set(list.filter((id): id is string => typeof id === 'string' && !!exerciseById(id)))].slice(0, MAX_ADDED_PER_TEMPLATE);
    if (ids.length === 0) continue;
    out[templateId] = ids;
    n++;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** A ladder step starts at the lower end of that step, like a step proposal does. */
export function addedPrescription(exercise: Exercise): Pick<ExercisePrescription, 'sets' | 'reps'> {
  const step = exercise.ladder ? skillLadderById(exercise.ladder.id)?.steps[exercise.ladder.step - 1] : undefined;
  if (step) return { sets: step.test.sets, reps: exercise.measure === 'hold' ? `${SKILL_FLOOR_SECONDS}s` : `${SKILL_FLOOR_REPS}` };
  if (exercise.pattern === 'shin') return { sets: 3, reps: '15-20' };
  if (exercise.pattern === 'calf') return { sets: 3, reps: '10-15' };
  // A balance hold counts in seconds per leg and Forge does not read this range then; reaching counts in rounds per
  // leg.
  if (exercise.pattern === 'balance') return { sets: 3, reps: '4-6' };
  return { sets: 3, reps: '10-12' };
}

/**
 * In the order you added them. An exercise that is already in the training (`existing`, for example from a new
 * program) is not added again.
 */
export function addedSlotsFor(model: { addedExercises?: AddedExercises } | undefined, templateId: string, existing: readonly ExercisePrescription[] = []): ExercisePrescription[] {
  const ids = normalizeAddedExercises(model?.addedExercises)?.[templateId] ?? [];
  // The same order as `exerciseKey`: the own id first, then the name. Importing that function would make a circular
  // import.
  const present = new Set(existing.map((s) => exerciseById(s.id)?.id ?? matchExercise(s.exerciseName)).filter(Boolean));
  return ids.flatMap((id) => {
    const exercise = exerciseById(id);
    if (!exercise || present.has(id)) return [];
    return [{ id: `${SLOT_PREFIX}${id}`, exerciseName: exercise.name, ...addedPrescription(exercise), priority: 'accessory' as const }];
  });
}

export function isAddedSlot(model: { addedExercises?: AddedExercises } | undefined, templateId: string, slot: string): boolean {
  if (!slot.startsWith(SLOT_PREFIX)) return false;
  return (normalizeAddedExercises(model?.addedExercises)?.[templateId] ?? []).includes(slot.slice(SLOT_PREFIX.length));
}

// An addition to a template that is gone goes too.
function prunedTo(all: AddedExercises, templateIds: readonly string[]): AddedExercises {
  const keep = new Set(templateIds);
  return Object.fromEntries(Object.entries(all).filter(([id]) => keep.has(id)));
}

/** When this is false the weekly review shows no proposal, because "Akkoord" would do nothing. */
export function canAddExercise(model: { addedExercises?: AddedExercises } | undefined, templateId: string, templateIds: readonly string[]): boolean {
  const all = prunedTo(normalizeAddedExercises(model?.addedExercises) ?? {}, templateIds);
  const list = all[templateId];
  if (list) return list.length < MAX_ADDED_PER_TEMPLATE;
  return Object.keys(all).length < MAX_ADDED_TEMPLATES;
}

/**
 * Also drops additions to templates that are gone. Changes nothing when the exercise is already there or there is no
 * room.
 */
export function withAddedExercise<M extends { addedExercises?: AddedExercises }>(model: M | undefined, templateId: string, exerciseId: string, templateIds: readonly string[]): M {
  const base = (model ?? {}) as M;
  const all = prunedTo(normalizeAddedExercises(base.addedExercises) ?? {}, templateIds);
  const list = all[templateId] ?? [];
  if (!templateIds.includes(templateId) || !exerciseById(exerciseId) || list.includes(exerciseId) || !canAddExercise({ addedExercises: all }, templateId, templateIds)) return base;
  return { ...base, addedExercises: { ...all, [templateId]: [...list, exerciseId] } };
}

/**
 * "Uit deze training halen" in a running training. Ticked sets never disappear silently, so an exercise with one
 * stays in this session. The caller updates the list for next time with `withoutAddedSlot`.
 */
export function workoutWithoutAdded(workout: WorkoutExercise[], slot: string): WorkoutExercise[] {
  const ex = workout.find((e) => e.slot === slot);
  if (!ex || ex.rows.some((r) => r.done)) return workout;
  return workout.filter((e) => e.slot !== slot);
}

/**
 * The prescription that "Ruilen" and "Terug naar" use in a running training. An added exercise that you took out but
 * that stayed because of its ticked sets is no longer in the training. It then gets a prescription from the session
 * itself, with as many work sets as there are now, so that "Ruilen" never silently does nothing. Undefined for a slot
 * that Forge does not know.
 */
export function sessionPrescription(slots: readonly ExercisePrescription[], ex: Pick<WorkoutExercise, 'slot' | 'rows'>): ExercisePrescription | undefined {
  const own = slots.find((s) => s.id === ex.slot);
  if (own) return own;
  if (!ex.slot.startsWith(SLOT_PREFIX)) return undefined;
  const exercise = exerciseById(ex.slot.slice(SLOT_PREFIX.length));
  if (!exercise) return undefined;
  const work = ex.rows.filter((r) => r.kind !== 'warmup').length;
  const base = addedPrescription(exercise);
  return { id: ex.slot, exerciseName: exercise.name, ...base, sets: work > 0 ? work : base.sets, priority: 'accessory' };
}

/** Takes the exercise off the list for next time; earlier logs stay as they are. */
export function withoutAddedSlot<M extends { addedExercises?: AddedExercises }>(model: M | undefined, templateId: string, slot: string): M {
  const base = (model ?? {}) as M;
  const all = normalizeAddedExercises(base.addedExercises) ?? {};
  const id = slot.startsWith(SLOT_PREFIX) ? slot.slice(SLOT_PREFIX.length) : slot;
  const list = (all[templateId] ?? []).filter((e) => e !== id);
  const next = { ...all };
  if (list.length > 0) next[templateId] = list;
  else delete next[templateId];
  return { ...base, addedExercises: Object.keys(next).length > 0 ? next : undefined };
}

/**
 * "Ruilen" writes new rows, so an exercise with a ticked set is never swapped: ticked sets never disappear silently.
 * The action itself checks this too.
 */
export function canSwap(slots: readonly ExercisePrescription[], ex: Pick<WorkoutExercise, 'slot' | 'rows'>): boolean {
  return !swapBlock(slots, ex);
}

/** Why an exercise cannot be swapped, so that the menu can say it. Undefined when it can. */
export function swapBlock(slots: readonly ExercisePrescription[], ex: Pick<WorkoutExercise, 'slot' | 'rows'>): 'ticked' | 'unknown' | undefined {
  if (ex.rows.some((r) => r.done)) return 'ticked';
  return sessionPrescription(slots, ex) ? undefined : 'unknown';
}
