// "Waarom staat dit hier?" for a training in Week, only from what is already stored: the lock on
// the row, the traces the planner sets, accepted proposals in the change log and the day of the
// week pattern. Nothing new is saved. When no trace is left it says what the training is for and on which day the plan
// puts it, never that something was not saved: that is about the app and answers nothing.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { LeavePeriod } from '../../models/leave';
import { formatWeekdayDayMonthNL, isoWeekday, localDateOf, weekdayLongNL } from '../../utils/dates';
import { capitalize } from '../../utils/capitalize';
import { coreText } from '../../text/core';
import { placeText } from '../../text/place';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { isPlainWalk, templateSport } from '../history/sports';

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
  // What the training is, so the answer can say what it is for.
  template?: SessionTemplate;
  // Without a day the answer never offers to move the training.
  today?: string;
  done?: boolean;
}

/** What a training is for, in one sentence that holds for every goal. */
export function purposeOf(t: SessionTemplate): string | undefined {
  const say = placeText.purpose;
  if (hasRole(t, 'start_only')) return say.walkJog;
  if (isPlainWalk(t)) return say.walk;
  if (t.type === 'recovery') return say.rest;
  if (hasRole(t, 'race')) return say.race;
  if (hasRole(t, 'test')) return say.test;
  if (t.type === 'strength') return hasRole(t, 'strength') ? (t.id === 'tpl_full_body' ? say.wholeBody : isLegHeavyTemplate(t) ? say.legs : say.upper) : say.wholeBody;
  const sport = templateSport(t);
  if (hasRole(t, 'descent') && sport === 'hiking') return say.stairs;
  if (t.id === 'tpl_bergconditie') return say.uphill;
  if (sport === 'hiking') return say.hike;
  if (sport === 'cycling') return say.bike;
  if (sport !== 'running') return undefined;
  if (hasRole(t, 'long')) return say.longRun;
  if (hasRole(t, 'hills') || hasRole(t, 'descent')) return say.hills;
  return hasRole(t, 'hard_run') || hasRole(t, 'hard_load') ? say.fastRun : say.easyRun;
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
  const more = extra ? { extra } : {};
  const { template, patternDay } = input;
  const say = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' ');
  const purpose = template && purposeOf(template);
  if (moved(s)) return { kind: 'rule', text: say(purpose, placeText.movedFrom(day(s.movedFromDate!))), ...more };
  // You chose the day of a race yourself, with the goal.
  if (template && purpose && hasRole(template, 'race')) return { kind: 'yours', text: purpose };
  const weekday = weekdayLongNL(s.scheduledDate);
  if (patternDay !== undefined && patternDay === isoWeekday(s.scheduledDate)) {
    return { kind: 'pattern', text: say(purpose, placeText.usualDay(weekday)), ...more };
  }
  const known = patternDay !== undefined && patternDay >= 1 && patternDay <= 7;
  if (known) return { kind: 'unknown', text: say(purpose, placeText.otherDay(coreText.weekdaysLong[patternDay - 1], weekday)), ...more };
  // A walk is no training: what it is for is the whole answer, and its sheet has nothing to move.
  if (template?.type === 'recovery' && purpose) return { kind: 'unknown', text: purpose, ...more };
  // A race or test has its day for a reason, so it gets no invitation to move it.
  const ahead = input.today !== undefined && s.scheduledDate >= input.today && !input.done && s.status !== 'skipped';
  const free = ahead && template && !isTestOrRace(template);
  return { kind: 'unknown', text: say(purpose, free ? placeText.movable : placeText.planDay(weekday)), ...more };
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
