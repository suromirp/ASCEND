// A training that a race made lighter and that you then moved. The planning never touches it any more, so when the race
// moves or goes it would stay a walk. The proposal that moves or removes the race gives it back what it was, on your day
// and still fixed there. Only in that proposal, never at an ordinary opening. Pure.

import { LADDER_EASY_DAYS, LADDER_TAPER_DAYS } from '../../data/raceLadder';
import type { TrainingGoal } from '../../models/goals';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { racePrepText } from '../../text/racePrep';
import { inDutch } from '../../text/language';
import { addDays, daysBetween, formatWeekdayDayMonthNL } from '../../utils/dates';
import { effectivePriority, eventDays, goalTaperDays } from '../goals/goalLabels';
import { isLegHeavyTemplate, respectsHeavySpacing } from '../planning/scheduler';
import { hasRole } from '../planning/templateRoles';
import { dayRules } from '../week/dayRules';
import { beforeEase, RACE_TEMPLATE_ID } from './ladderRaceDays';
import { parseRaceLeadIn } from './raceLeadIn';

const BY = 'engine/running/easeBack.ts';

interface EaseBackFacts {
  sessions: readonly PlannedSession[];
  goalsBefore: readonly TrainingGoal[];
  goalsAfter: readonly TrainingGoal[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  settings: { leavePeriods?: LeavePeriod[]; illnessEpisodes?: IllnessEpisode[]; raceLeadIn?: unknown };
  today: string;
}

const counts = (g: TrainingGoal) => (g.status === 'active' || g.status === 'completed') && !!g.targetDate;

/** Whether this day belongs to the days before or after the day of this goal. */
function near(date: string, goal: TrainingGoal): boolean {
  if (!goal.targetDate) return false;
  const after = daysBetween(addDays(goal.targetDate, eventDays(goal) - 1), date);
  return after <= LADDER_EASY_DAYS.value && daysBetween(goal.targetDate, date) >= -Math.max(LADDER_TAPER_DAYS.value, goalTaperDays(goal, effectivePriority(goal, undefined)));
}

// Only what a race that moved or went had made lighter. A race that is still there, one you ran and a preparation you
// accepted for another race keep their days as they are.
function causeGone({ scheduledDate: date, movedFromDate }: PlannedSession, { goalsBefore, goalsAfter, logs, settings }: EaseBackFacts): boolean {
  const still = goalsAfter.filter(counts);
  const gone = goalsBefore.filter((g) => counts(g) && !still.some((a) => a.targetDate === g.targetDate));
  // You can have moved it well away from that race yourself.
  if (!gone.some((g) => near(date, g) || (!!movedFromDate && near(movedFromDate, g))) || still.some((g) => near(date, g))) return false;
  if (logs.some((l) => l.templateId === RACE_TEMPLATE_ID && daysBetween(l.completedDate, date) >= 0 && daysBetween(l.completedDate, date) <= LADDER_EASY_DAYS.value)) return false;
  const lead = parseRaceLeadIn(settings.raceLeadIn);
  return !(lead && still.some((g) => g.id === lead.goalId && g.targetDate === lead.raceDate) && date >= lead.from && date <= lead.raceDate);
}

/** The trainings that get back what they were, and a line for each one that cannot. */
function easeBack(facts: EaseBackFacts): { items: PlanChangeItem[]; notes: string[] } {
  const { logs, templates, today, settings } = facts;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const known = new Set(byId.keys());
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const rules = dayRules({ today, leave: settings.leavePeriods, illness: settings.illnessEpisodes });
  const items: PlanChangeItem[] = [];
  const notes: string[] = [];
  // With every training that came back in it, so two of them never end up beside each other.
  let rows = facts.sessions.filter((s) => s.status !== 'skipped');
  for (const s of [...rows].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))) {
    // With "Andere soort" you chose what it is.
    if (!s.raceEase || !s.lock || s.kindFrom || s.scheduledDate < today || logged.has(s.id) || !causeGone(s, facts)) continue;
    const back = beforeEase(s, known);
    const was = byId.get(back.templateId);
    // A length alone that is fixed by a proposal can be one you agreed to later.
    if (!was || (back.templateId === s.templateId && (back.plannedMinutes === s.plannedMinutes || s.lock.by === 'proposal'))) continue;
    const away = rules.holds(s.scheduledDate, 'off', 'trek', 'light') || (was.type === 'strength' && !!rules.noGymPeriod(s.scheduledDate));
    const others = rows.filter((o) => o.id !== s.id);
    if (away || rules.ill(s.scheduledDate)) {
      notes.push(racePrepText.easeBack.noDay(was.name, formatWeekdayDayMonthNL(s.scheduledDate)));
    } else if (was.id !== s.templateId && !respectsHeavySpacing(s.scheduledDate, was, others, byId, [...logs], s.id)) {
      notes.push(racePrepText.easeBack.tooClose(was.name, formatWeekdayDayMonthNL(s.scheduledDate)));
    } else {
      rows = [...others, back];
      items.push({
        plannedSessionId: s.id, action: 'keep', easeBack: true, templateId: back.templateId, ...(back.plannedMinutes !== undefined ? { plannedMinutes: back.plannedMinutes } : {}),
        reason: inDutch(() => racePrepText.easeBack.reason), generatedBy: [BY],
      });
    }
  }
  return { items, notes };
}

interface Change { goals?: TrainingGoal[]; startItems?: PlanChangeItem[]; notes?: string[] }

/** A change of goals with those trainings in it. A proposal that is worked out again gets them once. */
export function withEaseBack<T extends Change>(input: T, facts: EaseBackFacts): T {
  if (!input.goals?.length) return input;
  const { items, notes } = easeBack(facts);
  const own = (input.startItems ?? []).filter((i) => !i.generatedBy?.includes(BY));
  if (items.length === 0 && notes.length === 0 && own.length === (input.startItems?.length ?? 0)) return input;
  return { ...input, startItems: [...own, ...items], notes: [...(input.notes ?? []).filter((n) => !notes.includes(n)), ...notes] };
}

/** The same change without the trainings that stand too close to something in the plan it makes, such as a test run that
 * was not there before. Undefined when they all fit. */
export function withoutTooClose<T extends Change>(input: T, after: readonly PlannedSession[], templates: readonly SessionTemplate[], logs: readonly SessionLog[]): T | undefined {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const rows = after.filter((s) => s.status !== 'skipped');
  const fits = (s: PlannedSession) => { const t = byId.get(s.templateId); return !t || respectsHeavySpacing(s.scheduledDate, t, rows.filter((o) => o.id !== s.id), byId, [...logs], s.id); };
  const notes: string[] = [];
  const startItems = (input.startItems ?? []).filter((i) => {
    const s = i.generatedBy?.includes(BY) ? rows.find((r) => r.id === i.plannedSessionId) : undefined;
    const t = s && byId.get(s.templateId);
    if (!s || !t || !isLegHeavyTemplate(t)) return true;
    if (fits(s) && rows.every((o) => !hasRole({ id: o.templateId }, 'test') || Math.abs(daysBetween(s.scheduledDate, o.scheduledDate)) > 2 || fits(o))) return true;
    notes.push(racePrepText.easeBack.tooClose(t.name, formatWeekdayDayMonthNL(s.scheduledDate)));
    return false;
  });
  return notes.length === 0 ? undefined : { ...input, startItems, notes: [...(input.notes ?? []).filter((n) => !notes.includes(n)), ...notes] };
}
