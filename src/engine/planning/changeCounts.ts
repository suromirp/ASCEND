// How many trainings a proposal changes, for one sentence that is true for the whole of it: another day, another
// training, a new or dropped one, and a training that only gets another length. Pure.

import type { PlanChangeItem } from '../../models/planChange';
import { addDays } from '../../utils/dates';

/** A training that stays on its day and gets another length (lengthChanges.ts). */
export interface LengthRow {
  id: string;
  date: string;
}

export interface ChangeCounts {
  /** Today and the thirteen days after it. */
  near: number;
  later: number;
  /** Every day stays: only lengths change. */
  onlyLengths: boolean;
}

export const NEAR_DAYS = 13;

/** The trainings of which only the length changes, each once: one with another day too already stands in the list. */
const besides = (items: readonly PlanChangeItem[], lengths: readonly LengthRow[]): LengthRow[] => {
  const listed = new Set(items.map((i) => i.plannedSessionId));
  return [...new Map(lengths.filter((l) => !listed.has(l.id)).map((l) => [l.id, l])).values()];
};
export const otherLengthOnly = (items: readonly PlanChangeItem[], lengths: readonly LengthRow[]): number => besides(items, lengths).length;

/** How many trainings only get a fixed length that equals the one they have: nobody sees that change, so no sentence counts it. */
export const sameLengthOnly = (items: readonly PlanChangeItem[], minutesNow: (id: string) => number | undefined): number =>
  items.filter((i) => i.action === 'move' && i.fromDate === i.toDate && !i.templateId && i.plannedMinutes !== undefined && minutesNow(i.plannedSessionId ?? '') === i.plannedMinutes).length;

/** A training that gets both another day and another length counts once. */
export function changeCounts(items: readonly PlanChangeItem[], lengths: readonly LengthRow[], today: string): ChangeCounts {
  const until = addDays(today, NEAR_DAYS);
  const days = [...items.map((i) => [i.fromDate, i.toDate]), ...besides(items, lengths).map((l) => [l.date])];
  const near = days.filter((d) => d.some((day) => day !== undefined && day >= today && day <= until)).length;
  return { near, later: days.length - near, onlyLengths: items.length === 0 };
}
