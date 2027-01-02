// The short version in the running training (`engine/forge/session/shortVersion.ts`): what the sheet starts from, and
// putting your choice in the training.

import type { Dispatch, SetStateAction } from 'react';
import { freshWithSwaps } from '../../../../engine/forge/exercises/gymSwitch';
import { activeRow, type RowRef } from '../../../../engine/forge/session/forgeInput';
import type { ForgeCause } from '../../../../engine/forge/session/forgeLog/forgeLogEvents';
import type { PlanContext } from '../../../../engine/forge/session/forgeWorkout/planState';
import type { WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import { planWithExtras } from '../../../../engine/forge/session/sessionExtras';
import { setsNow, shortInput, shortVersionOf, withAway, withShortVersion } from '../../../../engine/forge/session/shortPlan';
import { ownMinutesPerSet, viewShort, type ShortChoice, type ShortInput, type ShortSets } from '../../../../engine/forge/session/shortVersion';
import { pairsOf, type SupersetPair } from '../../../../engine/forge/session/superset';
import type { ForgeEvent } from '../../../../models/forgeLog';
import type { AppData } from '../../../../state/appDataTypes';
import { haptics } from '../../../../utils/haptics';
import type { Rest } from '../forgeWorkoutHelpers';
import type { SessionContent } from './useSessionContent';
import type { WorkoutPlan } from './useWorkoutPlan';

interface ShortDeps {
  session: SessionContent;
  planned: WorkoutPlan;
  workout: WorkoutExercise[];
  setWorkout: Dispatch<SetStateAction<WorkoutExercise[]>>;
  sessionLogs: AppData['sessionLogs'];
  forgeLog: ForgeEvent[];
  begin: () => number;
  markCause: (why: ForgeCause) => void;
  setActiveRef: (ref: RowRef | undefined) => void;
  setRest: Dispatch<SetStateAction<Rest | undefined>>;
  later: (fn: () => void, ms: number) => void;
  goToRow: (list: WorkoutExercise[], at: RowRef) => void;
}

export function shortActions({ session, planned, workout, setWorkout, sessionLogs, forgeLog, begin, markCause, setActiveRef, setRest, later, goToRow }: ShortDeps) {
  const { slots, sessionExtras, short, setShort } = session;
  // With what an earlier short version took out, so that nothing you typed is lost.
  const before = withAway(workout, short?.away);
  const removed = forgeLog.filter((e) => e.kind === 'weggehaald').map((e) => e.rowId);
  const planOf = (sets: ShortSets | undefined, pairs: readonly SupersetPair[]) => {
    const { short: _now, ...rest } = planned.ctx;
    void _now;
    const ctx: PlanContext = sets ? { ...rest, short: sets } : rest;
    return freshWithSwaps(before, planWithExtras(slots, sessionExtras, ctx, pairs), planned.sessionSlots, ctx);
  };

  /** Read when the sheet opens. */
  const startShort = (): { input: ShortInput; now: ShortSets; names: ReadonlyMap<string, Pick<WorkoutExercise, 'name' | 'exerciseId'>> } => {
    const whole = planOf(undefined, pairsOf(workout));
    const input = shortInput(whole, workout, ownMinutesPerSet(sessionLogs), short, removed);
    return { input, now: setsNow(input, workout), names: new Map([...whole, ...before].map((e) => [e.slot, { name: e.name, exerciseId: e.exerciseId }])) };
  };

  const takeShort = (input: ShortInput, choice: ShortChoice, sets: ShortSets) => {
    const next = shortVersionOf(input, choice, sets, viewShort(input, sets, choice));
    // The whole training, as it already was.
    if (!next && !short) return;
    haptics.tap();
    begin();
    markCause({ kind: 'negeer' });
    const pairs = [...input.own, ...(next?.made ?? [])];
    const { workout: list, away } = withShortVersion(before, planOf(next?.sets, pairs), next, pairs, removed);
    setShort(next && away.length > 0 ? { ...next, away } : next);
    setWorkout(list);
    const at = activeRow(list);
    setActiveRef(at);
    const name = list.find((e) => e.slot === at?.slot)?.name;
    setRest((r) => (r && name && !list.some((e) => e.name === r.name) ? { ...r, name, nextExercise: false } : r));
    if (at) later(() => goToRow(list, at), 50);
  };
  return { startShort, takeShort };
}
