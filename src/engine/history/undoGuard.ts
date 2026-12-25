// Whether a change from the notice can still be undone. Only when every row it touched is exactly as the change left
// it, what it removed is still gone, and none of it was logged since. So undo never puts back a training you moved or
// did afterwards.

import type { PlannedSession } from '../../models/training';

// A row as text with its fields sorted by name; a field without a value does not count.
function canonical(row: PlannedSession): string {
  const sortKeys = (_: string, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.localeCompare(b)))
      : v;
  return JSON.stringify(row, sortKeys);
}

export const sameRow = (a: PlannedSession | undefined, b: PlannedSession): boolean => !!a && canonical(a) === canonical(b);

export interface UndoGuardInput {
  // The rows before the change, and what the change added.
  before: readonly PlannedSession[];
  addedIds: readonly string[];
  // The rows as the change left them, read right after writing. An id from before or addedIds that is not in here was
  // removed by the change. Without it only a log since then blocks the undo.
  written?: readonly PlannedSession[];
  current: ReadonlyMap<string, PlannedSession>;
  // Planned trainings that a log points at now.
  loggedIds: ReadonlySet<string>;
}

// yours: you changed a row yourself afterwards. plan: the planning moved on in the meantime. Null: undo is possible.
export type UndoBlock = 'logged' | 'yours' | 'plan';

export function undoBlockReason(input: UndoGuardInput): UndoBlock | null {
  const ids = new Set([...input.before.map((s) => s.id), ...input.addedIds]);
  if (ids.size === 0) return null;
  for (const id of ids) if (input.loggedIds.has(id)) return 'logged';
  if (!input.written) return null;
  const written = new Map(input.written.map((s) => [s.id, s]));
  let reason: UndoBlock | null = null;
  for (const id of ids) {
    const w = written.get(id);
    const now = input.current.get(id);
    if (w ? sameRow(now, w) : !now) continue;
    if (now?.lock?.by === 'user' && (now.lock.at !== w?.lock?.at || w?.lock?.by !== 'user')) return 'yours';
    reason = 'plan';
  }
  return reason;
}

export const undoBlocked = (input: UndoGuardInput): boolean => undoBlockReason(input) !== null;

// What a planning round did with a row: before it and after it, null when there was none or the round removed it.
// `broken`: something else wrote the row between two rounds, so what the rounds did can no longer be told apart.
export interface SyncTouch {
  before: PlannedSession | null;
  after: PlannedSession | null;
  broken?: true;
}

const sameOrBothGone = (a: PlannedSession | null | undefined, b: PlannedSession | null | undefined) => (a ? sameRow(b ?? undefined, a) : !b);

// Two rounds after each other for the same row: the start of the first and the end of the last. When they do not
// connect, another writer came in between.
export function chainTouch(prev: SyncTouch | undefined, next: SyncTouch): SyncTouch {
  if (!prev) return next;
  const broken = prev.broken || !sameOrBothGone(prev.after, next.before);
  return { before: prev.before, after: next.after, ...(broken ? { broken: true as const } : {}) };
}

// The notice takes over a row as the planning left it, but only when the row was exactly what the notice had recorded
// before that (or both were absent). Did something else write it first, then the old one stays and the undo rightly
// refuses. `fresh`: rows that join the notice only now, taken as they are. A notice without recorded rows starts
// empty, so a row you changed since is never put back blindly.
export function refreshWritten(
  written: readonly PlannedSession[] | undefined,
  touched: ReadonlyMap<string, SyncTouch>,
  ids: Iterable<string>,
  fresh: ReadonlyMap<string, PlannedSession | null> = new Map(),
): PlannedSession[] {
  const out = new Map((written ?? []).map((s) => [s.id, s]));
  for (const id of ids) {
    if (fresh.has(id)) {
      const row = fresh.get(id);
      if (row) out.set(id, row);
      else out.delete(id);
      continue;
    }
    const t = touched.get(id);
    if (!t || t.broken || !sameOrBothGone(out.get(id), t.before)) continue;
    if (t.after) out.set(id, t.after);
    else out.delete(id);
  }
  return [...out.values()];
}
