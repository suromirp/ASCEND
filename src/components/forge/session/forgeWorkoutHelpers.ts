import type { FieldName } from '../../../engine/forge/session/forgeInput';
import { exerciseOf, type WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import type { GymProfile } from '../../../engine/forge/program/strengthSettings/gymProfile';
import type { Exercise } from '../../../models/exercise';
import type { SetTarget } from '../../../models/training';
import type { SetBand } from '../../../models/sessionMeasures';
import { programLine } from '../../../engine/planning/programLine';
import { isOwnRow } from '../../../engine/forge/session/forgeRows';
import { addOnsFor, formatAddOns } from '../../../engine/forge/exercises/machineWeights';

export interface Rest {
  endsAt: number;
  total: number;
  name: string;
  // After the rest comes a new exercise and not the next set: another sound.
  nextExercise?: boolean;
}

export const clock = () => Date.now();

/** Seconds on or off the rest; a rest that is over starts again from now. */
export const moreRest = (r: Rest, seconds: number): Rest => ({ ...r, endsAt: Math.max(clock(), r.endsAt) + seconds * 1000, total: r.total + seconds });

export const isAssisted = (ex: WorkoutExercise) => exerciseOf(ex)?.resistance === 'assisted_bodyweight';

/** "W" for a warm-up set, else the number of the work set. */
export function dockRowLabel(ex: WorkoutExercise, index: number): string {
  const row = ex.rows[index];
  if (!row) return '';
  if (row.kind === 'warmup') return 'W';
  return String(ex.rows.slice(0, index + 1).filter((r) => r.kind === 'work').length);
}

/**
 * What the program asks, from the work sets of the prescription. Your own sets do not count, and a timed exercise or
 * a hold has no such line.
 */
export function prescriptionLine(ex: WorkoutExercise): string | undefined {
  if (ex.timed || ex.hold) return undefined;
  const sets: SetTarget[] = ex.rows
    .filter((r) => r.kind === 'work' && !isOwnRow(r))
    .map((r) => ({ repsLow: r.target.repsLow, repsHigh: r.target.repsHigh, rir: r.target.rir ?? 0, ...(r.target.failure ? { failure: true } : {}), ...(r.target.open ? { open: true } : {}) }));
  return sets.length > 0 ? programLine(sets) : undefined;
}

/**
 * The actions of the table. One fixed set and never a new function per render, so that an exercise only draws again
 * when it changes itself.
 */
export interface BlockActions {
  // Switches the second column between the plan and last time, only within this training.
  column: () => void;
  fold: (slot: string) => void;
  menu: (slot: string) => void;
  tick: (slot: string, rowId: string) => void;
  open: (slot: string, rowId: string, name: FieldName) => void;
  take: (slot: string, rowId: string) => void;
  rowMenu: (slot: string, rowId: string) => void;
  rir: (slot: string, rowId: string) => void;
  // Your RIR in one tap after ticking.
  quickRir: (slot: string, rowId: string, rir: number) => void;
  // Store the machine in pounds, or leave the proposal.
  poundSave: (slot: string) => void;
  poundKeep: (slot: string) => void;
  add: (slot: string) => void;
  lighter: (slot: string) => void;
  // Take or leave the proposal to go heavier.
  heavier: (slot: string) => void;
  keepHeavier: (slot: string) => void;
  // Undo what Forge made heavier itself, and show the reason at the mark.
  undoHeavier: (slot: string) => void;
  heavierWhy: (slot: string) => void;
  // Put back the step up Forge made.
  unraise: (slot: string) => void;
  keep: (slot: string) => void;
  fill: (slot: string) => void;
  keepFit: (slot: string) => void;
  // The explanation at "1 over, zonder spotter".
  spotter: () => void;
  // Undo the stop that was just remembered: only the stop, not the set.
  learnedUndo: () => void;
  // To that step of the ladder, the same way as a swap.
  step: (slot: string, exerciseId: string) => void;
  // To the exercise of a superset whose turn it is.
  turn: (slot: string) => void;
  // The sheet about your own weight.
  bodyLoad: (slot: string) => void;
  // The sheet to swap, from the hint at a complaint.
  swapSheet: (slot: string) => void;
  // The band for the open sets (null is no band), and whether it went cleanly (undefined is unknown).
  band: (slot: string, band: SetBand | null) => void;
  clean: (slot: string, rowId: string, clean: boolean | undefined) => void;
  // Remove a set, put back what you removed from the program, and undo the last removal.
  remove: (slot: string, rowId: string) => void;
  restore: (slot: string) => void;
  undo: () => void;
}

export function addOnMenuSub(profile: GymProfile, exercise: Exercise | undefined): string {
  const list = addOnsFor(profile, exercise);
  return list.length > 0 ? `${formatAddOns(list)} erbij, in ${profile.name}.` : `Geen los gewicht in ${profile.name}.`;
}
