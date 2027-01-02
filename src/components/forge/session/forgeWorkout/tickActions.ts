// Ticking a set and what follows from it: the rest, the next set, the questions, and the weights Forge changes or
// proposes for the sets that are still open.

import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { activeRow, exerciseComplete, makeSnap, takeTarget, type RowRef, restBeforeNewExercise, type FieldRef } from '../../../../engine/forge/session/forgeInput';
import { exerciseOf, type WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import { restRuleOf } from '../../../../engine/forge/session/forgeWorkout/workoutRest';
import { tickAllRows, tickRow } from '../../../../engine/forge/session/forgeWorkout/tickRow';
import { profileFor } from '../../../../engine/forge/program/strengthWeights';
import type { SetBand } from '../../../../models/sessionMeasures';
import { haptics } from '../../../../utils/haptics';
import { reducedMotion } from '../../../../utils/motion';
import { primeAudio } from '../../../../utils/sound';
import { asksReserve, undoRaise, type ReckonContext } from '../../../../engine/forge/session/forgeReckon';
import { applyHeavier, settleAfterRir, settleAfterTick, suggestHeavier, undoRaised, type Raised } from '../../../../engine/forge/session/forgeHeavier';
import { applyLighter, suggestLighter, suggestOwnWeights, tooHeavy, type AdjustContext } from '../../../../engine/forge/session/forgeAdjust';
import { appendEvents, noFitEvent, underRangeEvent, type ForgeCause } from '../../../../engine/forge/session/forgeLog/forgeLogEvents';
import type { ForgeEvent } from '../../../../models/forgeLog';
import { makeId } from '../../../../utils/id';
import { type Rest, clock } from '../forgeWorkoutHelpers';
import type { useLearnedWeights } from '../../exercises/useLearnedWeights';
import { ownWeightsTickedAll, weightLearnedAtTick } from '../../../../engine/forge/exercises/learnedWeights';
import { asksClean, withBand, withClean } from '../../../../engine/forge/program/forgeLadder';
import { supersetTurn } from '../../../../engine/forge/session/superset';
import { restNameAfter } from '../useForgePager';
import type { ResolvedStrengthSettings } from '../../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { ForgeHints } from './useForgeHints';

interface TickDeps {
  workout: WorkoutExercise[];
  setWorkout: Dispatch<SetStateAction<WorkoutExercise[]>>;
  activeRef: RowRef | undefined;
  setActiveRef: (ref: RowRef | undefined) => void;
  setFolded: Dispatch<SetStateAction<Record<string, boolean>>>;
  setForgeLog: Dispatch<SetStateAction<ForgeEvent[]>>;
  rest: Rest | undefined;
  setRest: Dispatch<SetStateAction<Rest | undefined>>;
  alerted: MutableRefObject<number | null>;
  dock: FieldRef | null;
  closeDock: () => void;
  baseRef: MutableRefObject<{ key: string; ex: WorkoutExercise } | null>;
  hints: ForgeHints;
  learned: ReturnType<typeof useLearnedWeights>;
  strength: ResolvedStrengthSettings;
  bodyKg: number | undefined;
  reckonCtx: ReckonContext;
  adjustCtx: AdjustContext;
  readOnly: boolean;
  cleanOn: boolean;
  begin: () => number;
  markCause: (why: ForgeCause) => void;
  setExercise: (slot: string, update: (ex: WorkoutExercise) => WorkoutExercise) => void;
  later: (fn: () => void, ms: number) => void;
  pageToOpen: (list: WorkoutExercise[], delay: number) => void;
  scrollToRow: (rowId: string) => void;
  goToRow: (list: WorkoutExercise[], at: RowRef) => void;
}

export function tickActions({ workout, setWorkout, activeRef, setActiveRef, setFolded, setForgeLog, rest, setRest, alerted, dock, closeDock, baseRef, hints, learned, strength, bodyKg, reckonCtx, adjustCtx, readOnly, cleanOn, begin, markCause, setExercise, later, pageToOpen, scrollToRow, goToRow }: TickDeps) {
  const { quickRir, setQuickRir, waiting, leftFrom, cleanAsk, setCleanAsk, lighter, setLighter, heavier, setHeavier, raised, setRaised, raiseOff, setRaiseOff, setFellBack, setWhyOpen, setNoFit, setHeavyTip, clearHints } = hints;

  // Looks again after every ticked set and after a chosen RIR; another tap replaces the old proposal.
  function proposeHeavier(ex: WorkoutExercise | undefined, slot: string, rowId: string) {
    const on = !!ex && !ex.hold && strength.enabled && strength.heavierMode === 'vragen' && !readOnly && !!ex.rows.find((r) => r.id === rowId)?.done;
    const up = on ? suggestHeavier(ex, rowId, adjustCtx) : undefined;
    setHeavier((l) => {
      if (!up && !(slot in l)) return l;
      const { [slot]: _old, ...others } = l;
      void _old;
      return up ? { ...others, [slot]: up } : others;
    });
  }

  // Whether Forge may make sets of this exercise heavier itself: not when only reading, and not after an undo or a
  // failed heavier set in this training.
  const selfRaise = (slot: string) => strength.enabled && strength.heavierMode === 'zelf' && !readOnly && !raiseOff[slot];
  // Sets that are already in progress and must stay: the one whose field is open, and after the rest the one that is
  // next.
  function busyRows(slot: string, afterRest: boolean): string[] {
    const out: string[] = [];
    if (dock?.slot === slot) out.push(dock.rowId);
    // Only when a rest clock ran and is over. Without one Forge cannot know whether you are already lifting, so the
    // next set does not count as in progress.
    if (afterRest && rest && rest.endsAt <= clock() && activeRef?.slot === slot) out.push(activeRef.rowId);
    return out;
  }
  const dropSlot = <T,>(l: Record<string, T>, slot: string) => (slot in l ? Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)) : l);

  // An exercise is done: it folds and the screen goes to the next one.
  function moveOn(list: WorkoutExercise[], slot: string, next: RowRef | undefined) {
    const calm = reducedMotion();
    pageToOpen(list, calm ? 0 : 700);
    later(() => {
      setFolded((f) => ({ ...f, [slot]: true }));
      if (next) later(() => scrollToRow(next.rowId), calm ? 0 : 320);
    }, calm ? 0 : 380);
  }

  // Ticking elsewhere drops the question of the exercise that waited for it, so that one folds after all.
  function stopWaiting(slot: string): boolean {
    const held = waiting.current;
    waiting.current = null;
    if (!held || held === slot) return false;
    setFolded((f) => ({ ...f, [held]: true }));
    return true;
  }

  function tick(slot: string, rowId: string) {
    if (!readOnly) begin();
    haptics.tap();
    primeAudio();
    baseRef.current = null;
    const leftQuestion = stopWaiting(slot);
    const raw = tickRow(workout, slot, rowId, Date.now(), restRuleOf(strength));
    // The order after a tick is fixed in `settleAfterTick`: when a heavier set failed, the rest goes back and Forge
    // reckons no further. A hold has no weight, so Forge does not reckon there.
    const tickedRaw = raw.workout.find((e) => e.slot === slot)!;
    const settled = settleAfterTick(tickedRaw, rowId, { reckon: reckonCtx, adjust: adjustCtx, raised: raised[slot], self: selfRaise(slot), busy: busyRows(slot, false) });
    // Not 'bijgestuurd', because that says "je koos Zwaarder": Forge did it itself after this set.
    if (settled.fellText !== undefined || settled.raisedNow || settled.reckoned) markCause({ kind: 'meegerekend', via: { slot, rowId } });
    if (settled.raisedChanged) setRaised((l) => (settled.raised ? { ...l, [slot]: settled.raised } : dropSlot(l, slot)));
    if (settled.fellText !== undefined) {
      setRaiseOff((o) => ({ ...o, [slot]: true }));
      setFellBack((f) => ({ ...f, [slot]: settled.fellText! }));
    } else if (settled.raisedNow) setFellBack((f) => dropSlot(f, slot));
    const self = { fell: settled.fellText !== undefined };
    const result = { ...raw, workout: raw.workout.map((e) => (e.slot === slot ? settled.exercise : e)) };
    setWorkout(result.workout);
    // At most one quick question after a tick; another tap takes it away.
    const askEx = result.workout.find((e) => e.slot === slot);
    const asksRir = strength.quickRir && !readOnly && !!askEx && !askEx.hold && asksReserve(askEx, rowId, strength.enabled && strength.assumedCounts, strength.quickRirMode === 'vaker' ? 'vaker' : 'twijfel', strength.enabled && strength.leftCounts);
    const asksNeat = cleanOn && !readOnly && !!askEx && asksClean(askEx, rowId, exerciseOf(askEx));
    setQuickRir(asksRir ? { slot, rowId } : null);
    setCleanAsk(asksNeat ? { slot, rowId } : null);
    // The focus moves on to the next open set. When the exercise is done it folds, and the screen goes to the next
    // one, but not before a question about this set is answered.
    const ticked = result.workout.find((e) => e.slot === slot)?.rows.find((r) => r.id === rowId)?.done;
    // After a set that was too heavy Forge proposes a lighter weight; another tap takes an old proposal away.
    const tickedEx = result.workout.find((e) => e.slot === slot);
    const live = !!ticked && !!tickedEx && !tickedEx.hold && strength.enabled && strength.adjustLive && !readOnly;
    // When Forge already adjusted the next set itself, there is no second question for lighter.
    const reckonedHere = settled.reckoned;
    // Nor when Forge just put the rest back after a failed heavier set.
    const proposal = live && !reckonedHere && !self.fell ? suggestLighter(tickedEx, rowId, adjustCtx) : undefined;
    // When no weight fits at all, Forge asks for the weights of the machine.
    const fit = live && !proposal ? suggestOwnWeights(tickedEx, rowId, adjustCtx) : undefined;
    setLighter((l) => {
      if (!proposal && !(slot in l)) return l;
      const { [slot]: _old, ...others } = l;
      void _old;
      return proposal ? { ...others, [slot]: proposal } : others;
    });
    proposeHeavier(tickedEx, slot, rowId);
    setHeavyTip((l) => (slot in l ? Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)) : l));
    // A ticked set on a stack machine: its weight can become a stop, silently.
    if (ticked && tickedEx) {
      const doneRow = tickedEx.rows.find((r) => r.id === rowId);
      learned.onTick(tickedEx, weightLearnedAtTick(doneRow, strength.stackWeights));
    }
    // Into the course: a set below the range, and a set no weight of the machine fits.
    if (ticked && tickedEx && !readOnly) {
      const tickedRow = tickedEx.rows.find((r) => r.id === rowId);
      const at = Date.now();
      const found: ForgeEvent[] = [];
      if (tickedRow && tooHeavy(tickedRow)) found.push(underRangeEvent(tickedEx, tickedRow, at, makeId('fe')));
      const nf = fit ? noFitEvent(tickedEx, fit, at, makeId('fe')) : undefined;
      if (nf) found.push(nf);
      if (found.length > 0) setForgeLog((l) => appendEvents(l, found));
    }
    setNoFit((l) => {
      if (!fit && !(slot in l)) return l;
      const { [slot]: _old, ...others } = l;
      void _old;
      return fit ? { ...others, [slot]: fit } : others;
    });
    if (ticked) {
      const next = activeRow(result.workout, { slot, rowId });
      setActiveRef(next);
      const after = result.workout.find((e) => e.slot === slot);
      const calm = reducedMotion();
      if (supersetTurn(result.workout, after) && next && next.slot !== slot) {
        if (dock?.slot === slot) closeDock();
        if (after && exerciseComplete(after)) later(() => setFolded((f) => ({ ...f, [slot]: true })), calm ? 0 : 380);
        // A question about this set comes first; the answer goes on to the other exercise.
        if (!asksRir && !asksNeat) later(() => goToRow(result.workout, next), calm ? 0 : 700);
      } else if (after && exerciseComplete(after)) {
        if (dock?.slot === slot) closeDock();
        if (asksRir || asksNeat) waiting.current = slot;
        else moveOn(result.workout, slot, next);
      } else if (next) {
        // A tick above the lock after a question left open: the page behind is still at that exercise.
        later(() => (leftQuestion ? goToRow(result.workout, next) : scrollToRow(next.rowId)), 140);
      }
    } else {
      setActiveRef({ slot, rowId });
    }
    if (result.straightOn) setRest(undefined);
    if (result.restSec && strength.restAuto) {
      const ex = workout.find((e) => e.slot === slot);
      alerted.current = null;
      setRest({ endsAt: clock() + result.restSec * 1000, total: result.restSec, name: restNameAfter(result.workout, slot, ex?.name ?? ''), nextExercise: restBeforeNewExercise(result.workout, slot) });
    }
  }

  function tickAll(slot: string) {
    if (!readOnly) begin();
    haptics.tap();
    primeAudio();
    baseRef.current = null;
    stopWaiting(slot);
    clearHints(slot);
    setQuickRir(null);
    setCleanAsk(null);
    const result = tickAllRows(workout, slot, Date.now(), restRuleOf(strength));
    setWorkout(result.workout);
    {
      const before = workout.find((e) => e.slot === slot);
      const after = result.workout.find((e) => e.slot === slot);
      const weights = ownWeightsTickedAll(before, after);
      if (after) for (const w of weights) learned.onTick(after, w);
    }
    const after = result.workout.find((e) => e.slot === slot);
    if (after && exerciseComplete(after)) {
      if (dock?.slot === slot) closeDock();
      const turn = supersetTurn(result.workout, after);
      const next = turn ? { slot: turn.slot, rowId: turn.row.id } : activeRow(result.workout);
      setActiveRef(next);
      const calm = reducedMotion();
      if (turn && next) later(() => goToRow(result.workout, next), calm ? 0 : 700);
      else pageToOpen(result.workout, calm ? 0 : 700);
      later(() => {
        setFolded((f) => ({ ...f, [slot]: true }));
        if (next && !turn) later(() => scrollToRow(next.rowId), calm ? 0 : 320);
      }, calm ? 0 : 380);
    }
    if (result.restSec && strength.restAuto) {
      const ex = workout.find((e) => e.slot === slot);
      alerted.current = null;
      setRest({ endsAt: clock() + result.restSec * 1000, total: result.restSec, name: restNameAfter(result.workout, slot, ex?.name ?? ''), nextExercise: restBeforeNewExercise(result.workout, slot) });
    }
  }

  // After the last answer about a set: on from a finished exercise, and in a superset to the one whose turn it is.
  function onAfterAnswer(slot: string, otherOpen: boolean, list: WorkoutExercise[]) {
    if (otherOpen) return;
    const held = waiting.current === slot;
    if (held) waiting.current = null;
    const done = list.find((e) => e.slot === slot);
    if (held && done && exerciseComplete(done)) return moveOn(list, slot, activeRef);
    const turn = supersetTurn(workout, workout.find((e) => e.slot === slot));
    if (!turn || turn.slot === slot) return;
    later(() => goToRow(workout, { slot: turn.slot, rowId: turn.row.id }), reducedMotion() ? 0 : 200);
  }

  function take(slot: string, rowId: string) {
    haptics.tap();
    markCause({ kind: 'eigen', edited: { slot, rowId } });
    setExercise(slot, (e) => takeTarget(e, rowId));
    setActiveRef({ slot, rowId });
  }

  // "Lichter": only in sets that are still open and untouched.
  function takeLighter(slot: string) {
    const adj = lighter[slot];
    haptics.tap();
    if (adj) {
      markCause({ kind: 'bijgestuurd' });
      setExercise(slot, (e) => applyLighter(e, adj));
    }
    setLighter((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)));
  }

  // "Zwaarder": only in sets that are still open and untouched.
  function takeHeavier(slot: string) {
    const h = heavier[slot];
    haptics.tap();
    if (h) {
      markCause({ kind: 'bijgestuurd' });
      setExercise(slot, (e) => applyHeavier(e, h));
    }
    setHeavier((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)));
  }

  // Puts back everything Forge made heavier itself, in open sets you did not touch. After that Forge no longer does
  // so in this exercise during this training.
  function undoHeavier(slot: string) {
    const r = raised[slot];
    haptics.tap();
    if (r) {
      markCause({ kind: 'eigen' });
      setExercise(slot, (e) => undoRaised(e, r));
    }
    setRaised((l) => dropSlot(l, slot));
    setRaiseOff((o) => ({ ...o, [slot]: true }));
    setWhyOpen((w) => (w === slot ? null : w));
  }

  // Undoes the step up Forge made after the top of the range.
  function takeBack(slot: string) {
    haptics.tap();
    markCause({ kind: 'eigen' });
    setExercise(slot, (e) => undoRaise(e, makeSnap(exerciseOf(e), profileFor(strength.profile, e.dumbbellTotal), bodyKg, e.rows.find((r) => r.kind === 'work')?.weightKg, e.dumbbellTotal)));
  }

  // The RIR is now yours and no longer assumed, and Forge reckons again with that set.
  function chooseQuickRir(slot: string, rowId: string, rir: number) {
    const ex = workout.find((e) => e.slot === slot);
    if (ex) settleLeft(ex, rowId, rir, raised[slot]);
    else setQuickRir(null);
  }

  // On the lock screen the question stays, so an answer can change. Another answer reckons from before the first one,
  // or the steps would add up; not when you changed something in the exercise since, because that stays yours.
  function answerLeft(slot: string, rowId: string, rir: number) {
    const ex = workout.find((e) => e.slot === slot);
    if (!ex) return;
    const first = leftFrom.current?.rowId === rowId && leftFrom.current.after === ex ? leftFrom.current : { before: ex, raised: raised[slot] };
    leftFrom.current = { rowId, before: first.before, raised: first.raised, after: settleLeft(first.before, rowId, rir, first.raised) };
  }

  function settleLeft(ex: WorkoutExercise, rowId: string, rir: number, from: Raised | undefined): WorkoutExercise {
    const slot = ex.slot;
    setQuickRir(null);
    haptics.tap();
    // The order is fixed in `settleAfterRir`: after a failed heavier set Forge does not reckon again; else first a
    // step on the assumed RIR goes back, and then it reckons. When the rest is over, the set that is next stays.
    const settled = settleAfterRir(ex, rowId, rir, { reckon: reckonCtx, adjust: adjustCtx, raised: from, self: selfRaise(slot), busy: busyRows(slot, true) });
    markCause(settled.reckoned || settled.raisedNow || settled.undone ? { kind: 'meegerekend', via: { slot, rowId } } : { kind: 'eigen', edited: { slot, rowId } });
    const steps = settled.raisedChanged ? settled.raised : from;
    if (steps !== raised[slot]) setRaised((l) => (steps ? { ...l, [slot]: steps } : dropSlot(l, slot)));
    setExercise(slot, () => settled.exercise);
    const after = settled.exercise;
    proposeHeavier(after, slot, rowId);
    onAfterAnswer(slot, cleanAsk?.slot === slot, workout.map((e) => (e.slot === slot ? after : e)));
    return after;
  }

  // Changes only the row; the log comes with "Afronden".
  function chooseClean(slot: string, rowId: string, clean: boolean | undefined) {
    setCleanAsk(null);
    haptics.tap();
    setExercise(slot, (e) => withClean(e, rowId, clean));
    if (cleanAsk?.slot === slot) onAfterAnswer(slot, quickRir?.slot === slot, workout);
  }

  // The band for the open sets of this exercise; a done set keeps its band.
  function chooseBand(slot: string, band: SetBand | null) {
    if (!readOnly) begin();
    setCleanAsk((c) => (c?.slot === slot ? null : c));
    setExercise(slot, (e) => withBand(e, band));
  }

  return { tick, tickAll, take, takeLighter, takeHeavier, undoHeavier, takeBack, chooseQuickRir, answerLeft, chooseClean, chooseBand };
}
