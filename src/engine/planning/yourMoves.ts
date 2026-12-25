// What you move, skip or give another kind by hand changes alone. The planning run may see that it sits badly with
// another training, but it leaves that one as it is: Week says it under "Let op", with a proposal. So your change takes
// nothing along, and undoing it has nothing else to bring back. Pure.
//
// The run is therefore done twice: over the plan as it is, and over the same plan without your changes. Only what
// changes in both has a cause besides you.

import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { backToPlanRow } from '../week/kindChoice';
import { findingKey, type Repair } from '../week/weekRepair';
import type { PlanPassResult } from './planPass';
import { ILL_TRIGGERS } from '../history/skipReason';
import { idHasRole } from './templateRoles';

/** A training that stands on another day because you put it there. */
const movedByYou = (s: PlannedSession): boolean => s.lock?.by === 'user' && ((!!s.movedFromDate && s.movedFromDate !== s.scheduledDate) || !!s.catchUp);

// Further back a change no longer touches a training that is still ahead.
const REACH_DAYS = 28;

/** The trainings you moved, skipped or gave another kind, or where you took back what the week check did. What you did
 * already is a fact and counts on its real day, also for the rest after it. What went because you were ill (`log`) counts
 * too: the Akkoord named that training and no other. */
export function changedByYou(rows: readonly PlannedSession[], logs: readonly SessionLog[], today: string, log: readonly PlanChangeProposal[] = []): Set<string> {
  const ill = new Set(log.filter((p) => ILL_TRIGGERS.includes(p.trigger)).map((p) => p.id));
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const from = addDays(today, -REACH_DAYS);
  const changed = (s: PlannedSession) => !!s.lock?.undone || (s.status === 'skipped' && !!s.lock?.proposalId && ill.has(s.lock.proposalId)) || (s.lock?.by === 'user' && (s.status === 'skipped' || !!s.kindFrom || movedByYou(s)));
  return new Set(rows.filter((s) => changed(s) && !logged.has(s.id) && (s.scheduledDate >= from || (s.movedFromDate ?? '') >= from)).map((s) => s.id));
}

/** The Mondays of the weeks your trainings came from. Such a week is not empty: it does not fill up again. */
export const weeksYouLeft = (rows: readonly PlannedSession[]): string[] => rows.flatMap((s) => (movedByYou(s) && s.status !== 'skipped' && s.movedFromDate ? [mondayOfWeek(s.movedFromDate)] : []));

/** The row as the plan had it: its own kind, on its own day, not skipped. */
function asPlanned(row: PlannedSession): PlannedSession {
  if (row.lock?.undone) {
    const { lock: { undone, ...lock }, ...plain } = row;
    void undone;
    return asPlanned(lock.by === 'proposal' && !lock.proposalId ? plain : { ...plain, lock });
  }
  if (row.status === 'skipped' && row.lock?.by === 'proposal') {
    const { lock, ...plain } = row;
    return { ...plain, status: 'planned', ...(lock.wasYours ? { lock: { by: 'user', at: lock.at } } : {}) };
  }
  const s = row.kindFrom ? backToPlanRow(row) : row;
  if (s.lock?.by !== 'user') return s;
  // A skip of a training that a proposal had moved leaves it on the day you agreed to.
  const agreed = row.status === 'skipped' && s.lock.wasYours;
  const { movedFromDate, lock, ...plain } = s;
  const day = agreed ? s.scheduledDate : movedFromDate ?? s.scheduledDate;
  return { ...plain, scheduledDate: day, weekStartDate: mondayOfWeek(day), status: agreed && movedFromDate ? 'moved' : 'planned', ...(agreed && movedFromDate ? { movedFromDate } : {}), ...(lock.wasYours ? { lock } : {}) };
}

/** The plan without what you changed by hand. A missed training you catch up still stands on its own day, skipped. */
export const withoutYourChanges = (rows: readonly PlannedSession[], yours: ReadonlySet<string>): PlannedSession[] => rows.flatMap((s) => {
  if (!yours.has(s.id)) return [s];
  return s.catchUp ? [] : [asPlanned(s)];
});

const same = (a: PlannedSession | undefined, b: PlannedSession | undefined) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** `asIs` ran over the plan as it is, `without` over the plan without your changes. */
export function keepingYourChanges(all: readonly PlannedSession[], yours: ReadonlySet<string>, asIs: PlanPassResult, without: PlanPassResult): PlanPassResult {
  const stored = new Map(all.map((s) => [s.id, s]));
  const [now, other, before] = [asIs.sessions, without.sessions, without.beforeCheck].map((list) => new Map(list.map((s) => [s.id, s])));
  // The rows of one run get other ids in the next, so a new row is known by its training and week.
  const slot = (s: PlannedSession) => `${s.templateId} ${mondayOfWeek(s.scheduledDate)}`;
  const fresh = asIs.sessions.filter((s) => !stored.has(s.id));
  const addedNow = new Set(fresh.map(slot));
  // A period acts on the plan as it stands. What it takes, also without your change, and what it puts in that place come
  // from the real run, and so does the race of a goal.
  const marked = (run: ReadonlyMap<string, PlannedSession>, s: PlannedSession) => JSON.stringify(run.get(s.id)?.leave) !== JSON.stringify(s.leave);
  const byPeriod = new Set(all.filter((s) => marked(now, s) && (yours.has(s.id) || marked(other, s))).map((s) => s.id));
  const periodDays = new Set(all.filter((s) => byPeriod.has(s.id)).map((s) => s.scheduledDate));
  const ofItself = fresh.filter((s) => idHasRole(s.templateId, 'race') || (!!s.leave && periodDays.has(s.leave.from ?? s.scheduledDate)));
  const taken = new Set(ofItself.map(slot));
  const ofBoth = without.sessions.filter((s) => !stored.has(s.id) && addedNow.has(slot(s)) && !taken.has(slot(s)));
  const added = [...ofItself, ...ofBoth];
  // The race block takes its swap mark off a row that left its day. The plan without your changes still needs it.
  const withMark = (s: PlannedSession, row: PlannedSession | undefined): PlannedSession[] => {
    if (!row || !s.raceBlock || row.raceBlock || !other.get(s.id)?.raceBlock) return row ? [row] : [];
    const { raceBlock, ...bare } = s;
    return [same(row, bare) ? s : { ...row, raceBlock }];
  };
  // Legs and their partner that swapped days go or stay together: half a swap puts two trainings on one day.
  const pairsOf = (s: PlannedSession) => [stored, now, other].flatMap((run) => run.get(s.id)?.raceBlock?.pair ?? []);
  const withPair = (ids: ReadonlySet<string>): Set<string> => {
    const pairs = new Set(all.filter((s) => ids.has(s.id)).flatMap(pairsOf));
    return new Set([...ids, ...all.filter((s) => pairsOf(s).some((p) => pairs.has(p))).map((s) => s.id)]);
  };
  // Rows of two runs side by side can clash where neither run did, beside what you moved or between two others. Then the
  // place of the real run counts, then the old place, and as the last resort the whole real run.
  const known = new Set([[...all], asIs.sessions, without.sessions].flatMap((rows) => asIs.leftIn(rows).toDecide).map(findingKey));
  const clashes = (list: PlannedSession[]) => new Set(asIs.leftIn(list).toDecide.filter((f) => !known.has(findingKey(f))).flatMap((f) => f.sessionIds));
  const withoutClash = (rows: PlannedSession[]): PlannedSession[] => {
    let out = rows;
    for (const next of [now, stored]) {
      const hit = clashes(out);
      if (hit.size === 0) return out;
      const back = withPair(new Set(out.filter((s) => hit.has(s.id) && !yours.has(s.id) && !byPeriod.has(s.id) && !same(s, stored.get(s.id))).map((s) => s.id)));
      out = out.map((s) => (back.has(s.id) && !yours.has(s.id) && !byPeriod.has(s.id) ? next.get(s.id) ?? s : s));
    }
    return clashes(out).size > 0 ? asIs.sessions : out;
  };
  const unmoved = all.filter((s) => !yours.has(s.id) && !byPeriod.has(s.id) && same(now.get(s.id), s));
  const stays = withPair(new Set(unmoved.filter((s) => pairsOf(s).length > 0).map((s) => s.id)));
  const settle = (from: ReadonlyMap<string, PlannedSession>) => all.flatMap((s) => {
    if (yours.has(s.id)) return withMark(s, now.get(s.id));
    if (byPeriod.has(s.id)) return now.get(s.id) ?? [];
    return stays.has(s.id) || same(now.get(s.id), s) ? s : from.get(s.id) ?? [];
  });
  const sessions = withoutClash([...settle(other), ...added]);
  if (sessions === asIs.sessions) return asIs;
  const after = new Map(sessions.map((s) => [s.id, s]));
  const kept = (r: Repair) => (stored.has(r.sessionId) || after.has(r.sessionId)) && !same(stored.get(r.sessionId), after.get(r.sessionId));
  const fromReal = new Set([...yours, ...byPeriod, ...ofItself.map((s) => s.id)]);
  return {
    sessions,
    repairs: [...asIs.repairs.filter((r) => fromReal.has(r.sessionId)), ...without.repairs.filter((r) => !fromReal.has(r.sessionId) && kept(r))],
    ...asIs.leftIn(sessions),
    leftIn: asIs.leftIn,
    beforeCheck: [...settle(before), ...added],
  };
}
