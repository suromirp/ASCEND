// Pain is open until it is resolved. Soreness and stiffness are no complaint for the planning and close by
// themselves. That is derived when reading and never written, so a backup and the history do not change.

import type { InjuryKind, InjuryNote } from '../../models/injury';
import { addDays, daysBetween } from '../../utils/dates';

// Derived: soreness after a heavy day is mostly gone within a few days, so a week is ample.
const SORENESS_OPEN_DAYS = 7;

/** A report without a kind is pain, because old reports have none. */
export function kindOf(note: Pick<InjuryNote, 'kind'>): InjuryKind {
  return note.kind === 'spierpijn' || note.kind === 'stijf' ? note.kind : 'pijn';
}

export function isSoreness(note: Pick<InjuryNote, 'kind'>): boolean {
  return kindOf(note) !== 'pijn';
}

/** The day soreness or stiffness closes by itself. */
export function sorenessEnd(note: Pick<InjuryNote, 'date'>): string {
  return addDays(note.date, SORENESS_OPEN_DAYS);
}

export function isOpenOn(note: Pick<InjuryNote, 'kind' | 'date' | 'resolvedDate'>, today: string): boolean {
  if (note.resolvedDate) return false;
  if (isSoreness(note) && daysBetween(note.date, today) >= SORENESS_OPEN_DAYS) return false;
  return true;
}

/**
 * Whether a report that can touch the planning was added or resolved since then. Soreness and stiffness block
 * nothing. `since` is a moment or a date; it is compared as text, like the dates of a report.
 */
export function injuryChangedSince(notes: Pick<InjuryNote, 'kind' | 'date' | 'resolvedDate'>[], since: string): boolean {
  return notes.some((n) => !isSoreness(n) && (n.date > since || (!!n.resolvedDate && n.resolvedDate > since)));
}
