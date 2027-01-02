// The questions and proposals under an exercise, per slot. Only in this screen, never stored.

import { useRef, useState } from 'react';
import type { WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import type { Heavier, Raised } from '../../../../engine/forge/session/forgeHeavier';
import type { Adjustment, NoFit } from '../../../../engine/forge/session/forgeAdjust';

export function useForgeHints() {
  // "Hoeveel over?" under the set you just ticked (`asksReserve` decides when).
  const [quickRir, setQuickRir] = useState<{ slot: string; rowId: string } | null>(null);
  // A finished exercise that stays in view until its last question is answered.
  const waiting = useRef<string | null>(null);
  // The exercise before and after your answer on the lock screen, where the answer may still change.
  const leftFrom = useRef<{ rowId: string; before: WorkoutExercise; raised: Raised | undefined; after: WorkoutExercise } | undefined>(undefined);
  // "Ging het netjes?" under the work set on a ladder step you just ticked; the next action in the exercise takes it
  // away.
  const [cleanAsk, setCleanAsk] = useState<{ slot: string; rowId: string } | null>(null);
  // Exercises where you left the proposal to store the machine in pounds, for this training.
  const [poundKept, setPoundKept] = useState<Record<string, true>>({});
  // The proposal "Lichter" per exercise, after a set that was too heavy.
  const [lighter, setLighter] = useState<Record<string, Adjustment>>({});
  // The proposal "Zwaarder" per exercise, after a set that went better than asked.
  const [heavier, setHeavier] = useState<Record<string, Heavier>>({});
  // What Forge made heavier itself per exercise; the exercises where it must not do so again (after an undo or a
  // heavier set that failed); the short notice after going back; and the exercise whose reason is open. Only in this
  // screen, never stored.
  const [raised, setRaised] = useState<Record<string, Raised>>({});
  const [raiseOff, setRaiseOff] = useState<Record<string, true>>({});
  const [fellBack, setFellBack] = useState<Record<string, string>>({});
  const [whyOpen, setWhyOpen] = useState<string | null>(null);
  // No weight of this machine fits: the line that asks for its weights, per exercise.
  const [noFit, setNoFit] = useState<Record<string, NoFit>>({});
  // A quiet tip when nothing fits even after filling in the weights.
  const [heavyTip, setHeavyTip] = useState<Record<string, { text: string; rowId?: string; weightKg?: number }>>({});

  // Clears the proposals and the quiet tip of one exercise, when all is ticked and after a swap.
  function clearHints(slot: string) {
    const drop = <T,>(l: Record<string, T>) => (slot in l ? Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot)) : l);
    setLighter(drop);
    setHeavier(drop);
    setRaised(drop);
    setRaiseOff(drop);
    setFellBack(drop);
    setNoFit(drop);
    setHeavyTip(drop);
  }

  return { quickRir, setQuickRir, waiting, leftFrom, cleanAsk, setCleanAsk, poundKept, setPoundKept, lighter, setLighter, heavier, setHeavier, raised, setRaised, raiseOff, setRaiseOff, fellBack, setFellBack, whyOpen, setWhyOpen, noFit, setNoFit, heavyTip, setHeavyTip, clearHints };
}

export type ForgeHints = ReturnType<typeof useForgeHints>;
