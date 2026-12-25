// "Sportschool wijzigen" is a layer over a log: `gymProfileId` never changes (decision
// 2026-12-13-correct-the-gym-of-a-log.md). A correction counts only while the log still has the gym that
// `wasGymProfileId` names (absent counts too). After that it is ignored, not removed, so that it can still be undone.
// Only where the log counts changes. The sets and the course of that day stay, because they say what happened.

import type { SessionLog } from '../../../models/training';
import type { GymCorrection } from '../../../models/sessionMeasures';

type Corrected = Pick<SessionLog, 'gymProfileId' | 'gymCorrection'>;

const MAX_GYM_ID = 60;
const isGymId = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= MAX_GYM_ID;

function valid(log: Corrected): GymCorrection | undefined {
  const c = log.gymCorrection;
  if (!c || !isGymId(c.nowGymProfileId) || c.nowGymProfileId === c.wasGymProfileId) return undefined;
  if (c.wasGymProfileId !== log.gymProfileId) return undefined;
  return c;
}

/** The gym that counts for a log; everything that calculates per gym reads it here. */
export function effectiveGymProfileId(log: Corrected): string | undefined {
  return valid(log)?.nowGymProfileId ?? log.gymProfileId;
}

export function gymField(log: Corrected): { gymProfileId?: string } {
  const id = effectiveGymProfileId(log);
  return id ? { gymProfileId: id } : {};
}

export interface ShownGym {
  correction: GymCorrection;
  wasId: string | undefined;
  nowId: string;
}

export function shownGymCorrection(log: Corrected): ShownGym | undefined {
  const c = valid(log);
  return c ? { correction: c, wasId: c.wasGymProfileId, nowId: c.nowGymProfileId } : undefined;
}

/** A correction that no longer fits the log. The sheet shows it with "Geldt niet meer" and "Terugzetten". */
export function staleGymCorrection(log: Corrected): GymCorrection | undefined {
  return log.gymCorrection && !valid(log) ? log.gymCorrection : undefined;
}

export const canHaveGym = (log: Pick<SessionLog, 'strengthData'>): boolean => Array.isArray(log.strengthData) && log.strengthData.length > 0;

/**
 * Replaces an earlier correction. Undefined when it is not possible, also when the choice is what the log itself
 * says: that is an undo.
 */
export function correctGym(log: SessionLog, nowGymProfileId: string, at: string): SessionLog | undefined {
  if (!canHaveGym(log) || !isGymId(nowGymProfileId) || nowGymProfileId === log.gymProfileId) return undefined;
  const gymCorrection: GymCorrection = { ...(log.gymProfileId !== undefined ? { wasGymProfileId: log.gymProfileId } : {}), nowGymProfileId, at };
  return { ...log, gymCorrection };
}

/** Removes exactly this correction and the field with it. Undefined when it is not there. */
export function undoGymCorrection(log: SessionLog, at: string): SessionLog | undefined {
  if (!log.gymCorrection || log.gymCorrection.at !== at) return undefined;
  const next: SessionLog = { ...log };
  delete next.gymCorrection;
  return next;
}

/** For code that reads raw on purpose but gets its logs from others. */
export function withoutGymCorrection<T extends Pick<SessionLog, 'gymCorrection'>>(log: T): T {
  if (!log || !('gymCorrection' in log)) return log;
  const next = { ...log };
  delete next.gymCorrection;
  return next;
}
