// "Waarom staat dit hier?" for a training in Week, only from what is already stored: the lock on
// the row, the traces the planner sets, accepted proposals in the change log and the day of the
// week pattern. Nothing new is saved, and when unknown it says so.

import type { PlannedSession } from '../../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { LeavePeriod } from '../../models/leave';
import { formatWeekdayDayMonthNL, isoWeekday, localDateOf, weekdayLongNL } from '../../utils/dates';
import { capitalize } from '../../utils/capitalize';
import { coreText } from '../../text/core';

type PlaceReasonKind = 'catchUp' | 'proposal' | 'yours' | 'leave' | 'rule' | 'pattern' | 'unknown';

export interface PlaceReason {
  kind: PlaceReasonKind;
  // The reason for the place, in one or two sentences.
  text: string;
  // What a proposal or the planner changed besides the place.
  extra?: string;
}

export interface PlaceReasonInput {
  session: PlannedSession;
  proposals: PlanChangeProposal[];
  // The fixed weekday (1 Monday to 7 Sunday) of this training in the week pattern, if any.
  patternDay?: number;
  leavePeriods?: LeavePeriod[];
}

// Without a fixed day in the pattern or any other trace.
export const UNKNOWN_PLACE = 'Waarom precies deze dag, is niet bewaard.';

// The week pattern names another day than the one it sits on now.
function otherPatternDay(patternDay: number, date: string): string {
  return `Je weekpatroon zet hem op ${coreText.weekdaysLong[patternDay - 1]}. Waarom hij nu op ${weekdayLongNL(date)} staat, is niet bewaard.`;
}

const day = (iso: string) => formatWeekdayDayMonthNL(iso);
const momentDay = (moment: string) => day(localDateOf(moment));

const MOVING: PlanChangeItem['action'][] = ['move', 'swap', 'add', 'keep'];

interface Found {
  proposal: PlanChangeProposal;
  item?: PlanChangeItem;
}

function revertedIds(proposals: PlanChangeProposal[]): Set<string> {
  return new Set(proposals.map((p) => p.revertsProposalId).filter((id): id is string => !!id));
}

function itemFor(p: PlanChangeProposal, sessionId: string): PlanChangeItem | undefined {
  return [...p.changes].reverse().find((c) => c.plannedSessionId === sessionId && MOVING.includes(c.action));
}

// The proposal behind the lock: first the id on the lock, else the last accepted and not undone
// one that names this row.
function proposalFor(session: PlannedSession, proposals: PlanChangeProposal[]): Found | undefined {
  const byId = session.lock?.proposalId ? proposals.find((p) => p.id === session.lock!.proposalId) : undefined;
  if (byId) return { proposal: byId, item: itemFor(byId, session.id) };
  const reverted = revertedIds(proposals);
  const candidates = proposals
    .filter((p) => p.resolution === 'accepted' && !p.revertsProposalId && !reverted.has(p.id) && itemFor(p, session.id))
    .sort((a, b) => (b.resolvedAt ?? b.createdAt).localeCompare(a.resolvedAt ?? a.createdAt));
  const p = candidates[0];
  return p ? { proposal: p, item: itemFor(p, session.id) } : undefined;
}

const moved = (s: PlannedSession) => !!s.movedFromDate && s.movedFromDate !== s.scheduledDate;

function leaveName(period: LeavePeriod | undefined): string {
  if (!period) return 'een vrije periode';
  if (period.kind === 'trek') return period.trek?.name ? `je tocht "${period.trek.name}"` : 'je tocht';
  if (period.kind === 'no_training') return 'je vakantie';
  return 'je vrije dagen';
}

// The place without a lock: what the planner put on the row, or the week pattern.
function systemReason(s: PlannedSession, input: PlaceReasonInput): PlaceReason {
  const fromLine = s.movedFromDate && moved(s) ? ` Hij stond op ${day(s.movedFromDate)}.` : '';
  if (s.leave) {
    const period = input.leavePeriods?.find((p) => p.id === s.leave!.periodId);
    if (s.leave.role === 'placed') return { kind: 'leave', text: `${capitalize(leaveName(period))} zette hem hier.` };
    if (s.leave.role === 'moved') return { kind: 'leave', text: `Hij schoof hierheen voor ${leaveName(period)}.${fromLine}` };
  }
  if (s.raceBlock && s.raceBlock.from !== s.scheduledDate) {
    return { kind: 'rule', text: `De planning ruilde hem van ${day(s.raceBlock.from)} naar hier, zodat je tempoloop of test niet naast zware benen staat.` };
  }
  const extra = s.afterGoal ? `Na je doel van ${day(s.afterGoal.date)} maakte de planning er een rustige loop van.` : undefined;
  if (moved(s)) return { kind: 'rule', text: `De planning schoof hem hierheen van ${day(s.movedFromDate!)}. Welke regel dat was, is niet bewaard.`, ...(extra ? { extra } : {}) };
  if (input.patternDay !== undefined && input.patternDay === isoWeekday(s.scheduledDate)) {
    return { kind: 'pattern', text: `Volgens je weekpatroon: deze training staat op ${weekdayLongNL(s.scheduledDate)}.`, ...(extra ? { extra } : {}) };
  }
  const text = input.patternDay !== undefined && input.patternDay >= 1 && input.patternDay <= 7 ? otherPatternDay(input.patternDay, s.scheduledDate) : UNKNOWN_PLACE;
  return { kind: 'unknown', text, ...(extra ? { extra } : {}) };
}

export function placeReason(input: PlaceReasonInput): PlaceReason {
  const s = input.session;
  if (s.catchUp) return { kind: 'catchUp', text: `Verplaatst: hij stond op ${day(s.catchUp.fromDate)} en ging toen niet door.` };

  // You took a change of the planning back: the row stands where the plan had it.
  if (s.lock?.undone && !s.lock.proposalId) return systemReason(s, input);
  if (s.lock?.by === 'proposal') {
    const found = proposalFor(s, input.proposals);
    const at = found?.proposal.resolvedAt ?? s.lock.at;
    if (!found) return { kind: 'proposal', text: `Via een voorstel, Akkoord op ${momentDay(at)}.` };
    const { proposal, item } = found;
    // A proposal that left the training on its day (other length, a test on a hard run day): the
    // place comes from elsewhere and the proposal is added.
    if (item && item.fromDate && item.toDate && item.fromDate === item.toDate && item.action === 'move') {
      const what = item.templateId ? 'de training' : 'de lengte';
      // Only this proposal's own trace (same day) drops; an earlier move stays.
      const base = systemReason(s.movedFromDate === s.scheduledDate ? { ...s, movedFromDate: undefined } : s, input);
      return { ...base, extra: `Het voorstel "${proposal.issue}" (Akkoord op ${momentDay(at)}) veranderde alleen ${what}.` };
    }
    const from = item?.fromDate && item.toDate && item.fromDate !== item.toDate ? `Verplaatst van ${day(item.fromDate)} via` : 'Via';
    const reason = item?.reason?.trim();
    return { kind: 'proposal', text: `${from} het voorstel "${proposal.issue}", Akkoord op ${momentDay(at)}.${reason ? ` ${reason}` : ''}` };
  }

  if (s.lock?.by === 'user') {
    if (moved(s)) return { kind: 'yours', text: `Je zette hem hier zelf neer op ${momentDay(s.lock.at)}. Hij stond op ${day(s.movedFromDate!)}.` };
    return { kind: 'yours', text: `Je zette hem zelf vast op deze dag, op ${momentDay(s.lock.at)}.` };
  }

  // Older data: a move of yours without a lock.
  if (s.status === 'moved' && moved(s)) return { kind: 'yours', text: `Je verplaatste hem zelf. Hij stond op ${day(s.movedFromDate!)}.` };

  return systemReason(s, input);
}
