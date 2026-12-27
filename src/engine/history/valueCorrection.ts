// "Duur en zwaarte wijzigen": the owner corrects the duration and the rating of a training they logged by hand. Both are
// replaced, so that everything that reads them follows, and the first ones stay in `valueCorrection` for the way back,
// as `dayCorrection` does for the day. Decision: 2026-12-27-correct-the-numbers-you-typed.md.

import type { ValueCorrection } from '../../models/sessionMeasures';
import type { SessionLog } from '../../models/training';
import { isHandLog } from '../integrations/activityImport/activityDraft';
import { blockKeyOf } from '../integrations/watchAlign';

/** What the owner can correct. No `rpe` means that no rating was given. */
export interface LogValues {
  durationMinutes: number;
  rpe?: number;
}

/**
 * Only a log made by hand that still stands on those numbers: once the watch or MacroFactor leads, the numbers are
 * theirs until they are put back. A rest day has nothing to correct.
 */
export function canCorrectValues(log: SessionLog): boolean {
  return isHandLog(log) && !log.manualMeasured && (log.type !== 'recovery' || log.durationMinutes > 0);
}

export const valuesOf = (log: SessionLog): LogValues => ({ durationMinutes: log.durationMinutes, ...(log.rpe !== undefined ? { rpe: log.rpe } : {}) });

export const sameValues = (a: LogValues, b: LogValues): boolean => a.durationMinutes === b.durationMinutes && a.rpe === b.rpe;

/** The numbers the log was made with. */
export function firstValues(log: SessionLog): LogValues {
  const c = log.valueCorrection;
  const rpe = c?.wasRpe === undefined ? log.rpe : (c.wasRpe ?? undefined);
  return { durationMinutes: c?.wasDurationMinutes ?? log.durationMinutes, ...(rpe !== undefined ? { rpe } : {}) };
}

// The duration stands on the log and once more in its block of measured numbers.
function withDuration(log: SessionLog, minutes: number, blockMinutes: number): SessionLog {
  const key = blockKeyOf(log);
  const block = log[key];
  return { ...log, durationMinutes: minutes, ...(block?.durationMinutes !== undefined ? { [key]: { ...block, durationMinutes: blockMinutes } } : {}) };
}

function putBack(log: SessionLog, c: ValueCorrection): SessionLog {
  const next = c.wasDurationMinutes === undefined ? { ...log } : withDuration(log, c.wasDurationMinutes, c.wasBlockMinutes ?? c.wasDurationMinutes);
  if (c.wasRpe !== undefined) {
    delete next.rpe;
    delete next.rpeAssumed;
    if (c.wasRpe !== null) next.rpe = c.wasRpe;
    if (c.wasRpeAssumed) next.rpeAssumed = true;
  }
  delete next.valueCorrection;
  return next;
}

/** The log as it was made. Undefined when nothing was corrected, or while another source leads. */
export function undoValueCorrection(log: SessionLog): SessionLog | undefined {
  return log.valueCorrection && canCorrectValues(log) ? putBack(log, log.valueCorrection) : undefined;
}

/**
 * Undefined when nothing changes or the values cannot be right. A second correction keeps the first numbers, and a
 * number that goes back to its first value is an undo of that number. A rating is replaced, never taken away.
 */
export function correctValues(log: SessionLog, to: LogValues, at: string): SessionLog | undefined {
  if (!canCorrectValues(log)) return undefined;
  const typed = Math.round(to.durationMinutes);
  if (!Number.isFinite(typed) || typed < 1) return undefined;
  if (to.rpe !== undefined && (!Number.isInteger(to.rpe) || to.rpe < 1 || to.rpe > 10)) return undefined;
  // The screen shows whole minutes: the whole minutes of the first number are that number, and those of now no change.
  const known = [firstValues(log).durationMinutes, log.durationMinutes].find((m) => Math.round(m) === typed);
  const minutes = known ?? typed;
  const rpe = to.rpe ?? log.rpe;
  if (sameValues(log, { durationMinutes: minutes, rpe })) return undefined;

  const first = log.valueCorrection ? putBack(log, log.valueCorrection) : log;
  const correction: ValueCorrection = { at };
  let next: SessionLog = { ...first };
  if (minutes !== first.durationMinutes) {
    correction.wasDurationMinutes = first.durationMinutes;
    const block = first[blockKeyOf(first)]?.durationMinutes;
    if (block !== undefined && block !== first.durationMinutes) correction.wasBlockMinutes = block;
    next = withDuration(next, minutes, minutes);
  }
  if (rpe !== first.rpe) {
    correction.wasRpe = first.rpe ?? null;
    if (first.rpeAssumed) correction.wasRpeAssumed = true;
    next.rpe = rpe;
    // Your own answer replaces an assumed one.
    delete next.rpeAssumed;
  }
  return correction.wasDurationMinutes === undefined && correction.wasRpe === undefined ? next : { ...next, valueCorrection: correction };
}
