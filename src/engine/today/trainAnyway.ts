// "Toch trainen" on an empty day: which trainings of the rest of this week fit today, and the week after the move.
// Nothing here moves anything; the person picks one and agrees. `resolved: true` can still push another training aside,
// even a test or a race, so only a move of one training on its own is offered.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { weekText } from '../../text/week';
import { capitalize } from '../../utils/capitalize';
import { mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import type { ScheduleProposal } from '../planning/scheduleProposals';
import { isTestOrRace } from '../planning/templateRoles';
import { isTrekWalk } from '../week/leave';
import { keptDay, moveRules, type KeptReason, type MoveContext } from '../week/moveSuggestions';
import { withRestDayFollow } from '../week/restDayFollows';

const MAX_OPTIONS = 3;
// Opening the sheet already answers these. Any other reason to keep the day free means that the training does not fit.
const ANSWERED: readonly KeptReason[] = ['off', 'rest'];

export interface TrainAnywayOption {
  session: PlannedSession;
  template: SessionTemplate;
  // What the day it comes from looks like afterwards.
  line: string;
  proposal: ScheduleProposal;
}

export interface TrainAnywayFacts {
  today: string;
  sessions: readonly PlannedSession[];
  logs: readonly Pick<SessionLog, 'plannedSessionId'>[];
  templateById: ReadonlyMap<string, SessionTemplate>;
  context: MoveContext;
  propose: (sessionId: string, date: string) => ScheduleProposal;
  // Two heavy leg days in a row on the new spot.
  legsClose: (sessionId: string, date: string) => boolean;
  // The rest day that goes along to the freed day.
  restFollow: (proposal: ScheduleProposal) => ScheduleProposal | undefined;
}

/** The planned week with a proposal applied, for the picture only. */
export function afterProposal(sessions: readonly PlannedSession[], proposal: ScheduleProposal): PlannedSession[] {
  const to = new Map(proposal.changes.map((c) => [c.sessionId, c.toDate]));
  return sessions.map((s) => {
    const date = to.get(s.id);
    return date ? { ...s, scheduledDate: date, weekStartDate: mondayOfWeek(date) } : s;
  });
}

/** At most three, the nearest first. */
export function trainAnywayOptions({ today, sessions, logs, templateById, context, propose, legsClose, restFollow }: TrainAnywayFacts): TrainAnywayOption[] {
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const rules = moveRules(context, today);
  return sessions
    // A row that is fixed or that a period placed has its own reason to stand there.
    .filter((s) => s.scheduledDate > today && mondayOfWeek(s.scheduledDate) === mondayOfWeek(today) && s.status !== 'skipped' && !logged.has(s.id) && !s.fixed && !s.leave && !isTrekWalk(s))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order)
    .flatMap((session) => {
      const template = templateById.get(session.templateId);
      if (!template || template.type === 'recovery' || isTestOrRace(template)) return [];
      const kept = keptDay(context, template, today, today, rules);
      if (kept && (kept.asks.length === 0 || kept.asks.some((c) => !ANSWERED.includes(c)))) return [];
      const move = propose(session.id, today);
      if (!move.resolved || move.changes.length !== 1 || legsClose(session.id, today)) return [];
      const follow = restFollow(move);
      const proposal = follow ? withRestDayFollow(move, follow) : move;
      return [{ session, template, proposal, line: dayAfter(session, move, follow, sessions, templateById) }];
    })
    .slice(0, MAX_OPTIONS);
}

function dayAfter(session: PlannedSession, move: ScheduleProposal, follow: ScheduleProposal | undefined, sessions: readonly PlannedSession[], templateById: ReadonlyMap<string, SessionTemplate>): string {
  const text = weekText.trainAnyway;
  const day = weekdayLongNL(session.scheduledDate);
  const left = afterProposal(sessions, move).flatMap((s) => {
    const t = templateById.get(s.templateId);
    return s.scheduledDate === session.scheduledDate && s.status !== 'skipped' && t && t.type !== 'recovery' ? [t.name] : [];
  });
  // The picture shows the same hammock for your rest day and for an empty day, so the words name where it goes.
  const restTo = follow?.changes[0]?.toDate;
  if (restTo === session.scheduledDate) return text.restTo(day);
  const own = left.length > 0 ? text.stays(day, left.join(text.and)) : text.empties(capitalize(day));
  return restTo ? `${own} ${text.restTo(weekdayLongNL(restTo))}` : own;
}
