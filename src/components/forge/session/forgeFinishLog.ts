// Builds the log that "Afronden" makes. Storing is for `logSession`, and an existing log is never written over.

import { hardestLegRir, lastWorkMomentOn, toStrengthData, workMoments } from '../../../engine/forge/session/forgeWorkout/workoutLog';
import { leftOutOf } from '../../../engine/forge/session/leftOutFacts';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { sittingStart } from '../../../engine/history/trainingDay';
import { finishCompletedAt } from '../../../engine/forge/session/forgeSession';
import { toISODate } from '../../../utils/dates';
import { templateSport } from '../../../engine/history/sports';
import type { ForgeEvent } from '../../../models/forgeLog';
import type { SessionTemplate, SessionVariant } from '../../../models/training';
import type { LogSessionInput } from '../../../state/AppDataContext';
import type { FinishExtra } from './FinishSheet';
import { failedNote, STILL_WAITED_NOTE, STILL_WAITING_NOTE, type EarlierSaveOutcome } from '../../../state/logSave';

export function forgeLogInput({ template, variant, extra, workout, readOnly, plannedSessionId, plannedStill, gymProfileId, forgeLog, now = Date.now() }: {
  template: SessionTemplate;
  variant: SessionVariant;
  extra: FinishExtra;
  workout: WorkoutExercise[];
  readOnly: boolean;
  plannedSessionId?: string;
  // Whether the planned session still exists; else this is a loose training.
  plannedStill: boolean;
  gymProfileId: string;
  forgeLog: ForgeEvent[];
  // Only for tests: the moment of saving.
  now?: number;
}): LogSessionInput {
  const dayOf = (ms: number) => toISODate(new Date(ms));
  const strengthData = readOnly ? undefined : toStrengthData(workout);
  const leftOut = readOnly ? [] : leftOutOf(workout);
  const firstWorkAt = readOnly ? undefined : sittingStart(workMoments(workout));
  const rir = readOnly ? undefined : hardestLegRir(workout);
  return {
    plannedSessionId: plannedStill ? plannedSessionId : undefined,
    completedDate: extra.doneOn,
    // The time belongs to the chosen day: an earlier day gets your last set on that day, never now.
    completedAt: finishCompletedAt({ doneOn: extra.doneOn, today: toISODate(new Date(now)), now, lastWorkAt: lastWorkMomentOn(workout, extra.doneOn, dayOf), ...(firstWorkAt !== undefined ? { firstWorkAt } : {}), dayOf }),
    templateId: template.id,
    type: template.type,
    sport: templateSport(template),
    variant,
    durationMinutes: extra.minutes,
    rpe: extra.rpe,
    notes: extra.notes || undefined,
    subjectiveFeel: extra.feel,
    painAreas: extra.pain.length > 0 ? extra.pain.map((p) => p.area) : undefined,
    painReports: extra.pain.length > 0 ? extra.pain : undefined,
    strengthData,
    ...(rir !== undefined ? { strengthRir: rir } : {}),
    ...(strengthData && strengthData.length > 0 ? { gymProfileId } : {}),
    ...(!readOnly && forgeLog.length > 0 ? { forgeLog } : {}),
    ...(leftOut.length > 0 ? { leftOut } : {}),
  };
}

/** What the sheet says when there is no new log (yet). Only a failure is amber (`warn`). */
export interface ForgeFinishNote { text: string; warn: boolean }

/**
 * `stillRunning`: an earlier attempt is still running and saving is off. `waited`: that attempt gave no answer within
 * the limit.
 */
export type ForgeFinishNoteKind = 'already' | 'slow' | 'failed' | 'stillRunning' | 'waited';

export function forgeFinishNote(kind: ForgeFinishNoteKind): ForgeFinishNote {
  if (kind === 'already') return { text: 'Deze training staat al in je logboek. Er is niets dubbel opgeslagen.', warn: false };
  if (kind === 'slow') return { text: 'Opslaan duurt langer dan verwacht. Je sets blijven bewaard. Probeer het zo nog eens.', warn: false };
  if (kind === 'stillRunning') return { text: STILL_WAITING_NOTE, warn: false };
  if (kind === 'waited') return { text: STILL_WAITED_NOTE, warn: false };
  return { text: failedNote('Opslaan lukte niet. Je sets blijven bewaard. Probeer het zo nog eens.'), warn: true };
}

/**
 * How the earlier attempt ended: the log is there, there is nothing (try again), or it still runs after the limit.
 */
export function forgeAfterEarlier(outcome: EarlierSaveOutcome): ForgeFinishNoteKind {
  return outcome === 'stored' ? 'already' : outcome === 'free' ? 'failed' : 'waited';
}

/** One way out while a save runs. */
export function forgeExitLabel(kind: ForgeFinishNoteKind | undefined): 'Sluiten' | 'Annuleren' {
  return kind === 'slow' || kind === 'stillRunning' || kind === 'waited' ? 'Sluiten' : 'Annuleren';
}

/**
 * Waits for the earlier attempt and shows the outcome when the sheet is still there. `busy` always goes off again,
 * also when the sheet went away or waiting throws, so that a next tap does not stay silent. True when the sentence
 * was shown.
 */
export async function waitThenShow({ busy, away, wait, show }: { busy: { current: boolean }; away: { current: boolean }; wait: () => Promise<EarlierSaveOutcome>; show: (kind: ForgeFinishNoteKind) => void }): Promise<boolean> {
  try {
    const after = await wait();
    if (away.current) return false;
    show(forgeAfterEarlier(after));
    return true;
  } finally {
    busy.current = false;
  }
}
