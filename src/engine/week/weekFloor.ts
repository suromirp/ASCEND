// WEEK-FLOOR: a week that goes wrong goes back to what matters most. The user chose beforehand what stays: a number of
// strength trainings and the long training. The key training of the goal stays as well. On request the rest of this week lapses, as a proposal with Akkoord, and
// what lapses does not count as missed: it is a training the plan took away (`weekLogs.ts#leftOutOfCount`), recognised
// by its own trigger. ASCEND never starts this itself, and what is past stays as it was.

import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { addDays, daysBetween, formatWeekdayDateNL, mondayOfWeek } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { keyRank, weekKeySession, type KeyFocus } from '../planning/keySession';
import { hasRole, isGymStrengthTemplate, isTestOrRace } from '../planning/templateRoles';
import { isBeforeStart, isDraftOpen } from '../history/sessionStatus';
import { isDone, raceWeekGuard, recoveryWeekGuard, type Advice } from '../today/adviceShared';
import { dayRules, mayPropose, type RecoveryRange } from './dayRules';
import { floorWeeks } from './floorWeeks';
import { mergedGuestIds } from '../history/sessionMerge';
import { coachText } from '../../text/coach';
import { inDutch } from '../../text/language';

const WEEK_FLOOR_RULE = 'WEEK-FLOOR' as const;
// From this many weeks in a row the proposal says that the plan itself may be too heavy.
const FLOOR_STREAK = 3;

type FloorStrength = 0 | 1 | 2 | 3;
/**
 * The advice follows the plan: whoever trains strength often keeps two, anyone else one. One a week with the same load
 * already holds strength for months; the second is a choice, not a finding.
 */
const OFTEN_STRENGTH = 3;

type FloorPart = 'kept' | 'chosen' | 'gone';

interface WeekFloor {
  strength: FloorStrength | 'plan';
  long: boolean;
}

const isFloorStrength = (v: unknown): v is FloorStrength => v === 0 || v === 1 || v === 2 || v === 3;

/** Absent or unknown is the advice: strength as the plan asks for it, and the long training. */
export function resolveWeekFloor(s: { floorStrength?: unknown; floorLong?: unknown } | undefined): WeekFloor {
  return { strength: isFloorStrength(s?.floorStrength) ? s.floorStrength : 'plan', long: s?.floorLong !== false };
}

export interface WeekFloorInput {
  floor: WeekFloor;
  today: string;
  sessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  leave?: LeavePeriod[];
  illness?: IllnessEpisode[];
  // The race days of the goals and the recovery after a closed goal: those weeks have rules of their own.
  raceGoals?: readonly { raceDate: string }[];
  closingRecoveries?: readonly RecoveryRange[];
  // The planned session with a draft open in Forge still runs.
  openDraft?: string;
  keyFocus?: KeyFocus;
  program?: Program | null;
  planChangeLog: readonly PlanChangeProposal[];
  // What stands before the start of the program was never missed.
  programStart?: string;
}

export interface WeekFloorPlan {
  weekStart: string;
  // Whether strength and the long training are still part of this week: done or kept, left out by choice, or gone.
  strength: FloorPart;
  long: FloorPart;
  // The key training of the goal stays, and it is neither the long training nor strength.
  key: boolean;
  // Exactly two strength trainings are done or stay, because the plan holds many, not because the user chose that number.
  twoByPlan: boolean;
  // Open trainings of this week from today on, by day.
  stays: PlannedSession[];
  lapses: PlannedSession[];
  // What also stays but is not chosen here: a planned walk, and a training that a holiday or trek decides about.
  also: PlannedSession[];
  // Trainings of this week that are past and not done. They stay missed.
  missed: number;
  // How many weeks in a row this would be, this one included.
  streak: number;
}

const byDay = (a: PlannedSession, b: PlannedSession) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order || a.id.localeCompare(b.id);
// What the user put there: placed, locked, moved, caught up, or a fixed appointment.
const isYours = (s: PlannedSession) => s.lock?.by === 'user' || (s.status === 'moved' && !s.lock) || !!s.catchUp || !!s.fixed;

/**
 * What stays and what lapses, or undefined when there is nothing to propose: nothing would lapse, the week already is
 * such a week, or ill, just back, the week before a race or the recovery after a goal, which have their own rules.
 */
export function planWeekFloor(input: WeekFloorInput): WeekFloorPlan | undefined {
  const { floor, today, leave } = input;
  const weekStart = mondayOfWeek(today);
  const sunday = addDays(weekStart, 6);
  const before = floorWeeks(input.planChangeLog, input.sessions);
  if (before.has(weekStart)) return undefined;
  if (!mayPropose(today, input.illness)) return undefined;
  const sessions = [...input.sessions];
  const templates = [...input.templates];
  const logs = [...input.logs];
  const guard = { asOf: today, plannedSessions: sessions, templates, raceGoals: input.raceGoals, closingRecoveries: input.closingRecoveries };
  if (raceWeekGuard(guard) || recoveryWeekGuard(guard)) return undefined;

  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const tpl = (s: Pick<PlannedSession, 'templateId'>) => byId.get(s.templateId);
  const trains = (s: PlannedSession) => { const t = tpl(s); return !!t && t.type !== 'recovery'; };
  const week = sessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= sunday && s.status !== 'skipped' && trains(s) && !isDone(s, logs, logged));
  const rules = dayRules({ today, leave });
  const gym = (t: SessionTemplate | undefined) => !!t && isGymStrengthTemplate(t);
  const away = (s: PlannedSession) => !!s.leave || rules.holds(s.scheduledDate, 'off', 'trek') || (gym(tpl(s)) && rules.holds(s.scheduledDate, 'nogym'));
  const running = (s: PlannedSession) => isDraftOpen(s, input.openDraft, today) || s.id === input.openDraft;
  const open = week.filter((s) => s.scheduledDate >= today && !away(s)).sort(byDay);
  const isWalk = (t: SessionTemplate | undefined) => !!t && hasRole(t, 'plain_walk');
  const also = sessions.filter((s) => s.scheduledDate >= today && s.scheduledDate <= sunday && s.status !== 'skipped' && !isDone(s, logs, logged)
    && (isWalk(tpl(s)) || (trains(s) && away(s)))).sort(byDay);
  // A missed training whose heavy lifts went along in another one is no longer missed.
  const merged = mergedGuestIds(sessions, logged, today, input.openDraft);
  const missed = week.filter((s) => s.scheduledDate < today && !away(s) && !running(s) && !merged.has(s.id) && !isBeforeStart(s, input.programStart)).length;

  const isStrength = (t: SessionTemplate | undefined) => t?.type === 'strength';
  const isFixedPoint = (t: SessionTemplate | undefined) => !!t && (isTestOrRace(t) || hasRole(t, 'calibration'));
  const isLegDay = (t: SessionTemplate | undefined) => !!t && isLegHeavyTemplate(t);
  const isLong = (t: SessionTemplate | undefined) => !!t && hasRole(t, 'long') && !isTestOrRace(t);
  const doneThisWeek = logs.filter((l) => l.completedDate >= weekStart && l.completedDate <= sunday).map((l) => ({ type: byId.get(l.templateId)?.type ?? l.type, template: byId.get(l.templateId) }));

  // How often strength is in this week's plan: done, missed, open, or skipped by you. A missed one that ASCEND set to
  // skipped itself carries no lock and counts too. What a proposal, Minder or a period took away or what was caught up
  // from an earlier week is not part of it, and a caught-up training counts once.
  const caughtUp = new Set(sessions.map((s) => s.catchUp?.fromId).filter(Boolean));
  const ownSkip = (s: PlannedSession) => !caughtUp.has(s.id) && (s.lock?.by === 'user' || (!s.lock && !s.amount && !s.leave && s.scheduledDate < today));
  const planned = sessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= sunday && isStrength(tpl(s))
    && !(s.catchUp && s.catchUp.fromDate < weekStart) && (s.status !== 'skipped' || ownSkip(s))).length;
  const wanted = floor.strength === 'plan' ? (planned >= OFTEN_STRENGTH ? 2 : 1) : floor.strength;

  // Never touched, whatever the floor is: a test, a race, the calibration walk and what is yours.
  const stays = new Set(open.filter((s) => isYours(s) || running(s) || isFixedPoint(tpl(s))));

  // The long training first, so that running goes before strength. With more than one: the one that serves the goal
  // most, then the last of the week, where it usually stands.
  if (floor.long && !doneThisWeek.some((d) => isLong(d.template)) && ![...stays].some((s) => isLong(tpl(s)))) {
    const rank = (s: PlannedSession) => { const t = tpl(s); return (t && keyRank(t, input.keyFocus)) ?? 9; };
    const long = open.filter((s) => isLong(tpl(s))).sort((a, b) => rank(a) - rank(b) || byDay(b, a))[0];
    if (long) stays.add(long);
  }

  // The training Ascend calls your key training is what matters most, so it never lapses here. One that is done
  // this week counts. The long training and strength follow their own choice above and below.
  const next = weekKeySession(open.filter((s) => !isFixedPoint(tpl(s))), byId, input.keyFocus, input.program);
  const rankOf = (t: SessionTemplate | undefined) => (t && keyRank(t, input.keyFocus)) ?? 9;
  const key = !!next && !isLong(tpl(next)) && (floor.long || tpl(next)?.type !== 'hiking') && !isStrength(tpl(next)) && !doneThisWeek.some((d) => rankOf(d.template) <= rankOf(tpl(next)));
  if (key) stays.add(next);

  // Strength up to the number, the first of the week first. A training that also carries exercises of another one goes
  // before the rest, and a second heavy leg day within 48 hours only when there is nothing else.
  let left = wanted - doneThisWeek.filter((d) => d.type === 'strength').length - [...stays].filter((s) => isStrength(tpl(s))).length;
  const strength = open.filter((s) => isStrength(tpl(s)) && !stays.has(s)).sort((a, b) => Number(!!b.forgeAdd) - Number(!!a.forgeAdd) || byDay(a, b));
  // Heavy leg days you did count on the day you did them, also last Sunday's.
  const legDaysDone = logs.filter((l) => l.completedDate >= addDays(weekStart, -1) && l.completedDate <= today && isLegDay(byId.get(l.templateId))).map((l) => l.completedDate);
  const crowds = (s: PlannedSession) => isLegDay(tpl(s))
    && [...legDaysDone, ...[...stays].filter((o) => isLegDay(tpl(o))).map((o) => o.scheduledDate)].some((d) => Math.abs(daysBetween(d, s.scheduledDate)) < 2);
  for (const pass of ['apart', 'any'] as const) {
    for (const s of strength) {
      if (left <= 0) break;
      if (stays.has(s) || (pass === 'apart' && crowds(s))) continue;
      stays.add(s);
      left -= 1;
    }
  }

  const lapses = open.filter((s) => !stays.has(s));
  if (lapses.length === 0) return undefined;
  let streak = 1;
  while (before.has(addDays(weekStart, -7 * streak))) streak += 1;
  const part = (kept: boolean, asked: boolean): FloorPart => (kept ? 'kept' : asked ? 'gone' : 'chosen');
  const held = [...doneThisWeek.map((d) => d.template), ...[...stays, ...also].map(tpl)];
  const strengthHeld = doneThisWeek.some((d) => d.type === 'strength') || held.some(isStrength);
  // Everything that is done or still stands, also what a period placed.
  const strengthLeft = doneThisWeek.filter((d) => d.type === 'strength').length + week.filter((s) => s.scheduledDate >= today && isStrength(tpl(s)) && !lapses.includes(s)).length;
  const twoByPlan = floor.strength === 'plan' && wanted === 2 && strengthLeft === 2;
  return { weekStart, key, twoByPlan, strength: part(strengthHeld, wanted > 0), long: part(held.some(isLong), floor.long), stays: open.filter((s) => stays.has(s)), lapses, also, missed, streak };
}

const lower = (s: string) => `${s.charAt(0).toLowerCase()}${s.slice(1)}`;

/** The title when no training stays by choice: it only says that the whole rest goes when that is so. */
const titleWithout = (plan: WeekFloorPlan): string => (plan.also.length > 0 ? coachText.floor.titleOthers : coachText.floor.titleNone);

/** The row in Week. When nothing would stay it says so. */
export const weekFloorTitle = (plan: WeekFloorPlan): string => (plan.stays.length === 0 ? titleWithout(plan) : coachText.floor.rowTitle);

/** The line below the row in Week. Short enough for 360 px. */
export const weekFloorSub = (plan: WeekFloorPlan): string => coachText.floor.rowSub(plan.stays.length + plan.also.length, plan.lapses.length);

/**
 * The proposal as advice, for the sheet with Akkoord and Liever niet opened from Week. In Dutch, because it is stored
 * in the change log like every proposal.
 */
export function weekFloorAdvice(plan: WeekFloorPlan, templates: readonly SessionTemplate[], now: Date = new Date()): Advice {
  return inDutch(() => {
    const text = coachText.floor;
    const nameOf = (s: PlannedSession) => templates.find((t) => t.id === s.templateId)?.name ?? 'Training';
    const items: PlanChangeItem[] = plan.lapses.map((s) => ({
      plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, toDate: s.scheduledDate, reason: text.reason, generatedBy: ['engine/week/weekFloor.ts', WEEK_FLOOR_RULE],
    }));
    const names = [...plan.stays, ...plan.also].sort(byDay).map((s) => text.item(lower(nameOf(s)), formatWeekdayDateNL(s.scheduledDate)));
    const stays = names.length === 0 ? text.staysNone : text.stays([names.slice(0, -1).join(', '), ...names.slice(-1)].filter(Boolean).join(text.and));
    const effect = [stays, text.goes, ...(plan.missed > 0 ? [text.past] : []), ...(plan.streak >= FLOOR_STREAK ? [text.often(plan.streak)] : [])].join(' ');
    const title = plan.stays.length === 0 ? titleWithout(plan) : text.title;
    const why = text.why(plan.strength, plan.long, plan.twoByPlan, plan.key);
    const proposal: PlanChangeProposal = { id: makeId('planchange'), trigger: 'week_floor', issue: title, changes: items, alternatives: [], consequences: effect, explanation: why, createdAt: now.toISOString() };
    return { id: `floor:${plan.weekStart}`, trigger: 'plan_update', ruleId: WEEK_FLOOR_RULE, title, lead: stays, effect, why, priority: 2, proposal };
  });
}
