// The one list of leg spots, for INJURY-LEGS and for leg soreness, so that a new spot is added in one place.

import type { InjuryNote } from '../../models/injury';
import { isOpenOn, isSoreness } from './injuryKind';

export const LEG_BODY_PARTS = ['knie', 'enkel', 'heup', 'hamstring', 'kuit', 'voet', 'achilles', 'quadriceps', 'scheen', 'bil', 'been', 'benen'];

/** A report is stored under the name of the spot with the side after it ("Knie links"). */
export function isLegSpot(bodyPart: string): boolean {
  const name = bodyPart.toLowerCase();
  return LEG_BODY_PARTS.some((p) => name.includes(p));
}

/**
 * An open complaint on a leg spot, Matig or worse: the planning then chooses no sprints with a descent. Soreness and
 * stiffness are no complaint for the planning.
 */
export function legComplaintOpen(notes: InjuryNote[], today: string): boolean {
  return notes.some((n) => isOpenOn(n, today) && !isSoreness(n) && n.severity !== 'licht' && isLegSpot(n.bodyPart));
}
