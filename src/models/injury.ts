// A status, so closing an injury is allowed: it rewrites nothing about what was trained.

export type InjurySeverity = 'licht' | 'matig' | 'ernstig';

/**
 * Absent means pain, as in every older note. Soreness and stiffness are no complaint for the planning and close by
 * themselves after 7 days (`isOpen`).
 */
export type InjuryKind = 'spierpijn' | 'stijf' | 'pijn';
// Absent: the side is in the name (older notes) or it is both sides. A spot on the back without a side reads as
// 'midden'.
type InjurySide = 'links' | 'midden' | 'rechts' | 'beide';

export interface InjuryNote {
  id: string;
  /** ISO date on which it was noticed. */
  date: string;
  bodyPart: string;
  severity: InjurySeverity;
  note?: string;
  kind?: InjuryKind;
  side?: InjurySide;
  /** ISO date; absent while open. */
  resolvedDate?: string;
  /** The log on which you reported the pain that became this complaint. Only a reference, the log never changes. */
  fromLogId?: string;
}
