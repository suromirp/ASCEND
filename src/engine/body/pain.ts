// Pain on a spot, read the same way everywhere, after the pain-monitoring model (Silbernagel and Thomeé): 1 or 2 that
// has settled by the next morning blocks nothing, 3 or more holds back building on that spot. Pain that got worse
// while going on, or sits on one spot on a bone, is never "acceptable pain". A log with only areas and no score
// counts as 4.

import type { SessionLog } from '../../models/training';
import type { PainReport } from '../../models/checkIn';

const LEGACY_PAIN_SCORE = 4;
export const PAIN_HOLDS_BACK = 3;
// Above 5: 2 to 3 days without running on that spot.
const PAIN_STOPS = 6;

export function painReports(log: Pick<SessionLog, 'painAreas' | 'painReports'>): PainReport[] {
  if (log.painReports && log.painReports.length > 0) return log.painReports;
  return (log.painAreas ?? []).map((area) => ({ area, score: LEGACY_PAIN_SCORE }));
}

/** Pain that counts: 3 or more, or worse while going on, or on a bone. */
export function significantPain(log: Pick<SessionLog, 'painAreas' | 'painReports'>): PainReport[] {
  return painReports(log).filter((p) => p.score >= PAIN_HOLDS_BACK || p.worseDuring || p.onBone);
}

export function hasSignificantPain(log: Pick<SessionLog, 'painAreas' | 'painReports'>): boolean {
  return significantPain(log).length > 0;
}

/** Pain that needs a stop: above 5, worse while going on, or on a bone. */
export function isStopPain(p: PainReport): boolean {
  return p.score >= PAIN_STOPS || !!p.worseDuring || !!p.onBone;
}

/**
 * Areas where pain on the bone is a real possibility in runners (bone stress injuries of the shin, foot and hip or
 * groin; Hoenig 2022).
 */
export const BONE_RISK_AREAS = ['Scheen', 'Voet', 'Heup of lies'];
