// The exercises of a strength training as Forge plans them, in one place, so that everything looks at the same list:
// the program of MacroFactor for that week if there is one, else the template, then what you added after a proposal.
// A ladder step you chose stands in the place of its exercise, and so does another exercise you accepted for this block.

import type { ExercisePrescription, ForgeAdd, PlannedSession, SessionTemplate } from '../../../models/training';
import { EXERCISES } from '../../../data/exercises';
import { addedSlotsFor, type AddedExercises } from './addedExercises';
import { withExerciseSwaps, type ExerciseSwaps } from './exerciseSwaps';
import { fillSlotFor, withExtraSet } from '../muscles/muscleBudget';
import { programExercisesFor } from '../../integrations/macrofactorProgram';
import { validForgeAdd, type LeftOutHolds } from '../../history/sessionMerge';
import { withStepSwaps, type StepSwaps } from '../../goals/stepSwaps';
import type { StoredStrengthProgram } from '../program/strengthProgramStore';

/** The list before steps and additions, which a step (`from`) must match. */
export function baseSlotsFor(
  template: Pick<SessionTemplate, 'id' | 'exercises'>,
  model: { program?: StoredStrengthProgram; addedExercises?: AddedExercises; stepSwaps?: StepSwaps } | undefined,
  date: string,
): ExercisePrescription[] {
  return programExercisesFor(model?.program, template.id, date) ?? template.exercises ?? [];
}

type SlotModel = { program?: StoredStrengthProgram; addedExercises?: AddedExercises; stepSwaps?: StepSwaps; exerciseSwaps?: ExerciseSwaps } | undefined;

/**
 * The session itself, for what a proposal with "Akkoord" changed on that one day. `templateOf` finds the template of
 * the guest. Without a row or a valid addition the ordinary list holds.
 */
export interface SlotRow {
  row?: Pick<PlannedSession, 'forgeAdd'>;
  templateOf?: (id: string) => Pick<SessionTemplate, 'id' | 'exercises'> | undefined;
  // The guests whose merge holds now (`mergedGuestIds`). Without this the merged list would stay after a host moved
  // to another week, a guest was skipped or a guest got a log of its own.
  merged?: ReadonlySet<string>;
  // Whether topping up for a missed session has lapsed (`topUpLapsedFor`). When missing, it holds.
  topUpLapsed?: (fromId: string) => boolean;
  // Whether what a log left out still comes back here (`leftOutHoldsFor`). When missing, it holds.
  leftOutHolds?: LeftOutHolds;
}

export function forgeSlotsFor(
  template: Pick<SessionTemplate, 'id' | 'exercises'>,
  model: SlotModel,
  date: string,
  row?: SlotRow,
): ExercisePrescription[] {
  const base = withExerciseSwaps(withStepSwaps(baseSlotsFor(template, model, date), model, template.id), model, template.id, date);
  const own = [...base, ...addedSlotsFor(model, template.id, base)];
  return row?.row?.forgeAdd ? withForgeAdd(own, template.id, model, date, row) : own;
}

/** The training with the exercises Forge gives that day, for what reads a template. */
export function withForgeSlots(template: SessionTemplate, model: SlotModel, date: string): SessionTemplate {
  return template.exercises ? { ...template, exercises: forgeSlotsFor(template, model, date) } : template;
}

// Merging gives exactly the slots of `add` in that order, each with the accepted number of sets. A slot that no
// longer exists falls away, and when nothing of the guest is left the ordinary list holds. A slot id that is already
// used gets the prefix `samen:`.
// Topping up gives the own list with the accepted sets added. It lapses when a missed training still got a log or was
// merged.
function withForgeAdd(own: ExercisePrescription[], templateId: string, model: SlotModel, date: string, r: SlotRow): ExercisePrescription[] {
  const add = r.row?.forgeAdd;
  if (validForgeAdd(add) && add.kind === 'topup') return add.from.some((id) => r.topUpLapsed?.(id) ?? false) ? own : withTopUp(own, add.add);
  if (validForgeAdd(add) && add.kind === 'catchup') {
    const holds = add.add.filter((i) => !('exerciseId' in i) && i.fromId !== undefined && (r.leftOutHolds?.(i, date) ?? true));
    return withLeftOut(own, holds, (id) => { const t = r.templateOf?.(id); return t ? forgeSlotsFor(t, model, date) : []; });
  }
  if (!validForgeAdd(add) || add.kind !== 'merge' || !add.from.some((id) => r.merged?.has(id))) return own;
  const guestSlots = new Map<string, ExercisePrescription[]>();
  const slotsOf = (id: string): ExercisePrescription[] => {
    if (id === templateId) return own;
    if (!guestSlots.has(id)) {
      const t = r.templateOf?.(id);
      guestSlots.set(id, t ? forgeSlotsFor(t, model, date) : []);
    }
    return guestSlots.get(id)!;
  };
  const used = new Set<string>();
  let fromGuest = false;
  const out: ExercisePrescription[] = [];
  for (const item of add.add) {
    if (!('templateId' in item)) continue;
    const slot = slotsOf(item.templateId).find((s) => s.id === item.slot);
    if (!slot) continue;
    const id = used.has(slot.id) ? `samen:${slot.id}` : slot.id;
    if (used.has(id)) continue;
    used.add(id);
    if (item.templateId !== templateId) fromGuest = true;
    out.push({ ...slot, id, sets: item.sets, ...(slot.setTargets && slot.setTargets.length > 0 ? { setTargets: slot.setTargets.slice(0, item.sets) } : {}) });
  }
  return fromGuest ? out : own;
}

/** The slot id of an exercise that comes back, so that it never meets an own slot of the receiving training. */
export const LEFT_OUT_PREFIX = 'inhaal:';
export const isLeftOutSlot = (slot: string): boolean => slot.startsWith(LEFT_OUT_PREFIX);

// The exercise keeps its own reps and name. A main lift goes behind the main lifts of this training, the rest at the
// end. A slot that no longer exists falls away.
function withLeftOut(own: readonly ExercisePrescription[], items: ForgeAdd['add'], slotsOf: (templateId: string) => ExercisePrescription[]): ExercisePrescription[] {
  const out = withTopUp(own, items.filter((i) => 'plus' in i));
  for (const item of items) {
    if (!('templateId' in item)) continue;
    const slot = slotsOf(item.templateId).find((s) => s.id === item.slot);
    const id = `${LEFT_OUT_PREFIX}${item.slot}`;
    if (!slot || out.some((s) => s.id === id)) continue;
    const back = { ...slot, id, sets: item.sets, ...(slot.setTargets && slot.setTargets.length > 0 ? { setTargets: slot.setTargets.slice(0, item.sets) } : {}) };
    out.splice(slot.priority === 'core' ? out.findLastIndex((s) => s.priority === 'core') + 1 : out.length, 0, back);
  }
  return out;
}

// A slot that no longer exists falls away, and a new exercise is added at most once.
function withTopUp(own: readonly ExercisePrescription[], items: ForgeAdd['add']): ExercisePrescription[] {
  const out = [...own];
  for (const item of items) {
    if ('plus' in item) {
      const i = out.findIndex((s) => s.id === item.slot);
      if (i < 0) continue;
      for (let k = 0; k < item.plus; k++) out[i] = withExtraSet(out[i]);
    } else if ('exerciseId' in item) {
      const exercise = EXERCISES.find((e) => e.id === item.exerciseId);
      if (!exercise) continue;
      const slot = fillSlotFor(exercise, item.sets);
      if (!out.some((s) => s.id === slot.id)) out.push(slot);
    }
  }
  return out;
}
