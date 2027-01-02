// Changing which exercises the session has: a swap, a ladder step, an extra exercise, and taking one out. Also what
// such a choice stores in the settings.

import type { Dispatch, SetStateAction } from 'react';
import { exerciseById } from '../../../../data/exercises';
import { canSwap, sessionPrescription, withoutAddedSlot, workoutWithoutAdded } from '../../../../engine/forge/session/addedExercises';
import { canPickExtra, extraSlotId, isExtraSlot, planExtra, planWithExtras, stepTarget } from '../../../../engine/forge/session/sessionExtras';
import { isLeftOutSlot } from '../../../../engine/forge/session/forgeSlots';
import { activeRow, type RowRef } from '../../../../engine/forge/session/forgeInput';
import type { ComesBack } from '../../../../engine/forge/session/leftOutFacts';
import { partnerOf, supersetTurn } from '../../../../engine/forge/session/superset';
import { startSuperset, stopSuperset, type PlanInPairs } from '../../../../engine/forge/session/supersetPlan';
import { supersetsFor, withoutSuperset, withSuperset } from '../../../../engine/forge/session/supersetStore';
import { addDays, todayISO } from '../../../../utils/dates';
import { withoutSwap } from '../../../../engine/forge/session/exerciseSwaps';
import { withoutStepSwap } from '../../../../engine/goals/stepSwaps';
import type { WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import { planExercise, type PlanExerciseOptions } from '../../../../engine/forge/session/forgeWorkout/planExercise';
import { planStateBefore } from '../../../../engine/forge/session/forgeWorkout/planState';
import type { SessionTemplate } from '../../../../models/training';
import { haptics } from '../../../../utils/haptics';
import { poundStackProposal } from '../../../../engine/forge/exercises/poundStack';
import { withMachineSetup } from '../../../../engine/forge/exercises/machineWeights';
import { appendEvents, spotterEvents, type ForgeCause } from '../../../../engine/forge/session/forgeLog/forgeLogEvents';
import type { ForgeEvent } from '../../../../models/forgeLog';
import { makeId } from '../../../../utils/id';
import type { useLearnedWeights } from '../../exercises/useLearnedWeights';
import type { ResolvedStrengthSettings } from '../../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { AppData } from '../../../../state/appDataTypes';
import type { SessionContent } from './useSessionContent';
import type { WorkoutPlan } from './useWorkoutPlan';
import type { Rest } from '../forgeWorkoutHelpers';
import type { ForgeHints } from './useForgeHints';

interface ExerciseDeps {
  template: SessionTemplate;
  plannedSessionId: string | undefined;
  leftOut: { back: ReadonlyMap<string, ComesBack>; takeOff: AppData['leftOut']['takeOff'] };
  session: SessionContent;
  planned: WorkoutPlan;
  hints: ForgeHints;
  workout: WorkoutExercise[];
  setWorkout: Dispatch<SetStateAction<WorkoutExercise[]>>;
  setForgeLog: Dispatch<SetStateAction<ForgeEvent[]>>;
  learned: ReturnType<typeof useLearnedWeights>;
  strength: ResolvedStrengthSettings;
  settings: AppData['settings'];
  updateSettings: AppData['updateSettings'];
  readOnly: boolean;
  paged: boolean;
  begin: () => number;
  markCause: (why: ForgeCause) => void;
  setExercise: (slot: string, update: (ex: WorkoutExercise) => WorkoutExercise) => void;
  later: (fn: () => void, ms: number) => void;
  jumpTo: (i: number) => void;
  setActiveRef: (ref: RowRef | undefined) => void;
  setRest: Dispatch<SetStateAction<Rest | undefined>>;
  goToRow: (list: WorkoutExercise[], at: RowRef) => void;
}

export function exerciseActions({ template, plannedSessionId, leftOut, session, planned: plan, hints, workout, setWorkout, setForgeLog, learned, strength, settings, updateSettings, readOnly, paged, begin, markCause, setExercise, later, jumpTo, setActiveRef, setRest, goToRow }: ExerciseDeps) {
  const { sessionExtras, setSessionExtras, setSessionAdded } = session;
  const { ctx, sessionSlots } = plan;
  const planPairs: PlanInPairs = (pairs) => planWithExtras(session.slots, sessionExtras, ctx, pairs);
  const { setPoundKept, setCleanAsk, clearHints } = hints;

  // The same way as a swap, only for this screen. Going to the exercise of the plan is simply going back, without
  // "voor ..." in the head.
  function stepTo(slot: string, exerciseId: string) {
    // With the added exercises, like `canStep`, so that the button also works there.
    const step = stepTarget(sessionSlots, workout, slot, exerciseId);
    if (!step) return;
    haptics.tap();
    setCleanAsk((c) => (c?.slot === slot ? null : c));
    swap(slot, step.to, { ladderStep: true });
  }

  // Only after a tap on "Opslaan".
  function savePounds(slot: string) {
    const ex = workout.find((e) => e.slot === slot);
    const p = ex ? poundStackProposal(ex, strength.profile) : undefined;
    setPoundKept((k) => ({ ...k, [slot]: true }));
    if (!ex || !p) return;
    saveStrength(withMachineSetup(settings.strengthModel, ex.exerciseId, { ranges: [p.range] }));
  }

  // `opts.ladderStep`: the swap comes from "Stap lichter" or "Stap zwaarder". Only then a ladder step gets the rows
  // of the step itself; an ordinary swap keeps the prescription of the model.
  function swap(slot: string, exerciseId: string | null, opts: PlanExerciseOptions = {}) {
    const current = workout.find((e) => e.slot === slot);
    // A safety net: with a ticked set there is never a swap, because a swap makes new rows.
    if (!current || !canSwap(sessionSlots, current)) return;
    const prescription = sessionPrescription(sessionSlots, current);
    if (!prescription) return;
    const state = planStateBefore(ctx, workout, slot);
    const to = exerciseId ? exerciseById(exerciseId) : undefined;
    clearHints(slot);
    learned.dismiss(slot);
    setCleanAsk((c) => (c?.slot === slot ? null : c));
    const swapped = planExercise(prescription, ctx, state, to, opts);
    if (!readOnly) {
      const found = spotterEvents([swapped], Date.now(), () => makeId('fe'));
      if (found.length > 0) setForgeLog((l) => appendEvents(l, found));
    }
    setRest((r) => (r?.name === current.name ? { ...r, name: swapped.name } : r));
    setExercise(slot, (e) => (e.superset ? { ...swapped, superset: e.superset } : swapped));
  }

  function saveStrength(next: typeof settings.strengthModel) {
    void updateSettings({ strengthModel: next });
  }

  // The exercise goes from the list for next times. It only leaves this training while no set is ticked, because
  // ticked sets never go away silently.
  function removeAddedExercise(slot: string) {
    saveStrength(withoutAddedSlot(settings.strengthModel, template.id, slot));
    setSessionAdded((a) => withoutAddedSlot({ addedExercises: a }, template.id, slot).addedExercises);
    setWorkout((w) => workoutWithoutAdded(w, slot));
  }

  // Only in this session, planned as the last exercise. The plan does not change; Forge asks about that after
  // "Afronden". Adding is a real action, so the session starts.
  function addExtra(exerciseId: string) {
    if (readOnly || !canPickExtra(exerciseId, workout, sessionExtras)) return;
    const planned = planExtra(exerciseId, ctx, workout);
    if (!planned) return;
    begin();
    setSessionExtras((ids) => [...ids, exerciseId]);
    const found = spotterEvents([planned], Date.now(), () => makeId('fe'));
    if (found.length > 0) setForgeLog((l) => appendEvents(l, found));
    markCause({ kind: 'negeer' });
    setWorkout((w) => [...w, planned]);
    if (paged) later(() => jumpTo(workout.length), 50);
  }

  // Only while none of its sets is ticked.
  function removeExtra(slot: string) {
    const ex = workout.find((e) => e.slot === slot);
    if (!ex || ex.rows.some((r) => r.done)) return;
    setSessionExtras((ids) => ids.filter((id) => extraSlotId(id) !== slot));
    setWorkout((w) => w.filter((e) => e.slot !== slot));
  }

  // An exercise that came back goes off the row of today, so that Week no longer names it either.
  async function removeLeftOut(slot: string) {
    const item = leftOut.back.get(slot)?.item;
    if (!item || !plannedSessionId || workout.find((e) => e.slot === slot)?.rows.some((r) => r.done)) return;
    if (await leftOut.takeOff(plannedSessionId, item).catch(() => false)) setWorkout((w) => w.filter((e) => e.slot !== slot || e.rows.some((r) => r.done)));
  }

  // The other order gives another next exercise, so a rest that runs has to name that one.
  function nameRest(list: WorkoutExercise[], slot: string) {
    const name = list.find((e) => e.slot === slot)?.name;
    if (name) setRest((r) => (r ? { ...r, name, nextExercise: false } : r));
  }

  // For now and, unless one of the two is only there today, for the next times you do this training.
  function startTurns(slot: string, other: string) {
    if (readOnly) return;
    haptics.tap();
    markCause({ kind: 'negeer' });
    const next = startSuperset(workout, [slot, other], planPairs);
    setWorkout(next);
    // Nor when it would break a stored superset with an exercise the short version left out today.
    const breaks = supersetsFor(settings.strengthModel, template.id).some((p) => p.some((s) => s === slot || s === other) && p.some((s) => session.short?.sets[s] === 0));
    if (!breaks && ![slot, other].some((s) => isExtraSlot(s) || isLeftOutSlot(s))) saveStrength(withSuperset(settings.strengthModel, template.id, [slot, other]));
    const turn = supersetTurn(next, next.find((e) => e.slot === slot));
    if (!turn) return;
    setActiveRef({ slot: turn.slot, rowId: turn.row.id });
    nameRest(next, turn.slot);
    later(() => goToRow(next, { slot: turn.slot, rowId: turn.row.id }), 50);
  }

  function goToTurn(slot: string) {
    const turn = supersetTurn(workout, workout.find((e) => e.slot === slot));
    if (!turn) return;
    haptics.tap();
    goToRow(workout, { slot: turn.slot, rowId: turn.row.id });
  }

  function stopTurns(slot: string) {
    if (readOnly) return;
    haptics.tap();
    markCause({ kind: 'negeer' });
    const other = partnerOf(workout, workout.find((e) => e.slot === slot))?.slot;
    const next = stopSuperset(workout, slot, sessionSlots.map((s) => s.id), planPairs);
    setWorkout(next);
    // A superset of the short version is only for today: your stored one stays.
    if (supersetsFor(settings.strengthModel, template.id).some((p) => p.includes(slot) && !!other && p.includes(other))) saveStrength(withoutSuperset(settings.strengthModel, template.id, slot));
    // Stays at the exercise you were looking at, on its next set.
    const row = next.find((e) => e.slot === slot)?.rows.find((r) => r.kind === 'work' && !r.done);
    const at = row ? { slot, rowId: row.id } : activeRow(next);
    setActiveRef(at);
    if (at) nameRest(next, at.slot);
    if (at) later(() => goToRow(next, at), 50);
  }

  // The ladder step leaves your plan from the next time you open the training. This session stays as it is.
  function undoStepSwap(slot: string) {
    return updateSettings({ strengthModel: withoutStepSwap(settings.strengthModel, template.id, slot) });
  }

  // From tomorrow, so that the training of today still reads as you did it.
  function undoBlockSwap(slot: string) {
    return updateSettings({ strengthModel: withoutSwap(settings.strengthModel, template.id, slot, addDays(todayISO(), 1)) });
  }

  return { stepTo, savePounds, swap, saveStrength, removeAddedExercise, addExtra, removeExtra, removeLeftOut, undoStepSwap, undoBlockSwap, startTurns, stopTurns, goToTurn };
}
