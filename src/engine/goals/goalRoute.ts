// Training is never compared with route totals. A trip is entered as totals and a number of days, and only this file
// turns that into a typical day, so that demand.ts and the goal wizard can never disagree.

import type { GoalRequirement, GoalExecution, TrainingGoal } from '../../models/goals';
import type { MeasuredValue } from '../../models/units';
import { daysBetween } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { formatNumberNL } from '../../utils/number';
import { kgLabel } from '../../utils/kg';

export type RouteKind = 'distance' | 'elevationGain' | 'elevationLoss';
const ROUTE_KINDS: RouteKind[] = ['distance', 'elevationGain', 'elevationLoss'];

type DayValueSource = 'override' | 'derived' | 'single_day';

export interface DayValue {
  value: MeasuredValue;
  source: DayValueSource;
}

function find(requirements: GoalRequirement[], kind: GoalRequirement['kind'], perDay: boolean): GoalRequirement | undefined {
  return requirements.find((r) => r.kind === kind && (r.scope === 'PER_DAY') === perDay && r.target !== undefined);
}

function eventDaysRequirement(requirements: GoalRequirement[]): GoalRequirement | undefined {
  return requirements.find((r) => r.kind === 'eventDays');
}

/**
 * Where today stands towards a goal. A goal of one day is underway on that day only. So a trip never says "nog 0
 * weken" while it runs, and a race that has passed is never a coming goal.
 */
export type GoalTiming =
  | { state: 'ahead'; weeksLeft: number }
  | { state: 'underway'; day: number; days: number }
  | { state: 'past' }
  | { state: 'undated' };

/** Rounded up. The only count for "nog N weken", so that two places never show 7 and 8 weeks for the same goal. */
export function weeksUntil(fromIso: string, toIso: string): number {
  return Math.max(0, Math.ceil(daysBetween(fromIso, toIso) / 7));
}

export function goalTiming(goal: { targetDate?: string; requirements: GoalRequirement[] }, today: string): GoalTiming {
  if (!goal.targetDate) return { state: 'undated' };
  const daysUntil = Math.round((Date.parse(`${goal.targetDate}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  if (daysUntil > 0) return { state: 'ahead', weeksLeft: weeksUntil(today, goal.targetDate) };
  const days = Math.max(1, Math.round(eventDaysRequirement(goal.requirements)?.target?.amount ?? 1));
  const day = 1 - daysUntil;
  return day <= days ? { state: 'underway', day, days } : { state: 'past' };
}

/**
 * Only when the goal says so: a requirement for the number of days, filled in or still empty, or a longest stage of
 * more than one day. Never concluded from how large a number looks.
 */
export function isMultiDayGoal(requirements: GoalRequirement[]): boolean {
  const days = eventDaysRequirement(requirements);
  if (days) return days.target === undefined || days.target.amount > 1;
  const consecutive = requirements.find((r) => r.kind === 'consecutiveDays');
  return (consecutive?.target?.amount ?? 0) > 1;
}

function roundForUnit(value: MeasuredValue): MeasuredValue {
  if (value.unit === 'm_elevation_gain' || value.unit === 'm_elevation_loss') {
    return { ...value, amount: Math.round(value.amount / 10) * 10 };
  }
  return { ...value, amount: Math.round(value.amount * 10) / 10 };
}

/**
 * Undefined for a goal of several days whose day count is still empty: it has a total but no typical day yet, and the
 * total never takes its place.
 */
export function typicalDayValue(requirements: GoalRequirement[], kind: RouteKind): DayValue | undefined {
  const override = find(requirements, kind, true);
  if (override?.target) return { value: override.target, source: 'override' };

  const total = find(requirements, kind, false);
  if (!total?.target) return undefined;
  if (total.scope === 'SINGLE_EVENT') return { value: total.target, source: 'single_day' };

  const daysReq = eventDaysRequirement(requirements);
  if (!daysReq) {
    // No day count means a goal of one day, unless the longest stage says otherwise. Then the count is simply
    // missing.
    return isMultiDayGoal(requirements) ? undefined : { value: total.target, source: 'single_day' };
  }
  const days = daysReq.target?.amount;
  if (days === undefined || days <= 0) return undefined;
  if (days === 1) return { value: total.target, source: 'single_day' };
  return { value: roundForUnit({ ...total.target, amount: total.target.amount / days }), source: 'derived' };
}

/**
 * Always calculated from the route, also when you set a heavier training day yourself (stored as PER_DAY
 * requirements). Training aims at typicalDayValue: your training day where you set one, otherwise this average.
 */
export function averageDayValue(requirements: GoalRequirement[], kind: RouteKind): DayValue | undefined {
  return typicalDayValue(requirements.filter((r) => !(r.kind === kind && r.scope === 'PER_DAY')), kind);
}

function trainingDayValue(requirements: GoalRequirement[], kind: RouteKind): MeasuredValue | undefined {
  return find(requirements, kind, true)?.target;
}

export function hasTrainingDay(requirements: GoalRequirement[]): boolean {
  return ROUTE_KINDS.some((k) => trainingDayValue(requirements, k) !== undefined);
}

const ROUTE_DAY_SUFFIX: Record<RouteKind, string> = { distance: 'km', elevationGain: 'm D+', elevationLoss: 'm D−' };

function formatRouteDayValue(kind: RouteKind, amount: number): string {
  return `${formatNumberNL(amount, kind === 'distance' ? 1 : 0)} ${ROUTE_DAY_SUFFIX[kind]}`;
}

/**
 * "20,7 km", "1.000 m D+" and so on, with the pack when the goal has one. The training day is complete, the way
 * training uses it: what you set, and the rest from the average. Empty without a training day.
 */
export function routeDayParts(requirements: GoalRequirement[], which: 'average' | 'training', includePack = true): string[] {
  if (which === 'training' && !hasTrainingDay(requirements)) return [];
  const parts = ROUTE_KINDS.flatMap((k) => {
    const amount = which === 'average' ? averageDayValue(requirements, k)?.value.amount : typicalDayValue(requirements, k)?.value.amount;
    return amount !== undefined ? [formatRouteDayValue(k, amount)] : [];
  });
  const pack = requirements.find((r) => r.kind === 'packWeight')?.target?.amount;
  if (includePack && pack && parts.length > 0) parts.push(kgLabel(pack));
  return parts;
}

function routeTotal(requirements: GoalRequirement[], kind: RouteKind): MeasuredValue | undefined {
  return find(requirements, kind, false)?.target;
}

/**
 * Walking time after DIN 33466, the German and Alpine club norm: 4 km an hour on the flat, 300 m an hour up and 500 m
 * an hour down, the larger of both times plus half of the smaller. Hikes are recorded in minutes, so a distance alone
 * could never be compared with them. It is a norm for signposts, without a correction for pack or terrain, and no
 * personal prediction. Rounded to 5 minutes.
 */
export function estimatedHikingMinutes(distanceKm: number, elevationGainM = 0, elevationLossM = 0): number {
  const horizontalH = distanceKm / 4;
  const verticalH = elevationGainM / 300 + elevationLossM / 500;
  const hours = Math.max(horizontalH, verticalH) + Math.min(horizontalH, verticalH) / 2;
  return Math.round((hours * 60) / 5) * 5;
}

/**
 * For a trip without a break the longest stretch of days in a row is the whole trip, so consecutiveDays follows
 * eventDays; demand.ts reads consecutiveDays only. A trip in stages keeps the stage you entered.
 */
export function normalizeRouteRequirements(requirements: GoalRequirement[], execution: GoalExecution | undefined): GoalRequirement[] {
  if (execution !== 'continuous') return requirements;
  const days = eventDaysRequirement(requirements)?.target;
  const others = requirements.filter((r) => r.kind !== 'consecutiveDays');
  if (!days) return others;
  const existing = requirements.find((r) => r.kind === 'consecutiveDays');
  return [...others, { id: existing?.id ?? makeId('req'), kind: 'consecutiveDays', scope: 'CONSECUTIVE_DAYS', target: { amount: days.amount, unit: 'days' } }];
}

/** The number of days and the distance are there and, for stages, a longest stage that fits in the trip. */
export function routeGoalComplete(goal: Pick<TrainingGoal, 'requirements' | 'execution'>): boolean {
  const days = eventDaysRequirement(goal.requirements)?.target?.amount;
  const distance = routeTotal(goal.requirements, 'distance')?.amount;
  if (!days || !distance) return false;
  if (goal.execution === 'stages') {
    const longest = goal.requirements.find((r) => r.kind === 'consecutiveDays')?.target?.amount;
    if (!longest || longest > days) return false;
  }
  return true;
}

