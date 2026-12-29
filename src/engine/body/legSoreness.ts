// Leg soreness from two sources that say the same: the morning check, and a "spierpijn" report on a leg spot. A
// report weighs as much as "Spierpijn" in the morning check, on that day and the day after. Apart from legDayEase.ts,
// so that strengthHistory.ts can read it without a circular import.

import type { MorningCheckIn } from '../../models/checkIn';
import type { InjuryNote } from '../../models/injury';
import { upperOnly } from './wellbeing';
import { addDays, daysBetween } from '../../utils/dates';
import { isOpenOn, kindOf } from './injuryKind';
import { isLegSpot } from './legSpots';
import type { FatigueSoreness } from './legFatigue';

export type Soreness = 'spierpijn' | 'flink';

export interface SoreSource {
  injuries: InjuryNote[];
  checkIns: MorningCheckIn[];
}

/** An open report of pain on a leg spot in the last 14 days. */
export function legPainOpen(injuries: InjuryNote[], date: string): boolean {
  return injuries.some((n) => kindOf(n) === 'pijn' && isLegSpot(n.bodyPart) && isOpenOn(n, date) && n.date <= date && n.date >= addDays(date, -14));
}

// Taking a report away later changes nothing about what held on that day.
function countsOn(note: InjuryNote, date: string, sameDay: boolean): boolean {
  if (kindOf(note) !== 'spierpijn' || !isLegSpot(note.bodyPart)) return false;
  const ago = daysBetween(note.date, date);
  if (ago < 0 || ago > 1 || (ago === 0 && !sameDay)) return false;
  return !(note.resolvedDate && note.resolvedDate <= date);
}

/**
 * `sameDayNotes` false leaves out a report of the day itself. A report has no time, so for a training that is already
 * logged it is not known whether it came first.
 */
export function soreFromNotes(notes: InjuryNote[], checkIns: MorningCheckIn[], date: string, sameDayNotes = true): Soreness | undefined {
  const today = checkIns.find((c) => c.date === date && !c.allNormal);
  // Only the upper body: the legs are normal, and that is the last answer.
  const answered = upperOnly(today) ? 'fris' : today?.legs;
  if (answered === 'flink') return 'flink';
  if (answered === 'spierpijn') return 'spierpijn';
  // Fris or Wat stijf today is the last answer: a report of yesterday no longer counts. A report of today stays,
  // because without a time it is not older than the answer.
  const earliest = answered === 'fris' || answered === 'stijf' ? 0 : 1;
  return notes.some((n) => countsOn(n, date, sameDayNotes) && daysBetween(n.date, date) <= earliest) ? 'spierpijn' : undefined;
}

/** The soreness as the leg index reads it: a report gets the same floor as "Spierpijn" in the morning check. */
export function legSorenessList(checkIns: MorningCheckIn[] | undefined, notes: InjuryNote[] | undefined): FatigueSoreness[] {
  const fromChecks = (checkIns ?? [])
    .filter((c) => (c.legs === 'spierpijn' || c.legs === 'flink') && !upperOnly(c))
    .map((c) => ({ date: c.date, level: c.legs === 'flink' ? ('flink' as const) : ('spierpijn' as const) }));
  const fromNotes = (notes ?? [])
    .filter((n) => kindOf(n) === 'spierpijn' && isLegSpot(n.bodyPart) && !(n.resolvedDate && n.resolvedDate <= n.date))
    .map((n) => ({ date: n.date, level: 'spierpijn' as const }));
  return [...fromChecks, ...fromNotes];
}
