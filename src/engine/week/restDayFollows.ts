// When you move a training onto your rest day, ASCEND offers to move the rest day too. It takes the day that came free,
// or else the nearest free day of that week from today on, the later one at equal distance. Never a day next to a test
// or race, because the rest around it is already arranged there. The rest day stays in its own week. Without a free day
// there is no proposal.

import { isPlainWalk } from '../history/sports';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { ScheduleProposal } from '../planning/scheduleProposals';
import { hiddenFromDay } from './dayPlan';
import { isTestOrRace } from '../planning/templateRoles';
import { addDays, daysBetween, mondayOfWeek, weekdayInTextNL, weekDates } from '../../utils/dates';

// In these periods a rest day adds nothing, because you do not train there anyway. Without a gym you do.
const QUIET_KINDS: ReadonlySet<LeavePeriod['kind']> = new Set(['no_training', 'trek', 'free_days']);

export interface RestDayFollowInput {
  // The plan after your move, with the training on its new day, and the weeks around it.
  sessions: readonly PlannedSession[];
  movedId: string;
  // The day the training came from.
  fromDate: string;
  templateById: ReadonlyMap<string, SessionTemplate>;
  logs: readonly Pick<SessionLog, 'plannedSessionId'>[];
  today: string;
  leave?: readonly LeavePeriod[];
  // The word in the proposal: Rustdag or Hersteldag, after the setting.
  restTitle: string;
}

const dayWord = (iso: string) => `${weekdayInTextNL(iso)} ${Number(iso.slice(8, 10))}`;

export function restDayFollowProposal(input: RestDayFollowInput): ScheduleProposal | undefined {
  const { sessions, templateById, today } = input;
  const moved = sessions.find((s) => s.id === input.movedId);
  const movedTemplate = moved ? templateById.get(moved.templateId) : undefined;
  if (!moved || !movedTemplate || movedTemplate.type === 'recovery' || moved.scheduledDate === input.fromDate) return undefined;
  const toDate = moved.scheduledDate;
  if (toDate < today) return undefined;
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const isRest = (s: PlannedSession) => { const t = templateById.get(s.templateId); return t?.type === 'recovery' && !isPlainWalk(t); };
  // The open rest row on the new day. One of a period does not count, because the period puts it back itself.
  const rests = sessions.filter((s) => s.scheduledDate === toDate && isRest(s) && s.status !== 'skipped' && !logged.has(s.id));
  if (rests.length !== 1 || rests[0].leave) return undefined;
  const rest = rests[0];

  const visible = sessions.filter((s) => !hiddenFromDay(s, templateById) && s.status !== 'skipped');
  const taken = (date: string) => visible.some((s) => s.id !== rest.id && s.scheduledDate === date);
  const quiet = (date: string) => (input.leave ?? []).some((p) => QUIET_KINDS.has(p.kind) && p.startDate <= date && p.endDate >= date);
  const testOrRaceDays = new Set(visible.flatMap((s) => { const t = templateById.get(s.templateId); return t && isTestOrRace(t) ? [s.scheduledDate] : []; }));
  const besideTest = (date: string) => testOrRaceDays.has(addDays(date, -1)) || testOrRaceDays.has(addDays(date, 1));
  const week = weekDates(mondayOfWeek(toDate));
  const fits = (date: string) => date !== toDate && date >= today && week.includes(date) && !taken(date) && !quiet(date) && !besideTest(date);

  let target: string | undefined;
  let vacated = false;
  if (fits(input.fromDate)) {
    target = input.fromDate;
    vacated = true;
  } else {
    const byDistance = week.filter(fits).sort((a, b) => Math.abs(daysBetween(toDate, a)) - Math.abs(daysBetween(toDate, b)) || b.localeCompare(a));
    target = byDistance[0];
  }
  if (!target) return undefined;

  const word = input.restTitle.toLowerCase();
  const name = movedTemplate.name;
  const reason = vacated
    ? `${name} staat nu op je ${word}. Je ${word} kan naar ${dayWord(target)}, die dag is nu vrij.`
    : `${name} staat nu op je ${word}. Je ${word} kan naar ${dayWord(target)}, de vrije dag die het dichtst bij ligt.`;
  return {
    changes: [{ sessionId: rest.id, templateId: rest.templateId, templateName: input.restTitle, fromDate: toDate, toDate: target }],
    reason,
    resolved: true,
  };
}

/**
 * Your move and the rest day that follows are one proposal with one Akkoord, so Ongedaan maken puts both back. The
 * sentence about the move comes first.
 */
export function withRestDayFollow(move: ScheduleProposal, follow: ScheduleProposal): ScheduleProposal {
  return {
    ...move,
    changes: [...move.changes, ...follow.changes],
    reason: [move.reason, follow.reason].filter(Boolean).join(' '),
  };
}

/**
 * The proposal for the rest day, worked out on the plan as it stands after your move. None after skipping, Toch
 * doen, a swap or moving a rest day itself.
 */
export function restDayFollowAfterMove(move: ScheduleProposal, input: Omit<RestDayFollowInput, 'movedId' | 'fromDate'>): ScheduleProposal | undefined {
  const own = move.changes[0];
  if (!own || move.swap || own.restore || own.toDate === own.fromDate) return undefined;
  const to = new Map(move.changes.filter((c) => !c.restore && c.toDate !== c.fromDate).map((c) => [c.sessionId, c.toDate]));
  const sessions = input.sessions.map((s) => (to.has(s.id) ? { ...s, scheduledDate: to.get(s.id)! } : s));
  return restDayFollowProposal({ ...input, sessions, movedId: own.sessionId, fromDate: own.fromDate });
}
