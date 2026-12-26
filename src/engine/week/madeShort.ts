// A training that the days around a race or trek made shorter. The row remembers its own length, so a planning run
// decides again and the training gets it back when the race or trek moves or goes. Once that day is behind you it stays
// short: you still recover from it. Pure.

import type { PlannedSession } from '../../models/training';

const minutesOk = (m: unknown): m is number => typeof m === 'number' && Number.isFinite(m) && m > 0 && m <= 24 * 60;
const stillShort = (s: PlannedSession): boolean => !!s.madeShort && s.madeShort.minutes === s.plannedMinutes;

/** The fixed length of a session before it was made shorter, for a rule that remembers what a session was. */
export const fixedLengthOf = (s: PlannedSession): number | undefined => {
  if (!stillShort(s)) return s.plannedMinutes;
  return minutesOk(s.madeShort?.was) ? s.madeShort.was : undefined;
};

/** The session in its short version because of what stands on the day `cause`, with what it was. */
export function makeShort(s: PlannedSession, minutes: number, cause: string, fresh = false): PlannedSession {
  const was = fixedLengthOf(s);
  return { ...s, plannedMinutes: minutes, madeShort: { minutes, for: cause, ...(was !== undefined ? { was } : {}), ...(fresh ? { fresh: true as const } : {}) } };
}

/** The session at its own length. A length that something else gave it since stays, and so does what you fixed. `stands`:
 * whether a test or race is still on that day. */
export function ownLength(s: PlannedSession, today: string, stands: (date: string) => boolean = () => false): PlannedSession {
  if (!s.madeShort || s.status !== 'planned' || s.lock || s.leave?.shortened || s.raceBlock?.short) return s;
  if (stillShort(s) && (s.madeShort.for < today || (s.madeShort.fresh && s.scheduledDate < s.madeShort.for && stands(s.madeShort.for)))) return s;
  const was = fixedLengthOf(s);
  const { madeShort: _mark, plannedMinutes: _minutes, ...rest } = s;
  void _mark; void _minutes;
  return { ...rest, ...(was !== undefined ? { plannedMinutes: was } : {}) };
}

const inOrder = (s: PlannedSession) => JSON.stringify(Object.entries(s).sort(([a], [b]) => a.localeCompare(b)));

// Another step can give it back its length in the same run, and then the mark goes too.
function withoutOldMark(s: PlannedSession): PlannedSession {
  if (!s.madeShort || stillShort(s)) return s;
  const { madeShort: _old, ...rest } = s;
  void _old;
  return rest;
}

/** The end of a planning run. A row that ends as it was stays the same row, whatever the order of its fields, so nothing is written or said. */
export function settleShort(before: readonly PlannedSession[], after: readonly PlannedSession[]): { sessions: PlannedSession[]; same: ReadonlySet<string> } {
  const marked = new Map(before.filter((s) => s.madeShort).map((s) => [s.id, s]));
  const same = new Set<string>();
  const sessions = after.map((row) => {
    const s = withoutOldMark(row);
    const was = marked.get(s.id);
    if (!was || inOrder(was) !== inOrder(s)) return s;
    same.add(s.id);
    return was;
  });
  return { sessions, same };
}
