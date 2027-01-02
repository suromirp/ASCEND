// Writes the draft and the pointer of a session: shortly after a change and not at every key, and always when you
// leave the screen or the app goes to the background.

import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import type { ForgeEvent } from '../../../models/forgeLog';
import type { Pause } from '../../../engine/forge/session/forgeSession';
import type { SessionVariant } from '../../../models/training';
import { clearSessionPointer, notifySession, readPointer, registerForgeOpen, saveSessionDraft } from '../../../utils/forgeSessionStore';
import { clearDraft } from '../../../utils/loggerDraft';
import { DRAFT_VERSION, draftExtraField, type WorkoutDraft } from './forgeDraft';
import type { Rest } from './forgeWorkoutHelpers';
import type { ShortVersion } from '../../../engine/forge/session/shortPlan';
import type { StepSwaps } from '../../../engine/goals/stepSwaps';
import type { ExerciseSwaps } from '../../../engine/forge/session/exerciseSwaps';
import type { AddedExercises } from '../../../engine/forge/session/addedExercises';

interface DraftInput {
  key: string;
  template: { id: string; name: string };
  plannedSessionId?: string;
  scheduledDate?: string;
  variant: SessionVariant;
  readOnly: boolean;
  startedAt: number | null;
  pauses: Pause[];
  lastAction: MutableRefObject<number>;
  workout: WorkoutExercise[];
  easeOn: boolean;
  rest: Rest | undefined;
  // Only stored when it is last time; the plan is the default.
  column: 'target' | 'previous';
  forgeLog: ForgeEvent[];
  seenAt: number;
  // The ladder steps the session opened with.
  stepSwaps: StepSwaps | undefined;
  exerciseSwaps: ExerciseSwaps | undefined;
  // The accepted additions the session opened with.
  added: AddedExercises | undefined;
  calAccepted: boolean;
  extra: readonly string[];
  short: ShortVersion | undefined;
  // The order the session opened with.
  order: readonly string[] | undefined;
}

export function useForgeDraft({ key, template, plannedSessionId, scheduledDate, variant, readOnly, startedAt, pauses, lastAction, workout, easeOn, rest, column, forgeLog, seenAt, stepSwaps, exerciseSwaps, added, calAccepted, extra, short, order }: DraftInput) {
  const pendingDraft = useRef<WorkoutDraft | null>(null);
  // Whether this session wrote before, or already ran when it opened. Then it no longer writes without its own
  // pointer.
  const wrote = useRef(readPointer()?.key === key);
  const draftTimer = useRef<number | undefined>(undefined);
  const flushDraft = useCallback(() => {
    window.clearTimeout(draftTimer.current);
    draftTimer.current = undefined;
    if (pendingDraft.current) {
      // The flag follows the outcome of the write, never the attempt. The pill finds the training back through the
      // pointer.
      wrote.current = saveSessionDraft({ key, templateId: template.id, name: template.name, ...(plannedSessionId ? { plannedSessionId } : {}), ...(scheduledDate ? { scheduledDate } : {}), variant }, pendingDraft.current, wrote.current);
    }
    pendingDraft.current = null;
  }, [key, template.id, template.name, plannedSessionId, scheduledDate, variant]);
  const dropDraft = useCallback(() => {
    window.clearTimeout(draftTimer.current);
    draftTimer.current = undefined;
    pendingDraft.current = null;
    clearDraft(key, 'local');
    clearSessionPointer(key);
    notifySession();
  }, [key]);
  useEffect(() => {
    if (readOnly || startedAt === null) return;
    pendingDraft.current = { v: DRAFT_VERSION, savedAt: Date.now(), startedAt, pauses, lastActionAt: lastAction.current, exercises: workout, eased: easeOn, ...(rest ? { rest } : {}), ...(column === 'previous' ? { column } : {}), ...(forgeLog.length > 0 ? { log: forgeLog } : {}), seen: seenAt, stepSwaps: stepSwaps ?? null, exerciseSwaps: exerciseSwaps ?? null, added: added ?? null, ...(calAccepted ? { calAccepted } : {}), ...draftExtraField(extra), ...(short ? { short } : {}), ...(order ? { order: [...order] } : {}) };
    if (draftTimer.current === undefined) draftTimer.current = window.setTimeout(flushDraft, 300);
  }, [readOnly, startedAt, pauses, lastAction, workout, easeOn, rest, column, forgeLog, seenAt, stepSwaps, exerciseSwaps, added, calAccepted, extra, short, order, flushDraft]);
  // While this screen is open the pill is not there.
  useEffect(() => {
    if (readOnly) return;
    return registerForgeOpen();
  }, [readOnly]);
  useEffect(() => {
    window.addEventListener('pagehide', flushDraft);
    document.addEventListener('visibilitychange', flushDraft);
    return () => {
      window.removeEventListener('pagehide', flushDraft);
      document.removeEventListener('visibilitychange', flushDraft);
      flushDraft();
    };
  }, [flushDraft]);
  return { dropDraft };
}
