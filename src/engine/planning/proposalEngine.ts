// Wraps the outcome of the scheduler into a proposal and applies an accepted one to a copy of the plan. It never
// writes storage: the caller persists what `applyPlanChangeItems` returns.

import type { PlanLock, PlannedSession } from '../../models/training';
import type { PlanChangeItem } from '../../models/planChange';
import { withMarks } from './rowMarks';
import { keepsSaturdayMark } from '../running/ladderRaceDays';
import { staysFixed } from '../running/testMoveRestore';
import { makeId } from '../../utils/id';
import { mondayOfWeek } from '../../utils/dates';

// `null` takes an earlier mark of a period off; absent leaves it.
function withLeave(session: PlannedSession, item: PlanChangeItem): PlannedSession {
  if (item.leave === undefined) return session;
  const next = { ...session };
  if (item.leave === null) delete next.leave;
  else next.leave = item.leave;
  return next;
}

// Another training from a proposal is no longer the kind you chose, so "was ..." and "Terug naar het plan" go too.
function withTemplate(session: PlannedSession, item: PlanChangeItem): PlannedSession {
  if (!item.templateId || item.templateId === session.templateId) return session;
  const next = { ...session, templateId: item.templateId };
  delete next.kindFrom;
  return next;
}

// What a training was before a race made it lighter (running/easeBack.ts), on the same day and with the same lock.
function easedBack(session: PlannedSession, item: PlanChangeItem): PlannedSession {
  if (!session.raceEase || !item.templateId) return session;
  const { raceEase: _ease, plannedMinutes: _minutes, ...rest } = session;
  void _ease; void _minutes;
  if (!keepsSaturdayMark(item.templateId)) delete rest.blockQuiet;
  return { ...rest, templateId: item.templateId, ...(item.plannedMinutes !== undefined ? { plannedMinutes: item.plannedMinutes } : {}) };
}

// What a proposal gives back to the system stays given back: "Terug naar het plan" returns to the kind the plan had, but
// not to the lock or the fixed length from before "Andere soort".
function releaseKindFrom(session: PlannedSession, ...what: ('lock' | 'plannedMinutes')[]): PlannedSession {
  if (!session.kindFrom) return session;
  const kindFrom = { ...session.kindFrom };
  for (const field of what) delete kindFrom[field];
  return { ...session, kindFrom };
}

export interface ApplyPlanChangeResult {
  sessions: PlannedSession[];
  // A prescription points at a session and never the other way around, so 'replace' and 'reduce' do not change the
  // session. They are handed back for the caller to write, so they are never silently dropped.
  prescriptionChanges: PlanChangeItem[];
  // What cannot be carried out, so a caller never mistakes "nothing happened" for "applied".
  unsupported: PlanChangeItem[];
}

export function applyPlanChangeItems(
  items: PlanChangeItem[],
  sessions: PlannedSession[],
  idGenerator: () => string = () => makeId('planned'),
  // From an accepted proposal: what it moves, adds or keeps is fixed in place.
  lock?: PlanLock,
): ApplyPlanChangeResult {
  const locked = lock ? { lock } : {};
  // A row of yours keeps `wasYours`, otherwise the clean-up of replaced rows removes it later; a row fixed on its own day
  // gets it too, so that it is fixed again when you drag it back.
  const lockedFor = (s: PlannedSession) => (lock && staysFixed(s) ? { lock: { ...lock, wasYours: true as const } } : locked);
  // 'moved' means that you moved it, yourself or through a proposal you accepted. A move by the system keeps the
  // session the system's, so the week check may still put it right and no screen says that you moved it.
  const movedStatus = (s: PlannedSession): PlannedSession['status'] => (lock || s.lock || s.status === 'moved' ? 'moved' : 'planned');
  let next = sessions;
  const prescriptionChanges: PlanChangeItem[] = [];
  const unsupported: PlanChangeItem[] = [];

  for (const item of items) {
    switch (item.action) {
      case 'keep':
        if (item.easeBack) {
          next = next.map((s) => (s.id === item.plannedSessionId ? easedBack(s, item) : s));
          break;
        }
        // Only the mark of a period goes. A training you moved yourself keeps its day and your lock.
        if (item.leave === null && item.plannedSessionId) {
          // With `restore` the length the period gave it goes too.
          const own = (s: PlannedSession) => { const next = withLeave(s, item); if (!item.restore) return next; delete next.plannedMinutes; return releaseKindFrom(next, 'plannedMinutes'); };
          next = next.map((s) => (s.id === item.plannedSessionId ? own(s) : s));
          break;
        }
        // A session the proposal shows unchanged is part of what you agreed to, so it is fixed too. A new length or
        // a merge keeps day and status, so no screen calls it moved.
        if (lock && item.plannedSessionId) next = next.map((s) => (s.id === item.plannedSessionId ? { ...s, ...(item.plannedMinutes ? { plannedMinutes: item.plannedMinutes } : {}), ...(item.forgeAdd ? { forgeAdd: item.forgeAdd } : {}), ...(item.mergedInto ? { mergedInto: item.mergedInto } : {}), lock } : s));
        break;
      case 'replace':
      case 'reduce':
        prescriptionChanges.push(item);
        break;
      case 'swap': {
        // A swap is two items that name each other, each with its own new date. With one missing or not mirrored it
        // is refused, not guessed.
        if (!item.plannedSessionId || !item.toDate || !item.pairedWithSessionId) {
          unsupported.push(item);
          break;
        }
        const partner = items.find(
          (other) => other.action === 'swap' && other.plannedSessionId === item.pairedWithSessionId && other.pairedWithSessionId === item.plannedSessionId,
        );
        if (!partner || !partner.toDate) {
          unsupported.push(item);
          break;
        }
        next = next.map((s) =>
          s.id === item.plannedSessionId
            ? withLeave({ ...s, scheduledDate: item.toDate as string, weekStartDate: mondayOfWeek(item.toDate as string), status: movedStatus(s), movedFromDate: s.movedFromDate ?? item.fromDate, ...(item.plannedMinutes ? { plannedMinutes: item.plannedMinutes } : {}), ...lockedFor(s) }, item)
            : s,
        );
        break;
      }
      case 'add': {
        if (!item.newSessionDraft) {
          unsupported.push(item);
          break;
        }
        // An 'add' that names a skipped row brings that row back, instead of placing a second one next to it.
        const draft = item.newSessionDraft;
        const named = item.plannedSessionId ? next.find((s) => s.id === item.plannedSessionId) : undefined;
        // The named row already came back some other way, so a second one would be a double.
        if (item.plannedSessionId && (!named || named.status !== 'skipped')) {
          unsupported.push(item);
          break;
        }
        const revived = named;
        if (revived) {
          next = next.map((s) => {
            if (s !== revived) return s;
            // Back where the system had it and not fixed in place, so a later change of the same period can move it
            // again. A training of yours keeps its lock only on the day you put it.
            const yours = s.lock?.by === 'user' && draft.scheduledDate === s.scheduledDate;
            const back: PlannedSession = { ...s, status: yours && s.movedFromDate ? 'moved' : 'planned', scheduledDate: draft.scheduledDate, weekStartDate: draft.weekStartDate };
            // With its marks the item describes the whole row: also the kind and the length it comes back with.
            if (item.marks && !yours) {
              back.templateId = draft.templateId;
              delete back.plannedMinutes;
              delete back.madeShort;
              if (item.plannedMinutes) back.plannedMinutes = item.plannedMinutes;
              if (item.madeShort) back.madeShort = item.madeShort;
            }
            if (!yours) {
              delete back.movedFromDate;
              delete back.lock;
              // Brought back on another day by a period: fixed there, like a training it moves.
              if (item.leave?.role === 'moved') Object.assign(back, { status: 'moved', movedFromDate: item.leave.from, ...locked });
            }
            return withLeave(yours ? back : releaseKindFrom(withMarks(back, item.marks), 'lock'), item);
          });
          break;
        }
        const created: PlannedSession = {
          id: idGenerator(),
          templateId: item.newSessionDraft.templateId,
          scheduledDate: item.newSessionDraft.scheduledDate,
          weekStartDate: item.newSessionDraft.weekStartDate,
          status: 'planned',
          order: next.length,
          // The system's own layout gets no lock, so a later run may move it.
          ...(item.restore ? {} : locked),
          ...(item.plannedMinutes ? { plannedMinutes: item.plannedMinutes } : {}),
          ...(item.madeShort ? { madeShort: item.madeShort } : {}),
          ...item.marks,
          ...(item.leave ? { leave: item.leave } : {}),
        };
        next = [...next, created];
        break;
      }
      case 'move': {
        if (!item.plannedSessionId || !item.toDate) {
          unsupported.push(item);
          break;
        }
        // A restore puts the session back as the system had it: planned, not fixed and without a fixed length.
        if (item.restore) {
          next = next.map((s) => {
            if (s.id !== item.plannedSessionId) return s;
            const back: PlannedSession = { ...s, scheduledDate: item.toDate as string, weekStartDate: mondayOfWeek(item.toDate as string), status: 'planned' };
            delete back.lock;
            delete back.movedFromDate;
            delete back.plannedMinutes;
            delete back.madeShort;
            if (item.plannedMinutes) back.plannedMinutes = item.plannedMinutes;
            if (item.madeShort) back.madeShort = item.madeShort;
            return withLeave(releaseKindFrom(withMarks(withTemplate(back, item), item.marks), 'lock', 'plannedMinutes'), item);
          });
          break;
        }
        // Short for a race or trek: the row remembers it, and gets its own length back when that no longer holds.
        const short = item.madeShort ? { madeShort: item.madeShort } : {};
        next = next.map((s) =>
          s.id === item.plannedSessionId
            ? withLeave({ ...withMarks(withTemplate(s, item), item.marks), ...short, scheduledDate: item.toDate as string, weekStartDate: mondayOfWeek(item.toDate as string), status: movedStatus(s), movedFromDate: s.movedFromDate ?? item.fromDate, ...(item.plannedMinutes ? { plannedMinutes: item.plannedMinutes } : {}), ...lockedFor(s) }, item)
            : s,
        );
        break;
      }
      case 'remove': {
        if (!item.plannedSessionId) {
          unsupported.push(item);
          break;
        }
        // A session that a period placed itself goes with that period.
        if (item.discard) {
          next = next.filter((s) => s.id !== item.plannedSessionId);
          break;
        }
        // A row of yours keeps that it was yours, so the clean-up of replaced rows leaves it.
        next = next.map((s) => (s.id === item.plannedSessionId ? withLeave({ ...s, status: 'skipped', ...(item.restore || !lock ? {} : { lock: s.lock?.by === 'user' ? { ...lock, wasYours: true as const } : lock }) }, item) : s));
        break;
      }
    }
  }

  return { sessions: next, prescriptionChanges, unsupported };
}

/**
 * The items that no longer fit because the stored plan changed after the proposal was made. Empty means that it
 * still fits. A new row never makes a proposal stale.
 */
export function staleItems(items: PlanChangeItem[], sessions: PlannedSession[]): PlanChangeItem[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const refused = new Set(applyPlanChangeItems(items, sessions, () => 'dry-run').unsupported);
  return items.filter((item) => {
    if (refused.has(item)) return true;
    if (!item.plannedSessionId || item.action === 'add' || item.action === 'replace' || item.action === 'reduce') return false;
    const s = byId.get(item.plannedSessionId);
    if (!s) return true;
    // Giving your own length back only fits while the row still has the short one.
    if (item.action === 'keep' && item.restore && item.plannedMinutes !== undefined && s.plannedMinutes !== item.plannedMinutes) return true;
    return !!item.fromDate && s.scheduledDate !== item.fromDate;
  });
}
