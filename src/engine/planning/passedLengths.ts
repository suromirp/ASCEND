// How long a training that has passed was planned. A length is worked out from the program at every read, so a new
// program would also change the weeks behind you. This keeps the length a training had on its own day.

import type { PlannedSession } from '../../models/training';

export interface PassedLengths {
  // From this day on every length is kept. Before it nobody noted what the plan asked, so nothing may be said.
  since: string;
  // Per `templateId|date`, in minutes.
  minutes: Record<string, number>;
}

type Row = Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'plannedMinutes'>;

const passedKey = (row: Pick<PlannedSession, 'templateId' | 'scheduledDate'>): string => `${row.templateId}|${row.scheduledDate}`;

let kept: PassedLengths | undefined;
/** Set on every refresh. Undefined, as in a preview without storage, says nothing and changes nothing. */
export function setPassedLengths(lengths: PassedLengths | undefined): void {
  kept = lengths;
}
export const currentPassedLengths = (): PassedLengths | undefined => kept;
export function passedMinutes(templateId: string, date: string): number | undefined {
  return kept?.minutes[`${templateId}|${date}`];
}
/** The length that is certain for this row: its own, or the one kept when it passed. */
function certainMinutes(row: Row): number | undefined {
  return row.plannedMinutes ?? passedMinutes(row.templateId, row.scheduledDate);
}
/** False only for a row from before the lengths were kept: its number would be that of the program of now. */
export function lengthKnown(row: Row): boolean {
  return !kept || row.scheduledDate >= kept.since || certainMinutes(row) !== undefined;
}

/** What a judgement about a done training may measure it against. Undefined: the length the program gives. */
export const measureOf = (row: Row | undefined): number | 'unknown' | undefined => (row && !lengthKnown(row) ? 'unknown' : row && certainMinutes(row));

interface KeepInput {
  stored: PassedLengths | undefined;
  rows: readonly PlannedSession[];
  // The day each done row was done. From then on it has passed, also when it was planned later.
  doneOn: ReadonlyMap<string, string>;
  today: string;
  // The first day the program of now certainly holds for. Only read when nothing was kept yet.
  firstDay: () => string;
  // The length the row showed on that day.
  minutesOn: (row: PlannedSession, day: string) => number | undefined;
}

/**
 * Adds what passed since the last time. A length that was kept for a day behind you never changes, also not while its row
 * is away: an undo can bring the row back. One of today or later only stays as long as the training is done.
 */
export function keepPassedLengths({ stored, rows, doneOn, today, firstDay, minutesOn }: KeepInput): PassedLengths {
  const since = stored?.since ?? firstDay();
  const minutes = Object.fromEntries(Object.entries(stored?.minutes ?? {}).filter(([key]) => key.slice(-10) < today));
  for (const row of rows) {
    const done = doneOn.get(row.id);
    const day = done !== undefined && done < row.scheduledDate ? done : row.scheduledDate;
    if (row.scheduledDate < since || (done === undefined && row.scheduledDate >= today)) continue;
    const key = passedKey(row);
    const length = stored?.minutes[key] ?? (row.plannedMinutes ? undefined : minutesOn(row, day));
    if (length !== undefined) minutes[key] = length;
  }
  return { since, minutes };
}

/** Reads what was stored or stood in a backup. Damaged is as good as absent, and a bad line goes alone. */
export function readPassedLengths(raw: unknown): PassedLengths | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const { since, minutes } = raw as { since?: unknown; minutes?: unknown };
  if (typeof since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(since) || !minutes || typeof minutes !== 'object' || Array.isArray(minutes)) return undefined;
  const good = Object.entries(minutes).filter((e): e is [string, number] => /\|\d{4}-\d{2}-\d{2}$/.test(e[0]) && typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] > 0 && e[1] <= 1440);
  return { since, minutes: Object.fromEntries(good) };
}
