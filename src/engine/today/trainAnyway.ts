// "Toch trainen" on an empty day: which trainings of the coming days fit today, and the week after the move.
// Nothing here moves anything; the person picks one and agrees.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { weekText } from '../../text/week';
import { capitalize } from '../../utils/capitalize';
import { addDays, mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import type { ScheduleProposal } from '../planning/scheduleProposals';
import { isTestOrRace } from '../planning/templateRoles';
import { isTrekWalk } from '../week/leave';
import { keptAskLine, keptDay, moveRules, type KeptReason, type MoveContext } from '../week/moveSuggestions';
import { twiceAfterMove } from '../week/twiceInWeek';

const LOOK_AHEAD_DAYS = 7;
const MAX_OPTIONS = 3;
// Opening the sheet already answers these: the person sees that the day is empty and wants to train.
const ANSWERED: readonly KeptReason[] = ['off', 'rest'];

export interface TrainAnywayOption {
  session: PlannedSession;
  template: SessionTemplate;
  // What the day it comes from looks like afterwards, and what to know about today.
  line: string;
  proposal: ScheduleProposal;
}

export interface TrainAnywayFacts {
  today: string;
  sessions: readonly PlannedSession[];
  logs: SessionLog[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  context: MoveContext;
  propose: (sessionId: string, date: string) => ScheduleProposal;
}

/** The planned week with a proposal applied, for the picture only. */
export function afterProposal(sessions: readonly PlannedSession[], proposal: ScheduleProposal): PlannedSession[] {
  const to = new Map(proposal.changes.map((c) => [c.sessionId, c.toDate]));
  return sessions.map((s) => {
    const date = to.get(s.id);
    return date ? { ...s, scheduledDate: date, weekStartDate: mondayOfWeek(date) } : s;
  });
}

/** At most three, the best first. A training that lands too close to another heavy one is not offered. */
export function trainAnywayOptions({ today, sessions, logs, templateById, context, propose }: TrainAnywayFacts): TrainAnywayOption[] {
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const last = addDays(today, LOOK_AHEAD_DAYS);
  const rules = moveRules(context, today);
  const options = sessions
    .filter((s) => s.scheduledDate > today && s.scheduledDate <= last && s.status !== 'skipped' && !logged.has(s.id) && !isTrekWalk(s))
    .flatMap((session) => {
      const template = templateById.get(session.templateId);
      if (!template || template.type === 'recovery' || isTestOrRace(template)) return [];
      const kept = keptDay(context, template, today, today, rules);
      if (kept && kept.asks.length === 0) return [];
      if (twiceAfterMove(session, today, { sessions: [...sessions], logs, templateById: new Map(templateById), today, leave: context.leave, illness: context.illness })) return [];
      const proposal = propose(session.id, today);
      if (!proposal.resolved || proposal.changes.length === 0) return [];
      const asks = kept?.asks.filter((c) => !ANSWERED.includes(c)) ?? [];
      return [{ session, template, proposal, asks }];
    });
  const nextWeek = (s: PlannedSession) => Number(mondayOfWeek(s.scheduledDate) !== mondayOfWeek(today));
  options.sort((a, b) =>
    a.asks.length - b.asks.length
    || a.proposal.changes.length - b.proposal.changes.length
    || nextWeek(a.session) - nextWeek(b.session)
    || a.session.scheduledDate.localeCompare(b.session.scheduledDate)
    || a.session.order - b.session.order);
  return options.slice(0, MAX_OPTIONS).map(({ session, template, proposal, asks }) => ({
    session,
    template,
    proposal,
    line: [...(asks.length > 0 ? [keptAskLine(asks)] : []), dayAfter(session, proposal, sessions, templateById)].join(' '),
  }));
}

function dayAfter(session: PlannedSession, proposal: ScheduleProposal, sessions: readonly PlannedSession[], templateById: ReadonlyMap<string, SessionTemplate>): string {
  const day = weekdayLongNL(session.scheduledDate);
  const left = afterProposal(sessions, proposal).flatMap((s) => {
    const t = templateById.get(s.templateId);
    return s.scheduledDate === session.scheduledDate && s.status !== 'skipped' && t && t.type !== 'recovery' ? [t.name] : [];
  });
  return left.length > 0 ? weekText.trainAnyway.stays(day, left.join(weekText.trainAnyway.and)) : weekText.trainAnyway.empties(capitalize(day));
}
