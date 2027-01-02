// Writes go through `updateSettings`, so that the state of the app does not run behind the storage. A write is all or
// nothing, with a time limit.

import { useEffect, useMemo, useRef, useState } from 'react';
import { exerciseById } from '../../../data/exercises';
import { exerciseOf, type WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { hasStack } from '../../../engine/forge/exercises/machineWeights';
import { LEARN_FAILED_TEXT, LEARN_FIRST_TEXT, learnedWeightCount, learnedNoteText, usedKgFromLogs } from '../../../engine/forge/exercises/learnedWeights';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { GymProfile } from '../../../engine/forge/program/strengthSettings/gymProfile';
import type { SessionLog } from '../../../models/training';
import { forgetMachineWeightNow, readLearnedWeightSettings, rememberMachineWeight, seedLearnedWeightsNow, type LearnedWeightsIo } from '../../../storage/forge/learnedWeights';
import { useAppData } from '../../../state/AppDataContext';

export interface LearnedLine {
  kind: 'learned' | 'first' | 'failed';
  text: string;
}

interface Note {
  slot: string;
  exerciseId: string;
  name: string;
  kg: number;
  failed: boolean;
}

/** Reads what is really stored and writes through `updateSettings`, which also updates the app. */
export function useLearnedWeightsIo(): LearnedWeightsIo {
  const { updateSettings } = useAppData();
  return useMemo<LearnedWeightsIo>(() => ({ read: readLearnedWeightSettings, write: (next, base) => updateSettings({ strengthModel: next }, { strengthBase: base }) }), [updateSettings]);
}

/**
 * The first time a machine opens, the weights in your logs become its weights. The form reads them at every render,
 * so a late result just joins the list.
 */
export function useSeedLearnedWeights(exerciseId: string) {
  const { settings, sessionLogs } = useAppData();
  const io = useLearnedWeightsIo();
  useEffect(() => {
    const exercise = exerciseById(exerciseId);
    const strength = resolveStrengthSettings(settings.strengthModel);
    seedLearnedWeightsNow({ exercise, remember: strength.learnStands, usedKg: usedKgFromLogs(sessionLogs, exercise, strength.profile.id) }, io).catch(() => undefined);
    // Only at opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseId]);
}

export function useLearnedWeights({ remember, readOnly, profile, logs }: { remember: boolean; readOnly: boolean; profile: GymProfile; logs: SessionLog[] }) {
  const [note, setNote] = useState<Note | null>(null);
  // A late outcome of an earlier tap may not overwrite a newer line.
  const seq = useRef(0);
  const seeded = useRef(new Set<string>());
  const io = useLearnedWeightsIo();
  const used = (exerciseId: string) => usedKgFromLogs(logs, exerciseById(exerciseId), profile.id);

  const onTick = (ex: WorkoutExercise, weightKg: number | undefined) => {
    if (readOnly) return;
    const exercise = exerciseOf(ex);
    if (!exercise || !hasStack(exercise)) return;
    // The line with "Terugdraaien" stays until a new weight is learned, the exercise changes or you undo it; only an
    // old error line makes way.
    setNote((n) => (n?.failed ? null : n));
    const mine = seq.current;
    const failed = () => {
      if (seq.current === mine) setNote({ slot: ex.slot, exerciseId: ex.exerciseId, name: ex.name, kg: weightKg ?? 0, failed: true });
    };
    rememberMachineWeight({ exercise, weightKg, remember, usedKg: used(ex.exerciseId) }, io).then((r) => {
      if (r.kind === 'learned') setNote({ slot: ex.slot, exerciseId: ex.exerciseId, name: ex.name, kg: r.kg, failed: false });
      else if (r.kind === 'failed') failed();
    }, failed);
  };

  const onOpen = (exerciseId: string) => {
    if (readOnly || !remember || seeded.current.has(exerciseId)) return;
    const exercise = exerciseById(exerciseId);
    if (!exercise || !hasStack(exercise)) return;
    seeded.current.add(exerciseId);
    const retry = () => seeded.current.delete(exerciseId);
    seedLearnedWeightsNow({ exercise, remember, usedKg: used(exerciseId) }, io).then((r) => {
      if (r.kind === 'failed') retry();
    }, retry);
  };

  // Removes only this machine weight, not the set.
  const undo = () => {
    if (!note || note.failed) return;
    const { exerciseId, kg, slot, name } = note;
    const mine = ++seq.current;
    const failed = () => {
      if (seq.current === mine) setNote({ slot, exerciseId, name, kg, failed: true });
    };
    forgetMachineWeightNow({ exercise: exerciseById(exerciseId), weightKg: kg }, io).then((r) => {
      if (seq.current !== mine) return;
      if (r.kind === 'failed') failed();
      else setNote(null);
    }, failed);
  };

  const dismiss = (slot: string) => setNote((n) => (n && n.slot === slot ? null : n));

  const lineFor = (ex: WorkoutExercise, complete: boolean): LearnedLine | undefined => {
    if (readOnly) return undefined;
    if (note && note.slot === ex.slot) return note.failed ? { kind: 'failed', text: LEARN_FAILED_TEXT } : { kind: 'learned', text: learnedNoteText(note.kg, note.name) };
    const exercise = exerciseOf(ex);
    if (remember && !complete && exercise && hasStack(exercise) && learnedWeightCount(profile, exercise) === 0 && used(ex.exerciseId).length === 0) return { kind: 'first', text: LEARN_FIRST_TEXT };
    return undefined;
  };

  return { onTick, onOpen, undo, dismiss, lineFor };
}
