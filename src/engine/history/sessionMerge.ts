// The base of merging and topping up: `forgeAdd` on the host and `mergedInto` on the guest. Both are plan, not
// history: no log is written or touched. Whether a guest really merged is never a flag but derived here and nowhere
// else, so whoever counts missed trainings reads `mergedGuestIds`. When the host is skipped, gone or past without a
// log, the guest reads as missed again.

import type { ForgeAdd, ForgeAddItem, MergedInto, PlannedSession, SessionLog } from '../../models/training';
import { mondayOfWeek } from '../../utils/dates';
import { isReplaced, waitReason, type LeftOutWait } from '../forge/session/leftOutPain';
import { isDraftOpen } from './sessionStatus';

const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const setCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 20;

function validItem(v: unknown): v is ForgeAddItem {
  if (typeof v !== 'object' || v === null) return false;
  const i = v as Record<string, unknown>;
  if ('exerciseId' in i) return nonEmpty(i.exerciseId) && setCount(i.sets) && !('slot' in i);
  if (i.minutes !== undefined && !(typeof i.minutes === 'number' && i.minutes >= 0)) return false;
  if ('plus' in i) return nonEmpty(i.slot) && setCount(i.plus) && !('templateId' in i);
  return nonEmpty(i.slot) && nonEmpty(i.templateId) && setCount(i.sets);
}

// Usable means a known kind, a proposal, a time, at least one row it is for and at least one addition with sets. A
// merge only holds slots of the guest, a topup only extra sets or a new exercise.
export function validForgeAdd(v: unknown): v is ForgeAdd {
  if (typeof v !== 'object' || v === null) return false;
  const a = v as Record<string, unknown>;
  if (a.kind !== 'merge' && a.kind !== 'topup' && a.kind !== 'catchup') return false;
  if (!nonEmpty(a.proposalId) || !nonEmpty(a.at)) return false;
  if (!Array.isArray(a.from) || a.from.length === 0 || !a.from.every(nonEmpty)) return false;
  if (!Array.isArray(a.add) || a.add.length === 0 || !a.add.every(validItem)) return false;
  const merge = a.kind === 'merge';
  if (a.kind === 'catchup') {
    // Every item names the log it was left out of, so that one of them can be undone or lapse alone.
    const from = a.from as string[];
    if (!a.add.every((i: ForgeAddItem) => !('exerciseId' in i) && i.fromId !== undefined && from.includes(i.fromId))) return false;
  } else if (!a.add.every((i) => merge === ('templateId' in (i as object)))) return false;
  if (a.keepOnly !== undefined && !(merge && a.keepOnly === 'compound')) return false;
  if (a.minutes !== undefined) {
    const m = a.minutes as Record<string, unknown> | null;
    if (typeof m !== 'object' || m === null || !(typeof m.before === 'number' && m.before >= 0) || !(typeof m.after === 'number' && m.after >= 0)) return false;
  }
  return true;
}

export function validMergedInto(v: unknown): v is MergedInto {
  if (typeof v !== 'object' || v === null) return false;
  const m = v as Record<string, unknown>;
  return nonEmpty(m.hostId) && nonEmpty(m.at) && nonEmpty(m.proposalId);
}

type MergeRow = Pick<PlannedSession, 'id' | 'scheduledDate' | 'status'> & Partial<Pick<PlannedSession, 'forgeAdd' | 'mergedInto'>>;

// The host exists, is another row of the same week, and points back to the guest with a merge from the same proposal.
// It says nothing about done.
export function mergeHostOf<T extends MergeRow>(guest: MergeRow, sessions: readonly T[] | ReadonlyMap<string, T>): T | undefined {
  const into = guest.mergedInto;
  if (!validMergedInto(into) || into.hostId === guest.id) return undefined;
  const host = 'get' in sessions ? (sessions as ReadonlyMap<string, T>).get(into.hostId) : (sessions as readonly T[]).find((s) => s.id === into.hostId);
  if (!host || !validForgeAdd(host.forgeAdd)) return undefined;
  const add = host.forgeAdd;
  if (add.kind !== 'merge' || add.proposalId !== into.proposalId || !add.from.includes(guest.id)) return undefined;
  if (mondayOfWeek(host.scheduledDate) !== mondayOfWeek(guest.scheduledDate)) return undefined;
  return host;
}

// The guests whose merge holds now. The guest is past, without a log of its own and not skipped; one you moved to
// today or later is simply open again. The host matches, is not skipped, and is done, still going in Forge, or due
// today or later. `pending` holds the guests whose host is not done yet.
export function mergedGuests(
  sessions: readonly MergeRow[],
  loggedIds: ReadonlySet<string | undefined>,
  today: string,
  openDraft?: string,
): { ids: ReadonlySet<string>; pending: ReadonlySet<string> } {
  const ids = new Set<string>();
  const pending = new Set<string>();
  if (!sessions.some((s) => s.mergedInto !== undefined)) return { ids, pending };
  const byId = new Map(sessions.map((s) => [s.id, s]));
  for (const guest of sessions) {
    if (guest.mergedInto === undefined || guest.status === 'skipped' || loggedIds.has(guest.id) || guest.scheduledDate >= today) continue;
    const host = mergeHostOf(guest, byId);
    if (!host || host.status === 'skipped') continue;
    const done = loggedIds.has(host.id);
    if (!done && host.scheduledDate < today && !isDraftOpen(host, openDraft, today)) continue;
    ids.add(guest.id);
    if (!done) pending.add(guest.id);
  }
  return { ids, pending };
}

export function mergedGuestIds(sessions: readonly MergeRow[], loggedIds: ReadonlySet<string | undefined>, today: string, openDraft?: string): ReadonlySet<string> {
  return mergedGuests(sessions, loggedIds, today, openDraft).ids;
}

export const topUpSetsOf = (add: Pick<ForgeAdd, 'add'>): number => add.add.reduce((n, i) => n + ('plus' in i ? i.plus : i.sets), 0);

// The one check for this, also for the catch-up code, which reads it from here to avoid an import cycle.
export function validCatchUp(v: unknown): v is { fromId: string; fromDate: string } {
  if (typeof v !== 'object' || v === null) return false;
  const c = v as Record<string, unknown>;
  return typeof c.fromId === 'string' && c.fromId.length > 0 && typeof c.fromDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.fromDate);
}

type CatchUpRow = Pick<PlannedSession, 'id' | 'status'> & Partial<Pick<PlannedSession, 'catchUp'>>;

/**
 * Every missed row with the row it stands on now. A training that was missed and moved more than once leaves a chain of
 * skipped rows, and each of them points at the last one. A last row that was skipped itself does not count.
 */
export function caughtUpRows<T extends CatchUpRow>(sessions: readonly T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const s of sessions) if (s.status !== 'skipped' && validCatchUp(s.catchUp)) map.set(s.catchUp.fromId, s);
  if (map.size === 0) return map;
  const byId = new Map(sessions.map((s) => [s.id, s]));
  for (const [id, s] of [...map]) {
    let from = byId.get(id);
    while (from?.status === 'skipped' && validCatchUp(from.catchUp) && !map.has(from.catchUp.fromId)) {
      map.set(from.catchUp.fromId, s);
      from = byId.get(from.catchUp.fromId);
    }
  }
  return map;
}

// The ids of the rows that are caught up.
export function caughtUpFromIds(sessions: readonly CatchUpRow[]): ReadonlySet<string> {
  return new Set(caughtUpRows(sessions).keys());
}

/** Whether an exercise that one log left out still comes back on `date`. */
export type LeftOutHolds = (item: { slot: string; fromId?: string }, date: string) => boolean;
type LogRow = Pick<SessionLog, 'id' | 'plannedSessionId' | 'leftOut'>;

// Its log is still there and its training stands in the same week as the receiver. After undoing the log the training is
// open again, and a new log has an id of its own.
function leftOutLookup(sessions: readonly Pick<PlannedSession, 'id' | 'scheduledDate'>[], logs: readonly LogRow[]) {
  const dayOf = new Map(sessions.map((s) => [s.id, s.scheduledDate]));
  const logOf = new Map(logs.map((l) => [l.id, l]));
  return (item: { slot: string; fromId?: string }, date: string): { waits?: LeftOutWait } | undefined => {
    const log = logOf.get(item.fromId ?? '');
    const day = dayOf.get(log?.plannedSessionId ?? '');
    if (!log || day === undefined || mondayOfWeek(day) !== mondayOfWeek(date) || isReplaced(item, date)) return undefined;
    // More sets on an own exercise name the slot of the receiver, so then every exercise of that log is looked at.
    const own = (log.leftOut ?? []).filter((f) => f.slot === item.slot);
    const reasons = (own.length > 0 && !('plus' in item) ? own : log.leftOut ?? []).map((f) => waitReason(f.slot, f.name, date));
    return { waits: reasons.find((r) => r === 'pain') ?? reasons.find((r) => r !== undefined) };
  };
}

/** The one check for Forge, Week, Vandaag and the sheet. It waits with an open complaint, or before a hard run. */
export function leftOutHoldsFor(sessions: readonly Pick<PlannedSession, 'id' | 'scheduledDate'>[], logs: readonly LogRow[]): LeftOutHolds {
  const lookup = leftOutLookup(sessions, logs);
  return (item, date) => { const found = lookup(item, date); return found !== undefined && found.waits === undefined; };
}

/** The exercises that would come back in this training, but wait now, with the reason. */
export function heldBack(host: Pick<PlannedSession, 'forgeAdd' | 'scheduledDate'>, sessions: readonly Pick<PlannedSession, 'id' | 'scheduledDate'>[], logs: readonly LogRow[]): { slot: string; fromId?: string; why: LeftOutWait }[] {
  const add = host.forgeAdd;
  if (add?.kind !== 'catchup' || !validForgeAdd(add)) return [];
  const lookup = leftOutLookup(sessions, logs);
  return add.add.flatMap((i) => {
    const why = 'slot' in i ? lookup(i, host.scheduledDate)?.waits : undefined;
    return why && 'slot' in i ? [{ slot: i.slot, fromId: 'fromId' in i ? i.fromId : undefined, why }] : [];
  });
}

/** Whether a training already gets something, so that nothing else can come in. An exercise that lapsed takes no place. */
export function occupiedByForgeAdd(host: Pick<PlannedSession, 'forgeAdd' | 'scheduledDate'>, sessions: readonly Pick<PlannedSession, 'id' | 'scheduledDate'>[], logs: readonly LogRow[]): boolean {
  const add = host.forgeAdd;
  if (add?.kind !== 'catchup') return add !== undefined;
  const lookup = leftOutLookup(sessions, logs);
  return add.add.some((i) => 'slot' in i && lookup(i, host.scheduledDate) !== undefined);
}

/** How much longer each training gets by what comes back in it. Derived, so a lapsed exercise takes its minutes along. */
export function leftOutMinutes(sessions: readonly PlannedSession[], logs: readonly LogRow[]): { templateId: string; scheduledDate: string; minutes: number }[] {
  const holds = leftOutHoldsFor(sessions, logs);
  return sessions.flatMap((s) => {
    if (s.forgeAdd?.kind !== 'catchup' || s.status === 'skipped' || !validForgeAdd(s.forgeAdd)) return [];
    const minutes = s.forgeAdd.add.reduce((n, i) => n + ('slot' in i && holds(i, s.scheduledDate) ? i.minutes ?? 0 : 0), 0);
    return minutes > 0 ? [{ templateId: s.templateId, scheduledDate: s.scheduledDate, minutes }] : [];
  });
}

type TopUpRow = MergeRow & Partial<Pick<PlannedSession, 'catchUp'>>;

// The one check for whether a top-up for a missed row has lapsed: that row got a log after all, was merged or caught
// up, or is open again because you moved it to today or later. Skipping it yourself after Akkoord does not make it
// lapse.
export function topUpLapsedFor(sessions: readonly TopUpRow[], loggedIds: ReadonlySet<string | undefined>, today: string): (fromId: string) => boolean {
  const merged = mergedGuests(sessions, loggedIds, today).ids;
  const caught = caughtUpFromIds(sessions);
  const byId = new Map(sessions.map((s) => [s.id, s]));
  return (id) => {
    if (loggedIds.has(id) || merged.has(id) || caught.has(id)) return true;
    const row = byId.get(id);
    return !!row && row.status !== 'skipped' && row.scheduledDate >= today;
  };
}

// The missed rows whose sets are topped up now: the receiver is not skipped and is done or still to come, and the
// top-up has not lapsed. Such a row is not caught up as well, or it would count twice.
export function toppedUpIds(sessions: readonly TopUpRow[], loggedIds: ReadonlySet<string | undefined>, today: string): ReadonlySet<string> {
  const out = new Set<string>();
  const lapsed = topUpLapsedFor(sessions, loggedIds, today);
  for (const r of sessions) {
    const add = r.forgeAdd;
    if (add?.kind !== 'topup' || !validForgeAdd(add) || r.status === 'skipped') continue;
    if (!loggedIds.has(r.id) && r.scheduledDate < today) continue;
    for (const id of add.from) if (!lapsed(id)) out.add(id);
  }
  return out;
}
