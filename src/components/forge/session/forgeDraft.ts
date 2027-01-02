// The draft of the running session. Every field that came later is optional, because an older draft does not have it.

import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { cleanForgeLog } from '../../../engine/forge/session/forgeLog/cleanForgeLog';
import { spotterEvents } from '../../../engine/forge/session/forgeLog/forgeLogEvents';
import type { ForgeEvent } from '../../../models/forgeLog';
import { hasCalibrationRow } from '../../../engine/forge/session/calibration';
import { makeId } from '../../../utils/id';
import type { Pause } from '../../../engine/forge/session/forgeSession';
import { poundStackProposal, poundStackText } from '../../../engine/forge/exercises/poundStack';
import { normalizeStepSwaps, type StepSwaps } from '../../../engine/goals/stepSwaps';
import { normalizeExerciseSwaps, type ExerciseSwaps } from '../../../engine/forge/session/exerciseSwaps';
import { normalizeAddedExercises, type AddedExercises } from '../../../engine/forge/session/addedExercises';
import { normalizeSessionExtras } from '../../../engine/forge/session/sessionExtras';
import type { ShortVersion } from '../../../engine/forge/session/shortPlan';
import type { Rest } from './forgeWorkoutHelpers';

export const DRAFT_VERSION = 1;

export interface WorkoutDraft {
  v: number;
  savedAt: number;
  startedAt: number;
  exercises: WorkoutExercise[];
  rest?: Rest;
  // Without the field the table opens on the plan.
  column?: 'target' | 'previous';
  // Whether the rows were planned with "Lichter".
  eased?: boolean;
  // The course of the training, and the moment you last opened it.
  log?: ForgeEvent[];
  seen?: number;
  // The clock: now minus `startedAt` minus the pauses.
  pauses?: Pause[];
  lastActionAt?: number;
  // The ladder steps this session opened with; `null` is none. An "Akkoord" during the session holds from the next
  // one, also after a reload. Without the field the steps of now hold.
  stepSwaps?: StepSwaps | null;
  // The other exercises of this block, as this session opened with them. They work like the steps.
  exerciseSwaps?: ExerciseSwaps | null;
  // The accepted additions this session opened with; `null` is none. They work like the steps, except that taking one
  // out of this training removes it here too.
  added?: AddedExercises | null;
  // Your "Akkoord" to the calibration set. The rows alone do not remember it, because with "Lichter" the set is not
  // among them.
  calAccepted?: boolean;
  // The exercises you added in this session, only for today.
  extra?: string[];
  // The short version you chose for this training.
  short?: ShortVersion;
  // The slots in the order this session opened with. Without the field, a draft from before it, the order of the training
  // holds.
  order?: string[];
}

/** Usable when it is of this version and has exercises and a start time. */
export function draftFromStore(d: Partial<WorkoutDraft> | undefined): WorkoutDraft | undefined {
  if (!d || d.v !== DRAFT_VERSION || !Array.isArray(d.exercises) || typeof d.startedAt !== 'number') return undefined;
  return d as WorkoutDraft;
}

/** The stored "Akkoord", else whether the row is there. */
export function calAcceptedOf(restored: Pick<WorkoutDraft, 'calAccepted' | 'exercises'> | undefined): boolean {
  if (restored && typeof restored.calAccepted === 'boolean') return restored.calAccepted || hasCalibrationRow(restored.exercises);
  return hasCalibrationRow(restored?.exercises);
}

/** The steps of the draft when it has them, else those of now. */
export function sessionStepSwaps(restored: Pick<WorkoutDraft, 'stepSwaps'> | undefined, current: StepSwaps | undefined): StepSwaps | undefined {
  if (restored && restored.stepSwaps !== undefined) return normalizeStepSwaps(restored.stepSwaps);
  return current;
}

/** The other exercises of the draft when it has them, else those of now. */
export function sessionExerciseSwaps(restored: Pick<WorkoutDraft, 'exerciseSwaps'> | undefined, current: ExerciseSwaps | undefined): ExerciseSwaps | undefined {
  if (restored && restored.exerciseSwaps !== undefined) return normalizeExerciseSwaps(restored.exerciseSwaps);
  return current;
}

/** The additions of the draft when it has them, else those of now. */
export function sessionAddedExercises(restored: Pick<WorkoutDraft, 'added'> | undefined, current: AddedExercises | undefined): AddedExercises | undefined {
  if (restored && restored.added !== undefined) return normalizeAddedExercises(restored.added);
  return normalizeAddedExercises(current);
}

/** Only from the draft, because they are stored nowhere else. */
export function sessionExtrasOf(restored: Pick<WorkoutDraft, 'extra'> | undefined): string[] {
  return normalizeSessionExtras(restored?.extra);
}

export function draftExtraField(extra: readonly string[]): Pick<WorkoutDraft, 'extra'> {
  return extra.length > 0 ? { extra: [...extra] } : {};
}

/** The stored moment or the last ticked set, whichever is later. */
export function lastActionOfDraft(d: Partial<WorkoutDraft>, startedAt: number): number {
  const ticks = (d.exercises ?? []).flatMap((e) => e.rows.map((r) => r.doneAt)).filter((t): t is number => typeof t === 'number' && Number.isFinite(t));
  const saved = typeof d.lastActionAt === 'number' ? d.lastActionAt : typeof d.savedAt === 'number' ? d.savedAt : startedAt;
  return Math.max(saved, ...ticks);
}

export function poundLine(ex: WorkoutExercise, profile: Parameters<typeof poundStackProposal>[1]): string | undefined {
  const p = poundStackProposal(ex, profile);
  return p ? poundStackText(p) : undefined;
}

export function initialForgeLog(workout: WorkoutExercise[], restored: WorkoutDraft | undefined, readOnly: boolean): ForgeEvent[] {
  if (readOnly) return restored ? (cleanForgeLog(restored.log) ?? []) : [];
  const fresh = spotterEvents(workout, Date.now(), () => makeId('fe'));
  if (!restored) return fresh;
  // A draft from before the rule about the spotter gets the plan of now (`mergeDraft`), so its sign must also come
  // into the course.
  const kept = cleanForgeLog(restored.log) ?? [];
  return [...kept, ...fresh.filter((f) => !kept.some((k) => k.kind === 'spotter' && k.exerciseId === f.exerciseId))];
}

export function columnOfDraft(restored: Pick<WorkoutDraft, 'column'> | undefined): 'target' | 'previous' {
  return restored?.column === 'previous' ? 'previous' : 'target';
}
