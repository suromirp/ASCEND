// LIGHTER-WEEK: busy or tired, so a training of this week gets a proposal. Later in the week comes first, on the same
// days as "Verplaatsen" (engine/week/moveSuggestions.ts). Only when no later day fits, the proposal is to leave the
// training, and never a test, a race or the key training. Nothing changes before Akkoord. A training you leave does
// not count as missed: the plan took it away (`weekLogs.ts#leftOutOfCount`), known by the trigger `week_floor`.
// That doing a training later is better than doing it tired is a choice, not a research finding.

import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { addDays, mondayOfWeek, weekDates } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { weekKeySession, type KeyFocus } from '../planning/keySession';
import { hasRole, isGymStrengthTemplate, isTestOrRace } from '../planning/templateRoles';
import { isDraftOpen } from '../history/sessionStatus';
import { isRestTemplate } from '../history/sports';
import { isDone, raceWeekGuard, recoveryWeekGuard, type Advice } from '../today/adviceShared';
import { bestMove, movePreview, type MoveDay, type PlannedName } from '../today/notFit';
import type { TiredReason } from '../body/tiredReason';
import { dayRules, mayPropose, type RecoveryRange } from './dayRules';
import type { MoveSuggestion } from './moveSuggestions';
import { GUIDE } from './trainingDays';
import { coachText } from '../../text/coach';
import { inDutch } from '../../text/language';

const LIGHTER_WEEK_RULE = 'LIGHTER-WEEK' as const;

/** What the week loses when the training is left: it stands there twice, a done training covers it, one like it is still to come, or it is the only one. */
type LeaveWhy = 'twice' | 'covered' | 'again' | 'only';
type TrainingKind = 'legs' | 'upper' | 'endurance';

export interface LighterWeekInput {
  today: string;
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  /** The days "Verplaatsen" would offer for this training, best first. */
  suggest: (sessionId: string) => readonly MoveSuggestion[];
  leave?: LeavePeriod[];
  illness?: IllnessEpisode[];
  // The race days of the goals and the recovery after a closed goal: those weeks have rules of their own.
  raceGoals?: readonly { raceDate: string }[];
  closingRecoveries?: readonly RecoveryRange[];
  // The planned session with a draft open in Forge still runs.
  openDraft?: string;
  keyFocus?: KeyFocus;
  program?: Program | null;
}

export interface LighterWeekPlan {
  weekStart: string;
  /** The training the proposal is about: the first open one from today. */
  session: PlannedSession;
  /** It stands on today, so a reason of this morning is about it. */
  today: boolean;
  /** Heavy for a tired day: a hard run or heavy legs. Only then the proposal may show by itself. */
  heavy: boolean;
  /** A later day in this week. Absent when none fits. */
  move?: MoveSuggestion;
  /** Only without `move`. */
  leave?: { why: LeaveWhy; kind: TrainingKind };
}

const byDay = (a: PlannedSession, b: PlannedSession) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order || a.id.localeCompare(b.id);

const kindOf = (t: SessionTemplate): TrainingKind => (t.type === 'strength' ? (isLegHeavyTemplate(t) ? 'legs' : 'upper') : 'endurance');

/** The empty days and the longest row of training days in one dated week, for the guidelines of engine/week/trainingDays.ts. */
function weekShape(dates: readonly string[], weekStart: string): { empty: number; inRow: number } {
  const used = new Set(dates);
  let inRow = 0;
  let n = 0;
  for (const d of weekDates(weekStart)) {
    n = used.has(d) ? n + 1 : 0;
    inRow = Math.max(inRow, n);
  }
  return { empty: 7 - weekDates(weekStart).filter((d) => used.has(d)).length, inRow };
}

/**
 * The proposal for the first open training from today, or undefined: nothing is open, it is a test or a race, a
 * training runs, you are ill or just back, it is the week before a race or the recovery after a goal, or no later day
 * fits and it is your key training.
 */
export function planLighterWeek(input: LighterWeekInput): LighterWeekPlan | undefined {
  const { today, leave } = input;
  const weekStart = mondayOfWeek(today);
  const sunday = addDays(weekStart, 6);
  if (!mayPropose(today, input.illness)) return undefined;
  const sessions = [...input.sessions];
  const templates = [...input.templates];
  const logs = [...input.logs];
  const guard = { asOf: today, plannedSessions: sessions, templates, raceGoals: input.raceGoals, closingRecoveries: input.closingRecoveries };
  if (raceWeekGuard(guard) || recoveryWeekGuard(guard)) return undefined;

  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const tpl = (s: Pick<PlannedSession, 'templateId'>) => byId.get(s.templateId);
  // A stored rest row is an empty day, and a plain walk is nothing to move or leave.
  const trains = (s: PlannedSession) => { const t = tpl(s); return !!t && t.type !== 'recovery' && !isRestTemplate(t) && !hasRole(t, 'plain_walk'); };
  const inWeek = sessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= sunday && s.status !== 'skipped' && trains(s));
  const rules = dayRules({ today, leave });
  const away = (s: PlannedSession) => { const t = tpl(s); return !!s.leave || rules.holds(s.scheduledDate, 'off', 'trek') || (!!t && isGymStrengthTemplate(t) && rules.holds(s.scheduledDate, 'nogym')); };
  const running = (s: PlannedSession) => isDraftOpen(s, input.openDraft, today) || s.id === input.openDraft;
  const open = inWeek.filter((s) => s.scheduledDate >= today && !isDone(s, logs, logged) && !away(s)).sort(byDay);
  const session = open[0];
  const template = session && tpl(session);
  if (!session || !template) return undefined;
  if (running(session) || isTestOrRace(template) || hasRole(template, 'calibration')) return undefined;

  const base = { weekStart, session, today: session.scheduledDate === today, heavy: isHardRun(template) || isLegHeavyTemplate(template) };

  // Later in this week. A day that keeps the guidelines for rest goes first; they never close a day.
  const others = inWeek.filter((s) => s.id !== session.id).map((s) => s.scheduledDate);
  const keeps = (date: string) => { const shape = weekShape([...others, date], weekStart); return shape.empty >= GUIDE.empty && shape.inRow <= GUIDE.inRow; };
  const later = input.suggest(session.id).filter((s) => s.date > session.scheduledDate && s.date <= sunday);
  const move = bestMove([...later.filter((s) => keeps(s.date)), ...later.filter((s) => !keeps(s.date))]);
  if (move) return { ...base, move };

  // No later day. The key training is never left by a proposal: you can still skip it yourself.
  const key = weekKeySession(inWeek, byId, input.keyFocus, input.program);
  if (key?.id === session.id || hasRole(template, 'long')) return undefined;
  const kind = kindOf(template);
  const doneThisWeek = logs.filter((l) => l.completedDate >= weekStart && l.completedDate <= sunday).map((l) => byId.get(l.templateId)).filter((t): t is SessionTemplate => !!t);
  const twice = inWeek.some((s) => s.id !== session.id && s.templateId === session.templateId) || doneThisWeek.some((t) => t.id === session.templateId);
  const covered = doneThisWeek.some((t) => kindOf(t) === kind);
  const again = open.some((s) => { const t = tpl(s); return s.id !== session.id && !!t && kindOf(t) === kind; });
  return { ...base, leave: { why: twice ? 'twice' : covered ? 'covered' : again ? 'again' : 'only', kind } };
}

/** The line below the row and on the card: what the proposal does, in one sentence. */
export function lighterWeekLead(plan: LighterWeekPlan, name: string, weekday: (date: string) => string): string {
  return plan.move ? coachText.floor.moveLead(name, weekday(plan.move.date)) : coachText.floor.leaveLead(name);
}

/**
 * Leaving the training as advice with a proposal, for Akkoord. In Dutch, because it is stored in the change log like
 * every proposal. Undefined when the plan is a move: that goes through the proposal of the suggestion itself.
 */
export function lighterWeekLeave(plan: LighterWeekPlan, templates: readonly SessionTemplate[], now: Date = new Date()): Advice | undefined {
  const { leave, session } = plan;
  if (!leave) return undefined;
  return inDutch(() => {
    const text = coachText.floor;
    const name = templates.find((t) => t.id === session.templateId)?.name ?? text.training;
    const items: PlanChangeItem[] = [{
      plannedSessionId: session.id, action: 'remove', fromDate: session.scheduledDate, toDate: session.scheduledDate, reason: text.reason, generatedBy: ['engine/week/lighterWeek.ts', LIGHTER_WEEK_RULE],
    }];
    const title = text.leaveLead(name);
    const why = text.leaveWhy[leave.why](text.kinds[leave.kind]);
    const proposal: PlanChangeProposal = { id: makeId('planchange'), trigger: 'week_floor', issue: title, changes: items, alternatives: [], consequences: why, explanation: text.choice, createdAt: now.toISOString() };
    return { id: `lighter:${plan.weekStart}:${session.id}`, trigger: 'plan_update', ruleId: LIGHTER_WEEK_RULE, title, lead: title, effect: why, why: text.choice, priority: 2, proposal };
  });
}

/** The days the proposal touches, as they are now and after Akkoord. Leaving shows the one day without the training. */
export function lighterWeekDays(plan: LighterWeekPlan, planned: readonly PlannedName[]): MoveDay[] {
  if (plan.move) return movePreview(plan.move, planned);
  const date = plan.session.scheduledDate;
  const now = planned.filter((p) => p.date === date);
  return [{ date, now: now.map((p) => p.name), later: now.filter((p) => p.id !== plan.session.id).map((p) => p.name) }];
}

/** The id under which "Liever niet" on the card that shows by itself is remembered, for one day. */
export const lighterWeekCardId = (today: string, sessionId: string): string => `lighter-card:${today}:${sessionId}`;

/**
 * Whether the proposal shows by itself: there is a reason of this morning, the training stands on today and is heavy
 * for a tired day, you did not decline it today, and no other proposal speaks for this training. `otherIds` are the
 * ids of the advice that shows now or was answered. With only the watch as reason and a later day, the card on
 * Vandaag (engine/body/morningProposal.ts) already makes the same proposal.
 */
export function lighterWeekShows(plan: LighterWeekPlan | undefined, reason: TiredReason | undefined, today: string, otherIds: ReadonlySet<string>, watchCardOn = true): boolean {
  if (!plan || !reason || !plan.today || !plan.heavy) return false;
  if (reason === 'watch' && plan.move && watchCardOn) return false;
  const id = plan.session.id;
  return ![lighterWeekCardId(today, id), `morning:${today}:${id}`, `leg-ease:${today}:${id}`, `morning-watch:${today}:${id}`].some((o) => otherIds.has(o));
}
