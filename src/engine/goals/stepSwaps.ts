// A ladder step that you put into a strength session with Akkoord. It is not in the template, because built-in
// templates are set back to their definition at every start (databaseSeed.ts). It is a preference in
// `StrengthSettings.stepSwaps`: per template id, per place, the exercise of the template (`from`) and the step there
// now (`to`). It only applies while the place still holds `from`. The field is optional and read with care, so older
// backups need no migration. Logs never change.

import { exerciseById } from '../../data/exercises';
import { LADDER_PLACE } from '../../data/skillLadders';
import type { ExercisePrescription } from '../../models/training';
import { isRecord } from '../../utils/guards';
import { matchExercise } from '../forge/exercises/exerciseMatch';

export interface StepSwap {
  /** The exercise that the template has in this place. */
  from: string;
  /** The ladder step after Akkoord. */
  to: string;
  /**
   * Only after a change between reps and a hold: the floor of the new step. Otherwise the sets and reps of the
   * template stay.
   */
  sets?: number;
  reps?: string;
}

export type StepSwaps = Record<string, Record<string, StepSwap>>;

/** More than this is left out when reading. */
export const MAX_STEP_TEMPLATES = 20;
export const MAX_STEP_SLOTS = 6;

const REPS_PATTERN = /^\d{1,3}(-\d{1,3})?s?$/;

function swapValue(raw: unknown): StepSwap | undefined {
  if (!isRecord(raw) || typeof raw.from !== 'string' || typeof raw.to !== 'string') return undefined;
  if (!exerciseById(raw.from) || !LADDER_PLACE.has(raw.to) || raw.from === raw.to) return undefined;
  const out: StepSwap = { from: raw.from, to: raw.to };
  if (typeof raw.sets === 'number' && Number.isInteger(raw.sets) && raw.sets >= 1 && raw.sets <= 10 && typeof raw.reps === 'string' && REPS_PATTERN.test(raw.reps)) {
    out.sets = raw.sets;
    out.reps = raw.reps;
  }
  return out;
}

export function normalizeStepSwaps(raw: unknown): StepSwaps | undefined {
  if (!isRecord(raw)) return undefined;
  const out: StepSwaps = {};
  let n = 0;
  for (const [templateId, slots] of Object.entries(raw)) {
    if (n >= MAX_STEP_TEMPLATES || templateId.length === 0 || templateId.length > 60 || !isRecord(slots)) continue;
    const kept: Record<string, StepSwap> = {};
    let m = 0;
    for (const [slot, value] of Object.entries(slots)) {
      if (m >= MAX_STEP_SLOTS || slot.length === 0 || slot.length > 60) continue;
      const swap = swapValue(value);
      if (!swap) continue;
      kept[slot] = swap;
      m++;
    }
    if (m === 0) continue;
    out[templateId] = kept;
    n++;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** By its own id first, then by name. */
export function slotExerciseId(slot: Pick<ExercisePrescription, 'id' | 'exerciseName'>): string | undefined {
  return exerciseById(slot.id)?.id ?? matchExercise(slot.exerciseName);
}

/**
 * Forge recognises a place whose id is an exercise id ('push-up') by that id and not by its name
 * (strengthHistory.ts#exerciseKey). Another name would have no effect there, so such a place gets no step and no
 * proposal.
 */
export function canHoldStep(slot: Pick<ExercisePrescription, 'id'>): boolean {
  return !exerciseById(slot.id);
}

/** A place that no longer holds `from` stays as the template says. */
export function withStepSwaps(base: readonly ExercisePrescription[], model: { stepSwaps?: StepSwaps } | undefined, templateId: string): ExercisePrescription[] {
  const swaps = normalizeStepSwaps(model?.stepSwaps)?.[templateId];
  if (!swaps) return [...base];
  return base.map((slot) => {
    const swap = swaps[slot.id];
    const to = swap ? exerciseById(swap.to) : undefined;
    if (!swap || !to || !canHoldStep(slot) || slotExerciseId(slot) !== swap.from) return slot;
    const out: ExercisePrescription = { id: slot.id, exerciseName: to.name, sets: swap.sets ?? slot.sets, reps: swap.reps ?? slot.reps, priority: slot.priority };
    // The target per set of a program (reps and RIR) stays, unless the step brought its own floor.
    if (slot.setTargets && swap.reps === undefined) out.setTargets = slot.setTargets;
    return out;
  });
}

export function stepSwapAt(model: { stepSwaps?: StepSwaps } | undefined, templateId: string, slot: string): StepSwap | undefined {
  return normalizeStepSwaps(model?.stepSwaps)?.[templateId]?.[slot];
}

/**
 * `undefined` removes the step, back to the template. All changes in one result, so that the caller stores all of
 * them or nothing.
 */
export function withStepSwapsSet<M extends { stepSwaps?: StepSwaps }>(model: M | undefined, changes: readonly { templateId: string; slot: string; swap: StepSwap | undefined }[]): M {
  const base = (model ?? {}) as M;
  const all: StepSwaps = Object.fromEntries(Object.entries(normalizeStepSwaps(base.stepSwaps) ?? {}).map(([t, s]) => [t, { ...s }]));
  for (const c of changes) {
    const slots = { ...(all[c.templateId] ?? {}) };
    const swap = c.swap ? swapValue(c.swap) : undefined;
    if (swap) slots[c.slot] = swap;
    else delete slots[c.slot];
    if (Object.keys(slots).length > 0) all[c.templateId] = slots;
    else delete all[c.templateId];
  }
  return { ...base, stepSwaps: Object.keys(all).length > 0 ? all : undefined };
}

/**
 * Whether every asked place is as asked and no other step fell out. Above the maximum normalizeStepSwaps drops a
 * place when reading; the caller must then store nothing, otherwise Akkoord reports success for a step that does not
 * apply.
 */
export function stepSwapsLanded(before: { stepSwaps?: StepSwaps } | undefined, next: { stepSwaps?: StepSwaps } | undefined, changes: readonly { templateId: string; slot: string; swap: StepSwap | undefined }[]): boolean {
  const same = (a: StepSwap | undefined, b: StepSwap | undefined) => JSON.stringify(a ? swapValue(a) ?? null : null) === JSON.stringify(b ? swapValue(b) ?? null : null);
  const asked = new Set(changes.map((c) => `${c.templateId}\u0000${c.slot}`));
  if (!changes.every((c) => same(stepSwapAt(next, c.templateId, c.slot), c.swap))) return false;
  for (const [t, slots] of Object.entries(normalizeStepSwaps(before?.stepSwaps) ?? {})) {
    for (const [slot, swap] of Object.entries(slots)) {
      if (!asked.has(`${t}\u0000${slot}`) && !same(stepSwapAt(next, t, slot), swap)) return false;
    }
  }
  return true;
}

/** The place follows the template again. */
export function withoutStepSwap<M extends { stepSwaps?: StepSwaps }>(model: M | undefined, templateId: string, slot: string): M {
  return withStepSwapsSet(model, [{ templateId, slot, swap: undefined }]);
}
