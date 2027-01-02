// An extra exercise in a running strength training, for today only: it is in the draft and in the log of today, while
// the plan and the template do not change. After "Afronden" Forge asks once whether it belongs in this training more
// often. Yes is the "Akkoord" and makes it a lasting addition (`addedExercises.ts`).

import { tooSoonForLight } from './forgeWorkout/exerciseSwap';
import { EXERCISES, exerciseById } from '../../../data/exercises';
import { FAMILY } from '../../../data/exerciseFamilies';
import type { Exercise } from '../../../models/exercise';
import type { ExercisePrescription } from '../../../models/training';
import { addedPrescription, canAddExercise, MAX_ADDED_PER_TEMPLATE, MAX_ADDED_TEMPLATES, normalizeAddedExercises, sessionPrescription, withAddedExercise, type AddedExercises } from './addedExercises';
import { matchExercise, normalizeExerciseName } from '../exercises/exerciseMatch';
import { planExercise, planWorkout } from './forgeWorkout/planExercise';
import { planStateBefore, type PlanContext } from './forgeWorkout/planState';
import { inPairOrder, withPairs, type SupersetPair } from './superset';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { easeSlots } from '../../body/legDayEase';
import type { LegEaseHow } from '../../settings/legEaseSettings';
import { topMuscles } from '../muscles/muscleVolume';
import { exerciseKey } from '../program/strengthHistory';

// Enough for a day that goes differently, but no second training.
export const MAX_SESSION_EXTRAS = 4;
const EXTRA_PREFIX = 'erbij:';

export const isExtraSlot = (slot: string): boolean => slot.startsWith(EXTRA_PREFIX);
export const extraSlotId = (exerciseId: string): string => `${EXTRA_PREFIX}${exerciseId}`;
const exerciseIdOfSlot = (slot: string): string => slot.slice(EXTRA_PREFIX.length);

/** From the draft: only known exercises, no doubles, at most the maximum. */
export function normalizeSessionExtras(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((id): id is string => typeof id === 'string' && !!exerciseById(id)))].slice(0, MAX_SESSION_EXTRAS);
}

/**
 * The prescriptions of the extra exercises. They get the role "Extra", because you chose them yourself outside the
 * plan, and the prescription of an addition after a proposal.
 */
export function extraSlotsFor(ids: readonly string[]): ExercisePrescription[] {
  return normalizeSessionExtras(ids).flatMap((id) => {
    const exercise = exerciseById(id);
    if (!exercise) return [];
    return [{ id: extraSlotId(id), exerciseName: exercise.name, ...addedPrescription(exercise), priority: 'optional' as const }];
  });
}

export function canAddExtra(ids: readonly string[]): boolean {
  return normalizeSessionExtras(ids).length < MAX_SESSION_EXTRAS;
}

/**
 * What is in the training now, and each exercise you added, also when you swapped that slot later. So there is never
 * a second slot with the same id.
 */
export function takenIds(workout: readonly Pick<WorkoutExercise, 'exerciseId'>[], extras: readonly string[]): string[] {
  return [...new Set([...workout.map((e) => e.exerciseId), ...normalizeSessionExtras(extras)])];
}

export function canPickExtra(exerciseId: string, workout: readonly Pick<WorkoutExercise, 'exerciseId'>[], extras: readonly string[]): boolean {
  return !!exerciseById(exerciseId) && canAddExtra(extras) && !takenIds(workout, extras).includes(exerciseId);
}

/**
 * The prescriptions of this session: the plan (with "Lichter" when that is on) and behind it the extra exercises,
 * lighter too. Swapping and the ladder steps look up the prescription of a slot here.
 */
export function sessionSlotsWith(effSlots: readonly ExercisePrescription[], extras: readonly string[], easeHow?: LegEaseHow): ExercisePrescription[] {
  const extra = extraSlotsFor(extras);
  return [...effSlots, ...(easeHow ? easeSlots(extra, easeHow).slots : extra)];
}

/**
 * With supersets the exercises are planned in the order you do them, so that the warm-up and the fatigue between
 * exercises reckon with that order. What the short version leaves out today is not planned at all.
 */
export function planWithExtras(slots: readonly ExercisePrescription[], extras: readonly string[], ctx: PlanContext, pairs: readonly SupersetPair[] = []): WorkoutExercise[] {
  const today = [...slots, ...extraSlotsFor(extras)].filter((s) => ctx.short?.[s.id] !== 0);
  return withPairs(planWorkout(inPairOrder(today, (s) => s.id, pairs), ctx), pairs);
}

/**
 * For "Stap lichter" or "Stap zwaarder" on a slot. `to` null is back to the own exercise of the slot; undefined means
 * this slot has no prescription.
 */
export function stepTarget(slots: readonly ExercisePrescription[], workout: readonly WorkoutExercise[], slot: string, exerciseId: string): { prescription: ExercisePrescription; to: string | null } | undefined {
  const current = workout.find((e) => e.slot === slot);
  const prescription = current ? sessionPrescription(slots, current) : undefined;
  if (!prescription) return undefined;
  const own = exerciseKey(prescription.id, prescription.exerciseName).exercise?.id;
  return { prescription, to: exerciseId === own ? null : exerciseId };
}

/**
 * Plans an extra exercise as the last one of the training as it is now, so that the fatigue and the warm-up from
 * before it count. Reopening a draft plans it at the same place.
 */
export function planExtra(exerciseId: string, ctx: PlanContext, workout: WorkoutExercise[]): WorkoutExercise | undefined {
  const slot = extraSlotsFor([exerciseId])[0];
  if (!slot) return undefined;
  const planned = ctx.ease ? (easeSlots([slot], ctx.ease.how).slots[0] ?? slot) : slot;
  return planExercise(planned, ctx, planStateBefore(ctx, workout, slot.id));
}

// Ticked sets never go away silently.
export const canRemoveExtra = (ex: Pick<WorkoutExercise, 'slot' | 'rows'>): boolean => isExtraSlot(ex.slot) && !ex.rows.some((r) => r.done);

export interface ExtraChoices {
  // The same family or main muscle as an exercise that is in the training now.
  near: Exercise[];
  rest: Exercise[];
}

const SORTED = [...EXERCISES].sort((a, b) => a.name.localeCompare(b.name, 'nl'));
const matches = (e: Exercise, q: string): boolean => normalizeExerciseName(e.name).includes(q) || e.aliases.some((a) => normalizeExerciseName(a).includes(q));

/**
 * The library for the search sheet. On top what fits the training: first the same family, then the same main muscle,
 * each by name. An exercise that is already in the training is left out.
 */
export function extraChoices(inWorkout: readonly string[], query = '', light = false): ExtraChoices {
  const present = new Set(inWorkout);
  const here = inWorkout.map((id) => exerciseById(id)).filter((e): e is Exercise => !!e);
  const families = new Set(here.map((e) => FAMILY.get(e.id)).filter((f): f is string => !!f));
  const muscles = new Set(here.flatMap((e) => topMuscles(e)));
  const q = normalizeExerciseName(query.trim());
  const family: Exercise[] = [];
  const muscle: Exercise[] = [];
  const rest: Exercise[] = [];
  for (const e of SORTED) {
    if (present.has(e.id) || (q && !matches(e, q))) continue;
    // During the first steps of the light start these are no advice, so they stand with the rest.
    if (light && tooSoonForLight(e)) {
      rest.push(e);
      continue;
    }
    const fam = FAMILY.get(e.id);
    if (fam && families.has(fam)) family.push(e);
    else if (topMuscles(e).some((m) => muscles.has(m))) muscle.push(e);
    else rest.push(e);
  }
  return { near: [...family, ...muscle], rest };
}

export interface MoreQuestion {
  // What "Ja" puts in the training, in the order in which you added them.
  fits: Exercise[];
  // What no longer fits, and why: this training is full, or too many trainings have additions.
  full: Exercise[];
  fullBecause?: 'training' | 'trainingen';
  // Already in the plan of this training (dropped today, for example by the time limit), so no addition.
  inPlan: Exercise[];
}

/**
 * Only for an extra exercise of which you ticked a work set. It counts what you really did, so after a swap the
 * exercise of now and not that of the slot. `planSlots` are the prescriptions of the plan of this training.
 * Undefined: no question.
 */
export function moreQuestion(
  workout: readonly { slot: string; exerciseId: string; rows: readonly { kind: string; done: boolean }[] }[],
  model: { addedExercises?: AddedExercises } | undefined,
  templateId: string,
  templateIds: readonly string[],
  planSlots: readonly Pick<ExercisePrescription, 'id' | 'exerciseName'>[] = [],
): MoreQuestion | undefined {
  const already = new Set(normalizeAddedExercises(model?.addedExercises)?.[templateId] ?? []);
  const planned = new Set(planSlots.filter((s) => !s.id.startsWith('plus:')).map((s) => exerciseById(s.id)?.id ?? matchExercise(s.exerciseName)).filter(Boolean));
  const seen = new Set<string>();
  const done = workout
    .filter((e) => isExtraSlot(e.slot) && e.rows.some((r) => r.done && r.kind !== 'warmup'))
    .map((e) => exerciseById(e.exerciseId) ?? exerciseById(exerciseIdOfSlot(e.slot)))
    .filter((e): e is Exercise => !!e && !already.has(e.id) && !seen.has(e.id) && !!seen.add(e.id));
  if (done.length === 0 || !templateIds.includes(templateId)) return undefined;
  const fits: Exercise[] = [];
  const full: Exercise[] = [];
  const inPlan: Exercise[] = [];
  let next = model;
  for (const e of done) {
    if (planned.has(e.id)) inPlan.push(e);
    else if (canAddExercise(next, templateId, templateIds)) {
      fits.push(e);
      next = withAddedExercise(next, templateId, e.id, templateIds);
    } else full.push(e);
  }
  const ownList = normalizeAddedExercises(next?.addedExercises)?.[templateId];
  return { fits, full, ...(full.length > 0 ? { fullBecause: ownList ? 'training' as const : 'trainingen' as const } : {}), inPlan };
}

/** Without a saved log there is nothing to ask. */
export function questionAfterSave(saved: boolean, readOnly: boolean, ...args: Parameters<typeof moreQuestion>): MoreQuestion | undefined {
  return saved && !readOnly ? moreQuestion(...args) : undefined;
}

export function withMoreAccepted<M extends { addedExercises?: AddedExercises }>(model: M | undefined, templateId: string, templateIds: readonly string[], q: MoreQuestion): M {
  let next = (model ?? {}) as M;
  for (const e of q.fits) next = withAddedExercise(next, templateId, e.id, templateIds);
  return next;
}

export function moreQuestionText(q: MoreQuestion): { title: string; sub: string; fullLine?: string; planLine?: string } {
  const names = (list: Exercise[]) => (list.length === 1 ? list[0].name : `${list.slice(0, -1).map((e) => e.name).join(', ')} en ${list.at(-1)!.name}`);
  const one = (list: Exercise[], single: string, plural: string) => (list.length === 1 ? single : plural);
  const fullLine = q.full.length === 0
    ? undefined
    : q.fullBecause === 'trainingen'
      ? `Je hebt al bij ${MAX_ADDED_TEMPLATES} trainingen oefeningen toegevoegd. ${names(q.full)} ${one(q.full, 'past', 'passen')} er niet meer bij.`
      : `Deze training heeft al ${MAX_ADDED_PER_TEMPLATE} toevoegingen. ${names(q.full)} ${one(q.full, 'past', 'passen')} er niet meer bij.`;
  const planLine = q.inPlan.length > 0 ? `${names(q.inPlan)} ${one(q.inPlan, 'hoort', 'horen')} al bij deze training.` : undefined;
  const lines = { ...(fullLine ? { fullLine } : {}), ...(planLine ? { planLine } : {}) };
  if (q.fits.length > 0) return { title: 'Vaker in deze training?', sub: `Ja zet ${names(q.fits)} voortaan achter deze training. Nee laat je plan zoals het is.`, ...lines };
  return { title: q.full.length === 0 ? 'Hoort er al bij' : q.fullBecause === 'trainingen' ? 'Er past niets meer bij' : 'Deze training is vol', sub: 'Vandaag staat in je logboek. Je plan blijft zoals het is.', ...lines };
}
