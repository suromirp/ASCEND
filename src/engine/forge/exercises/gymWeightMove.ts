// A training that was done in another gym than Forge thought left its machine weights with the wrong gym. This works
// out which ones belong to the other gym, as a proposal: a remembered weight does not say where it comes from, so one
// you typed in yourself looks the same (decision 2026-12-22-machine-weights-move-with-the-gym.md).
// Only the gym profiles change, never a log.

import { exerciseById } from '../../../data/exercises';
import type { Exercise } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import { r2 } from '../../../utils/round';
import { exerciseKey } from '../program/strengthHistory';
import type { GymProfile } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import type { WorkoutExercise } from '../session/forgeWorkout/workoutRow';
import { effectiveStrengthData } from './exerciseCorrection';
import { effectiveGymProfileId } from './gymCorrection';
import { forgetMachineWeight, learnMachineWeight, learnedWeightsFor, machineSnapshot, seedLearnedWeights, usedKgFromLogs, withMachineSnapshot, type LearnedWeightsBefore } from './learnedWeights';
import { addOnsFor, allProfiles, hasStack, splitAddOn } from './machineWeights';

/** The weights of one training, per machine with a stack. */
export interface TrainingWeights {
  /** The log they come from; absent while the training still runs. */
  logId?: string;
  machines: { exerciseId: string; kg: number[] }[];
}

/** Where the training was counted first, and where it belongs. */
export interface GymChange {
  fromIds: string[];
  toId: string;
  /**
   * On the way back to a gym just left: only the weights it misses. The rest had not moved, and what the other gym holds
   * of those is its own.
   */
  onlyMissing?: boolean;
}

interface GymWeights {
  profileId: string;
  kg: number[];
}

export interface MachineMove {
  exerciseId: string;
  name: string;
  /** What leaves each gym. */
  remove: GymWeights[];
  /** What the right gym gets. */
  add: number[];
  /** Of those, what each first gym keeps too. */
  stays: GymWeights[];
  /** Set when the right gym never opened this machine: what its other trainings used there. */
  seedKg?: number[];
}

export interface GymWeightMove extends GymChange {
  machines: MachineMove[];
}

const ascending = (kg: Iterable<number>): number[] => [...new Set(kg)].sort((a, b) => a - b);

export function weightsOfLog(log: SessionLog): TrainingWeights {
  const ids = new Set((effectiveStrengthData(log) ?? []).map((e) => exerciseKey(e.exerciseId, e.exerciseName).key));
  const machines = [...ids].flatMap((id) => {
    const kg = ascending(usedKgFromLogs([log], exerciseById(id), effectiveGymProfileId(log) ?? '').map(r2));
    return kg.length > 0 ? [{ exerciseId: id, kg }] : [];
  });
  return { logId: log.id, machines };
}

/** Of a running training: the ticked sets, warm-up sets included, because a gym can hold those weights too. */
export function weightsOfWorkout(workout: readonly WorkoutExercise[]): TrainingWeights {
  const byId = new Map<string, number[]>();
  for (const ex of workout) {
    if (!hasStack(exerciseById(ex.exerciseId))) continue;
    const kg = ex.rows.flatMap((r) => (r.done && r.weightKg !== undefined && r.weightKg > 0 ? [r2(r.weightKg)] : []));
    if (kg.length > 0) byId.set(ex.exerciseId, [...(byId.get(ex.exerciseId) ?? []), ...kg]);
  }
  return { machines: [...byId].map(([exerciseId, kg]) => ({ exerciseId, kg: ascending(kg) })) };
}

// The gym has the weight itself, or makes it with an add-on on top of one it has.
const makes = (profile: GymProfile, exercise: Exercise, held: number[], kg: number): boolean =>
  held.includes(kg) || splitAddOn(kg, addOnsFor(profile, exercise), (w) => held.includes(w)) !== undefined;

/** The remembered weights that these trainings need there: 72.3 with an add-on of 2.3 needs the 70. */
function neededThere(profile: GymProfile, exercise: Exercise, held: number[], usedKg: number[]): Set<number> {
  const addOns = addOnsFor(profile, exercise);
  return new Set(usedKg.map(r2).map((w) => (held.includes(w) ? w : (splitAddOn(w, addOns, (kg) => held.includes(kg))?.baseKg ?? w))));
}

/**
 * Undefined when nothing has to move. A weight counts only when a first gym still has it, also with an add-on on top
 * (30 and 2 is 32), so one you struck out does not come back. It leaves that gym only when the right gym really has it
 * afterwards, and no other training needs it there; a training without a gym counts for every gym. What the right gym
 * refuses (pounds, a full machine) stays.
 * A gym that never opened the machine is read in along with the move, or a next correction would lose the weights in
 * both gyms.
 */
export function gymWeightMove(raw: StrengthSettings | undefined, logs: readonly SessionLog[], training: TrainingWeights, change: GymChange): GymWeightMove | undefined {
  if (!resolveStrengthSettings(raw).learnStands) return undefined;
  const profiles = allProfiles(raw);
  const to = profiles.find((p) => p.id === change.toId);
  const from = profiles.filter((p) => p.id !== change.toId && change.fromIds.includes(p.id));
  if (!to || from.length === 0) return undefined;
  const others = logs.filter((l) => l.id !== training.logId);
  const machines = training.machines.flatMap(({ exerciseId, kg }): MachineMove[] => {
    const exercise = exerciseById(exerciseId);
    if (!exercise) return [];
    const first = from.flatMap((profile) => {
      const learned = learnedWeightsFor(profile, exercise);
      if (!learned) return [];
      const used = usedKgFromLogs(others, exercise, profile.id);
      const needed = neededThere(profile, exercise, learned.kg, used);
      // A gym that never opened the machine has what it will read in from its other trainings.
      const has = learnedWeightsFor(seedLearnedWeights(profile, exercise, used) ?? profile, exercise)?.kg ?? [];
      // A list or range from before the machine weights was typed in, never learned from a training: nothing leaves it.
      const held = learned.stored ? kg.filter((w) => learned.kg.includes(w)) : [];
      return [{ profile, has, held, known: kg.filter((w) => makes(profile, exercise, has, w)), needed }];
    });
    const known = ascending(first.flatMap((f) => f.known));

    const here = learnedWeightsFor(to, exercise);
    const neverOpened = !here || (!here.stored && here.kg.length === 0);
    const usedHere = neverOpened ? usedKgFromLogs(others, exercise, to.id) : [];
    let next = neverOpened ? (seedLearnedWeights(to, exercise, usedHere) ?? to) : to;
    const add: number[] = [];
    for (const w of known) {
      const result = learnMachineWeight(next, exercise, w);
      if (!result.ok) continue;
      next = result.profile;
      add.push(w);
    }

    const heldAfter = learnedWeightsFor(next, exercise)?.kg ?? [];
    const leaves = (w: number, needed: Set<number>) => !needed.has(w) && (!change.onlyMissing || add.includes(w)) && makes(next, exercise, heldAfter, w);
    const perGym = (list: GymWeights[]) => list.filter((g) => g.kg.length > 0);
    const remove = perGym(first.map((f) => ({ profileId: f.profile.id, kg: f.held.filter((w) => leaves(w, f.needed)) })));
    if (remove.length === 0 && add.length === 0) return [];
    const stays = perGym(first.map((f) => {
      const gone = remove.find((r) => r.profileId === f.profile.id)?.kg ?? [];
      // After the removal: a weight made with an add-on goes when the one below it goes.
      const left = f.has.filter((w) => !gone.includes(w));
      return { profileId: f.profile.id, kg: add.filter((w) => makes(f.profile, exercise, left, w)) };
    }));
    return [{ exerciseId, name: exercise.name, remove, add, stays, ...(neverOpened ? { seedKg: usedHere } : {}) }];
  });
  return machines.length > 0 ? { fromIds: from.map((p) => p.id), toId: to.id, machines } : undefined;
}

/** Without the weights of sets that are no longer ticked. */
export function stillTicked(training: TrainingWeights, workout: readonly WorkoutExercise[]): TrainingWeights {
  const now = weightsOfWorkout(workout).machines;
  const machines = training.machines.flatMap(({ exerciseId, kg }) => {
    const left = kg.filter((w) => now.find((m) => m.exerciseId === exerciseId)?.kg.includes(w));
    return left.length > 0 ? [{ exerciseId, kg: left }] : [];
  });
  return { ...training, machines };
}

/** What the touched machines held before and after, for taking the move back. */
export interface GymWeightMoveUndo {
  move: GymWeightMove;
  before: LearnedWeightsBefore[];
  after: LearnedWeightsBefore[];
}

const withProfiles = (raw: StrengthSettings | undefined, change: (p: GymProfile) => GymProfile): StrengthSettings => ({ ...raw, profiles: allProfiles(raw).map(change) });

function snapshots(raw: StrengthSettings | undefined, move: GymWeightMove): LearnedWeightsBefore[] {
  return allProfiles(raw).flatMap((p) =>
    move.machines.filter((m) => p.id === move.toId || m.remove.some((r) => r.profileId === p.id)).map((m) => machineSnapshot(p, m.exerciseId)),
  );
}

function forgetAll(profile: GymProfile, exerciseId: string, kg: readonly number[]): GymProfile {
  return kg.reduce((p, w) => forgetMachineWeight(p, exerciseById(exerciseId), w) ?? p, profile);
}

function learnAll(profile: GymProfile, exerciseId: string, kg: readonly number[]): GymProfile {
  return kg.reduce((p, w) => {
    const result = learnMachineWeight(p, exerciseById(exerciseId), w);
    return result.ok ? result.profile : p;
  }, profile);
}

/** Whether the move is what is stored now, for a write that gave no answer in time. */
export const moveIsStored = (raw: StrengthSettings | undefined, { move, after }: GymWeightMoveUndo): boolean => JSON.stringify(snapshots(raw, move)) === JSON.stringify(after);

/** Moves only the weights the proposal named, on what is stored now. */
export function withGymWeightsMoved(raw: StrengthSettings | undefined, move: GymWeightMove): { settings: StrengthSettings; undo: GymWeightMoveUndo } {
  const settings = withProfiles(raw, (profile) =>
    move.machines.reduce((p, m) => {
      if (p.id !== move.toId) return forgetAll(p, m.exerciseId, m.remove.find((r) => r.profileId === p.id)?.kg ?? []);
      const seeded = m.seedKg ? (seedLearnedWeights(p, exerciseById(m.exerciseId), m.seedKg) ?? p) : p;
      return learnAll(seeded, m.exerciseId, m.add);
    }, profile),
  );
  return { settings, undo: { move, before: snapshots(raw, move), after: snapshots(settings, move) } };
}

/**
 * Both gyms get back exactly what they had, also "never opened". When a machine changed after the move, only the moved
 * weights go back and the rest stays.
 */
export function withGymWeightMoveUndone(raw: StrengthSettings | undefined, { move, before, after }: GymWeightMoveUndo): StrengthSettings {
  return withProfiles(raw, (profile) =>
    move.machines.reduce((p, m) => {
      const find = (list: LearnedWeightsBefore[]) => list.find((s) => s.profileId === p.id && s.exerciseId === m.exerciseId);
      const [was, moved] = [find(before), find(after)];
      if (!was || !moved) return p;
      if (JSON.stringify(machineSnapshot(p, m.exerciseId)) === JSON.stringify(moved)) return withMachineSnapshot(p, was);
      return p.id === move.toId ? forgetAll(p, m.exerciseId, m.add) : learnAll(p, m.exerciseId, m.remove.find((r) => r.profileId === p.id)?.kg ?? []);
    }, profile),
  );
}
