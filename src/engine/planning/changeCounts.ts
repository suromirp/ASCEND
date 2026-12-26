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

type Minutes = (id: string) => number | undefined;
/** The trainings that only get or lose a fixed length while the minutes you see stay the same. No sentence counts them and no list names them. */
export const sameLengthIds = (items: readonly PlanChangeItem[], now: Minutes, after: Minutes): string[] => items.flatMap((i) => {
  if (i.action !== 'move' || i.fromDate !== i.toDate || i.templateId || !i.plannedSessionId) return [];
  const minutes = now(i.plannedSessionId);
  return minutes !== undefined && minutes === after(i.plannedSessionId) ? [i.plannedSessionId] : [];
});

/** A training that gets both another day and another length counts once. */
export function changeCounts(items: readonly PlanChangeItem[], lengths: readonly LengthRow[], today: string): ChangeCounts {
  const until = addDays(today, NEAR_DAYS);
  const days = [...items.map((i) => [i.fromDate, i.toDate]), ...besides(items, lengths).map((l) => [l.date])];
  const near = days.filter((d) => d.some((day) => day !== undefined && day >= today && day <= until)).length;
  return { near, later: days.length - near, onlyLengths: items.length === 0 };
}
