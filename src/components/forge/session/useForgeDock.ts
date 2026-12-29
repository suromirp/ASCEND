// The state of the input panel: which field is open, entering a value, less and more, and the next field.

import { useCallback, useLayoutEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import {
  applyReps,
  applySeconds,
  applyWeight,
  carryChange,
  makeLight,
  makeSnap,
  nextField,
  repsBounds,
  learnedWeightJump,
  stepNumber,
  weightBounds,
  weightStepFor,
  REPS_STEP,
  type FieldName,
  type FieldRef,
  type RowRef,
} from '../../../engine/forge/session/forgeInput';
import { exerciseOf, type WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { SECONDS_STEP, secondsBounds } from '../../../engine/forge/program/forgeLadder';
import { reckonWeight, type ReckonContext } from '../../../engine/forge/session/forgeReckon';
import { profileFor } from '../../../engine/forge/program/strengthWeights';
import type { ForgeCause } from '../../../engine/forge/session/forgeLog/forgeLogEvents';
import type { ResolvedStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { isAssisted } from './forgeWorkoutHelpers';

interface DockDeps {
  workout: WorkoutExercise[];
  setWorkout: Dispatch<SetStateAction<WorkoutExercise[]>>;
  setActiveRef: (ref: RowRef) => void;
  begin: () => number;
  markCause: (why: ForgeCause) => void;
  baseRef: MutableRefObject<{ key: string; ex: WorkoutExercise } | null>;
  strength: ResolvedStrengthSettings;
  bodyKg: number | undefined;
  readOnly: boolean;
  reckonCtx: ReckonContext;
}

export function useForgeDock({ workout, setWorkout, setActiveRef, begin, markCause, baseRef, strength, bodyKg, readOnly, reckonCtx }: DockDeps) {
  const [dock, setDock] = useState<FieldRef | null>(null);
  // Counts the taps on a field, so that tapping the same one again also starts again.
  const [dockTaps, setDockTaps] = useState(0);
  // A pad that is already closing is replaced on a new tap (a new epoch); the closing of the old one must then not
  // close the new one.
  const [dockEpoch, setDockEpoch] = useState(0);
  const dockClosing = useRef(false);
  const epochRef = useRef(0);
  useLayoutEffect(() => {
    epochRef.current = dockEpoch;
  });
  const onDockClosing = useCallback(() => {
    dockClosing.current = true;
  }, []);
  const renewDockIfClosing = () => {
    if (!dockClosing.current) return;
    dockClosing.current = false;
    setDockEpoch((n) => n + 1);
  };
  const [selected, setSelected] = useState(true);
  const [dockH, setDockH] = useState(0);
  const [platesOn, setPlatesOn] = useState(true);
  const onDockHeight = useCallback((h: number) => setDockH(h), []);

  // Closes the pad, without the closing of an old one still counting.
  function closeDock() {
    dockClosing.current = false;
    setDock(null);
  }
  // The closing the pad reports itself: only when it still is the pad of this epoch.
  function closeDockIfCurrent(epoch: number) {
    if (epochRef.current === epoch) closeDock();
  }

  function openField(slot: string, rowId: string, field: FieldName) {
    if (readOnly) return;
    baseRef.current = null;
    renewDockIfClosing();
    setDockTaps((n) => n + 1);
    setDock({ slot, rowId, field });
    setSelected(true);
    setActiveRef({ slot, rowId });
  }

  function changeField(d: FieldRef, v: number | undefined) {
    if (!readOnly) begin();
    const key = `${d.slot}:${d.rowId}:${d.field}`;
    markCause({ kind: 'eigen', edited: { slot: d.slot, rowId: d.rowId } });
    setWorkout((w) =>
      w.map((e) => {
        if (e.slot !== d.slot) return e;
        // Carrying over reckons from the state when you opened the field, so that a state in between (an empty field
        // while typing) does not detach the other sets.
        if (baseRef.current?.key !== key) baseRef.current = { key, ex: e };
        const base = baseRef.current.ex;
        if (d.field === 'seconds') {
          const changed = applySeconds(base, d.rowId, v);
          return strength.carryMode === 'equal' ? carryChange(base, changed, d.rowId, 'seconds') : changed;
        }
        if (d.field === 'reps') {
          const changed = applyReps(base, d.rowId, v);
          return strength.carryMode === 'equal' ? carryChange(base, changed, d.rowId, 'reps') : changed;
        }
        const changed = applyWeight(base, d.rowId, v, strength.carryMode === 'shift', makeSnap(exerciseOf(e), profileFor(strength.profile, e.dumbbellTotal), bodyKg, v, e.dumbbellTotal), weightBounds(exerciseOf(e)).min, makeLight(exerciseOf(e), profileFor(strength.profile, e.dumbbellTotal)));
        const carried = strength.carryMode === 'equal' ? carryChange(base, changed, d.rowId, 'weightKg') : changed;
        // Another weight gets the reps you will probably do with it.
        return reckonWeight(base, carried, d.rowId, reckonCtx);
      }),
    );
  }

  /**
   * One step less or more, from the pad and from the lock screen (`lock/ForgeLock.tsx`). `shown` is the number that
   * screen shows for an empty field; the pad starts an empty field at 0.
   */
  function stepField(d: FieldRef, direction: 1 | -1, shown = 0): number {
    const ex = workout.find((e) => e.slot === d.slot);
    const row = ex?.rows.find((r) => r.id === d.rowId);
    if (!ex || !row) return 0;
    // For a hold less and more go in fixed steps of seconds.
    if (d.field === 'seconds') {
      const next = stepNumber(row.seconds ?? shown, direction, SECONDS_STEP, secondsBounds.min, secondsBounds.max);
      changeField(d, next);
      return next;
    }
    const isWeight = d.field === 'weightKg';
    const current = isWeight ? (row.weightKg ?? row.target.weightKg) : (row.reps ?? shown);
    const step = isWeight ? weightStepFor(exerciseOf(ex), profileFor(strength.profile, ex.dumbbellTotal), current) : REPS_STEP;
    // A machine with stops: less and more jump to the stop before and after.
    if (isWeight && !isAssisted(ex)) {
      const jump = learnedWeightJump(exerciseOf(ex), profileFor(strength.profile, ex.dumbbellTotal), current ?? 0, direction, strength.learnStands);
      if (jump !== undefined) {
        const bounded = Math.min(weightBounds(exerciseOf(ex)).max, Math.max(weightBounds(exerciseOf(ex)).min, jump));
        changeField(d, bounded);
        return bounded;
      }
    }
    // The help of a machine: the pad works with the amount of help (more is more help), stored as a negative number.
    if (isWeight && isAssisted(ex)) {
      const help = stepNumber(Math.abs(current ?? 0), direction, step, 0, weightBounds(undefined).max);
      changeField(d, -help);
      return help;
    }
    const bounds = isWeight ? weightBounds(exerciseOf(ex)) : repsBounds;
    const next = stepNumber(current, direction, step, bounds.min, bounds.max);
    changeField(d, next);
    return next;
  }

  const changeValue = (v: number | undefined) => dock && changeField(dock, v);
  const stepDock = (direction: 1 | -1) => (dock ? stepField(dock, direction) : 0);

  function goNext(close: () => void) {
    const n = dock ? nextField(workout, dock) : undefined;
    if (!n) {
      close();
      return;
    }
    baseRef.current = null;
    renewDockIfClosing();
    setDock(n);
    setSelected(true);
    setActiveRef({ slot: n.slot, rowId: n.rowId });
  }

  return { dock, dockTaps, dockEpoch, selected, setSelected, dockH, platesOn, setPlatesOn, onDockClosing, onDockHeight, closeDock, closeDockIfCurrent, openField, changeValue, stepDock, stepField, goNext };
}

export type ForgeDockApi = ReturnType<typeof useForgeDock>;
