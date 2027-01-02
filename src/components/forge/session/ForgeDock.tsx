// Shows the input panel under the workout screen; the actions come from `useForgeDock.ts`.

import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';
import { dockFieldKey, learnedWeightHints, nextField } from '../../../engine/forge/session/forgeInput';
import { exerciseOf, type WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { leftOnMachine, plateSteps, usesPlates } from '../../../engine/forge/session/forgeWorkout/plateLoad';
import { currentSetup, hasMachineSetup, loadingHeld, writesPerSide, writtenThatDay } from '../../../engine/forge/exercises/gymDevice';
import { isOneTotal } from '../../../engine/forge/program/strengthSettings/gymProfile';
import type { ResolvedStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { profileFor } from '../../../engine/forge/program/strengthWeights';
import { dockRowLabel, isAssisted } from './forgeWorkoutHelpers';
import { InputDock } from './InputDock';
import { addedKgOf } from '../../../engine/forge/program/forgeLadder';
import type { ForgeDockApi } from './useForgeDock';

export function ForgeDock({ api, workout, strength, readOnly, overLock, onLoading }: { api: ForgeDockApi; workout: WorkoutExercise[]; strength: ResolvedStrengthSettings; readOnly: boolean; /** Above the lock screen the pad stays with the set you see. */ overLock: boolean; onLoading: (exerciseId: string, oneTotal: boolean) => Promise<boolean> }) {
  const { sessionLogs } = useAppData();
  const { dock, dockEpoch, dockTaps, platesOn } = api;
  // The plates for the exercise in the panel; the table works out its own per exercise.
  const dockPlates = useMemo(() => {
    const ex = dock ? workout.find((e) => e.slot === dock.slot) : undefined;
    return ex && usesPlates(exerciseOf(ex)) ? plateSteps(ex, strength.profile, leftOnMachine(workout, ex, strength.profile)) : undefined;
  }, [dock, workout, strength.profile]);
  const dockEx = dock ? workout.find((e) => e.slot === dock.slot) : undefined;
  const dockIndex = dockEx && dock ? dockEx.rows.findIndex((r) => r.id === dock.rowId) : -1;
  const dockRow = dockEx && dockIndex >= 0 ? dockEx.rows[dockIndex] : undefined;
  // On a machine with stops: where less and more jump to, small under the key.
  const dockStepHints = (() => {
    if (!dock || dock.field !== 'weightKg' || !dockEx || !dockRow || isAssisted(dockEx)) return undefined;
    // An empty field says nothing at less, never "to 0 kilo".
    return learnedWeightHints(exerciseOf(dockEx), profileFor(strength.profile, dockEx.dumbbellTotal), dockRow.weightKg ?? dockRow.target.weightKg, strength.learnStands);
  })();
  if (!dock || readOnly || !dockEx || !dockRow) return null;
  const ticked = workout.some((e) => e.exerciseId === dockEx.exerciseId && e.rows.some((r) => r.done))
    || writtenThatDay(sessionLogs, dockEx.exerciseId, todayISO(), strength.profile.id);
  return (
    <InputDock
      // No key per field: the pad stays from field to field, and `fieldKey` sets the value again.
      key={dockEpoch}
      label={`${dock.field === 'weightKg' ? (isAssisted(dockEx) ? 'Hulp' : addedKgOf(exerciseOf(dockEx)) !== undefined ? 'Gewicht erbij' : 'Gewicht') : dock.field === 'seconds' ? 'Seconden' : 'Herhalingen'}, set ${dockRowLabel(dockEx, dockIndex)}, ${dockEx.name}`}
      fieldKey={dockFieldKey(dock, dockTaps)}
      value={dock.field === 'weightKg' ? (isAssisted(dockEx) && dockRow.weightKg !== undefined ? Math.abs(dockRow.weightKg) : dockRow.weightKg) : dock.field === 'seconds' ? dockRow.seconds : dockRow.reps}
      decimals={dock.field === 'weightKg' ? 2 : 0}
      onChange={(v) => api.changeValue(dock.field === 'weightKg' && isAssisted(dockEx) && v !== undefined ? -v : v)}
      onStep={api.stepDock}
      onSelected={api.setSelected}
      onNext={api.goNext}
      last={!nextField(dock)}
      overLock={overLock}
      onClose={() => api.closeDockIfCurrent(dockEpoch)}
      onClosing={api.onDockClosing}
      onHeight={api.onDockHeight}
      stepHints={dockStepHints}
      // The plates would stand in front of the number you type on a small phone.
      plate={overLock ? undefined : dockPlates?.[dockIndex]}
      loading={!overLock && hasMachineSetup(exerciseOf(dockEx)) ? { exerciseId: dockEx.exerciseId, oneTotal: isOneTotal(currentSetup(strength.profile, dockEx.exerciseId)), perSide: writesPerSide(strength.profile, dockEx.exerciseId), held: loadingHeld(strength.profile, dockEx.exerciseId, ticked), onChange: (oneTotal) => onLoading(dockEx.exerciseId, oneTotal) } : undefined}
      plateOn={platesOn}
      onTogglePlates={() => api.setPlatesOn((v) => !v)}
    />
  );
}
