// The one answer to how important a goal is, which kind it is and how many days of taper and recovery belong to it.
// The label (`TrainingGoal.priority`) wins. A goal without one falls back on the older `planRole`.

import type { GoalDetails, GoalKindId, GoalPriority, TrainingGoal } from '../../models/goals';
import { GOAL_PRIORITIES } from '../../models/goals';
import { daysBetween } from '../../utils/dates';
import { hasNoBuildUp, recoveryDaysFor, taperDaysFor } from '../../data/goalKinds';

export type GoalPlanRole = 'main' | 'secondary' | 'track';

export function isRaceGoal(goal: TrainingGoal): boolean {
  return goal.requirements.some((r) => (r.kind === 'distance' || r.kind === 'targetTime') && r.discipline === 'running');
}

/**
 * The main goal is fixed. Without a stored role another running race is 'secondary', and the rest only follows along.
 */
export function goalPlanRole(goal: TrainingGoal, mainGoalId: string | undefined): GoalPlanRole {
  if (goal.id === mainGoalId) return 'main';
  return goal.planRole ?? (isRaceGoal(goal) ? 'secondary' : 'track');
}

export const PRIORITY_NAME: Record<GoalPriority, string> = { top: 'Top', voortop: 'Voortop', verkenning: 'Verkenning' };

const fromRole: Record<GoalPlanRole, GoalPriority> = { main: 'top', secondary: 'voortop', track: 'verkenning' };

/**
 * A Verkenning is only planned when you chose that label yourself. One that comes from the old role 'track' gets no
 * anchor and no block.
 */
export function isPlanned(goal: TrainingGoal, mainGoalId: string | undefined): boolean {
  return effectivePriority(goal, mainGoalId) !== 'verkenning' || goal.priorityChosen === true;
}

export function effectivePriority(goal: TrainingGoal, mainGoalId: string | undefined): GoalPriority {
  if (goal.id === mainGoalId) return 'top';
  const own: unknown = goal.priority;
  if (typeof own === 'string' && (GOAL_PRIORITIES as readonly string[]).includes(own)) return own as GoalPriority;
  return fromRole[goalPlanRole(goal, mainGoalId)];
}

const LIST_RANK: Record<GoalPriority, number> = { top: 0, voortop: 1, verkenning: 2 };

/**
 * The one sort key of the goal list: first the label, then the chosen order, and without one the place in storage.
 * The list on Ascend and the conflicts between goals both read it, so that what you see is what the planning reads.
 */
export function sortedForList<T extends { goal: TrainingGoal; index: number }>(rows: readonly T[], mainGoalId: string | undefined): T[] {
  return [...rows].sort((a, b) => {
    const pa = LIST_RANK[effectivePriority(a.goal, mainGoalId)];
    const pb = LIST_RANK[effectivePriority(b.goal, mainGoalId)];
    if (pa !== pb) return pa - pb;
    const oa = a.goal.order ?? a.index;
    const ob = b.goal.order ?? b.index;
    return oa !== ob ? oa - ob : a.index - b.index;
  });
}

/** A running race that has no stored kind yet is run_race. */
export function goalKindOf(goal: TrainingGoal): GoalKindId | undefined {
  if (goal.kind) return goal.kind;
  return isRaceGoal(goal) ? 'run_race' : undefined;
}

/** The filled-in details. A running race takes what is missing from the requirements of the goal. */
export function goalDetailsOf(goal: TrainingGoal): GoalDetails {
  const d: GoalDetails = { ...(goal.details ?? {}) };
  if (goalKindOf(goal) === 'run_race') {
    const km = goal.requirements.find((r) => r.kind === 'distance' && r.target?.unit === 'km')?.target?.amount;
    const min = goal.requirements.find((r) => r.kind === 'targetTime' && r.target?.unit === 'min')?.target?.amount;
    if (d.distanceKm === undefined && km !== undefined) d.distanceKm = km;
    if (d.targetMinutes === undefined && min !== undefined) d.targetMinutes = min;
    if (d.variant === undefined && d.distanceKm !== undefined) {
      d.variant = d.distanceKm <= 5.5 ? '5k' : d.distanceKm <= 11 ? '10k' : d.distanceKm <= 22 ? 'half' : 'marathon';
    }
  }
  return d;
}

/** A race that moved a few days still belongs to its goal; further away it is another race. */
const RACE_GOAL_REACH_DAYS = 7;

/**
 * The distance of the race on this day: of the race goal with this date, else of the nearest race goal within a week
 * of it. Never of a later race further away: a practice race keeps the length its minutes give. A paused or archived
 * goal does not count. Absent: no race goal near this day that knows its distance.
 */
export function raceKmOn(goals: readonly TrainingGoal[] | undefined, date: string): number | undefined {
  const races = (goals ?? [])
    .filter((g) => (g.status === 'active' || g.status === 'completed') && !!g.targetDate && goalKindOf(g) === 'run_race')
    .map((g) => ({ days: Math.abs(daysBetween(date, g.targetDate as string)), date: g.targetDate as string, km: goalDetailsOf(g).distanceKm }))
    .filter((r): r is { days: number; date: string; km: number } => r.km !== undefined && r.km > 0 && r.days <= RACE_GOAL_REACH_DAYS)
    .sort((a, b) => a.days - b.days || a.date.localeCompare(b.date));
  return races[0]?.km;
}

/** In days: none for a kind without a build-up, else that of the kind and label, or its own shorter taper when a conflict made it shorter. */
export function goalTaperDays(goal: TrainingGoal, priority: GoalPriority): number {
  const kind = goalKindOf(goal);
  if (!kind || hasNoBuildUp(kind)) return 0;
  const advice = taperDaysFor(kind, priority, goalDetailsOf(goal)).value;
  const own = goal.taperDays;
  return typeof own === 'number' && Number.isFinite(own) && own >= 0 ? Math.min(advice, Math.round(own)) : advice;
}

/** In days, from the kind and the distance and not from the label. */
export function goalRecoveryDays(goal: TrainingGoal): number {
  const kind = goalKindOf(goal);
  return kind ? recoveryDaysFor(kind, goalDetailsOf(goal)).value : 0;
}

/** The day count from the requirement, otherwise from the details, otherwise one day. */
export function eventDays(goal: TrainingGoal): number {
  const n = goal.requirements.find((r) => r.kind === 'eventDays')?.target?.amount;
  if (typeof n === 'number' && n >= 1) return Math.round(n);
  const fromDetails = goalDetailsOf(goal).days;
  return typeof fromDetails === 'number' && fromDetails >= 1 ? Math.round(fromDetails) : 1;
}
