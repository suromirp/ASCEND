// Which route a trek follows: the GR5, of which the app knows the 36 stages, or a route of your own, of which it knows
// only what you filled in at the goal. Nothing here touches the choices per stage: they stay stored, whatever the route.
// Decision: ascend-admin/docs/decisions/2026-12-24-stages-only-for-the-gr5.md. Pure.

import type { GoalRequirement, TrainingGoal } from '../../models/goals';
import type { StageRoute } from '../../models/routePlan';
import type { SessionLog } from '../../models/training';
import { addDays, isoWeekday } from '../../utils/dates';
import { isRecord } from '../../utils/guards';
import { goalDetailsOf, goalKindOf } from '../goals/goalLabels';
import { averageDayValue, estimatedHikingMinutes, hasTrainingDay, typicalDayValue, type RouteKind } from '../goals/goalRoute';
import { requirementsFromDetails } from '../goals/goalReadiness';
import { listedGoals } from '../goals/goalList';
import { activeTreks, effectiveGoalKind, isTrekKind } from '../goals/journeyAccess';
import { routeDayRows } from '../goals/standing';
import { journeyTrekGoal } from './trekShelter';

/** Your own answer, with the name the goal had then: under another name it is another trek, and the answer lapses. */
export interface StageRouteAnswer {
  route: StageRoute;
  name: string;
}

export const isStageRouteAnswer = (v: unknown): v is StageRouteAnswer => isRecord(v) && (v.route === 'gr5' || v.route === 'own') && typeof v.name === 'string';

export function withStageRoute(raw: unknown, goal: Pick<TrainingGoal, 'id' | 'name'>, route: StageRoute): Record<string, StageRouteAnswer> {
  const kept = isRecord(raw) ? Object.fromEntries(Object.entries(raw).filter((e): e is [string, StageRouteAnswer] => isStageRouteAnswer(e[1]))) : {};
  return { ...kept, [goal.id]: { route, name: goal.name } };
}

// The start gives every first trek this name, so it says nothing about the route.
const APP_NAME = /^\s*GR5 \/ (ALPENKLAAR|ALPINE READINESS)\s*$/i;
const GR5_NAME = /\bgr[ -]?5\b|grande travers[ée]e des alpes/i;
// Also the short name of the Grande Traversata delle Alpi in Italy, so it needs a distance that fits.
const GTA_NAME = /\bgta\b/i;
// The GR5 also runs from the North Sea to Lake Geneva, and the app has no stages of that part.
const OTHER_PART = /vogezen|vosges|jura|ardennen|ardennes|luxemb|lotharingen|lorraine|elzas|alsace|holland|maastricht|belgi|nederland|netherlands|vlaanderen|flanders|walloni|limburg|luik|metz|doubs|franche|ital|piemont|noordelijk|zuidelijk|\bdeel\b|\bstuk\b|\betappes?\b/i;
// The 36 stages are 561 km by the official site and up to about 650 by others. Two stages a day is the most the plan
// can hold, so under 18 days it is a part of the route.
const WHOLE_KM = { least: 450, most: 750 };
const WHOLE_DAYS = 18;

const positive = (n: number | undefined): number | undefined => (n !== undefined && Number.isFinite(n) && n > 0 ? n : undefined);

/** A goal with only answers gets the requirements that belong to them. */
function requirementsOf(goal: TrainingGoal): GoalRequirement[] {
  const kind = goalKindOf(goal);
  return goal.requirements.length > 0 || !kind ? goal.requirements : requirementsFromDetails(kind, goalDetailsOf(goal));
}

function totalsOf(goal: TrainingGoal): { days?: number; km?: number } {
  const requirements = requirementsOf(goal);
  const details = goalDetailsOf(goal);
  const amount = (kind: GoalRequirement['kind']) => positive(requirements.find((r) => r.kind === kind && r.scope !== 'PER_DAY')?.target?.amount);
  const days = amount('eventDays') ?? positive(details.days) ?? (goal.execution === 'stages' ? undefined : amount('consecutiveDays'));
  return { days: days === undefined ? undefined : Math.max(1, Math.round(days)), km: amount('distance') ?? positive(details.distanceKm) };
}

/** Your answer first, then the name you gave the goal, unless its numbers say that it cannot be the whole route. */
export function stageRouteOf(goal: TrainingGoal | undefined, answers: unknown): StageRoute {
  if (!goal) return 'own';
  const answer = isRecord(answers) ? answers[goal.id] : undefined;
  if (isStageRouteAnswer(answer) && answer.name === goal.name) return answer.route;
  const unsure = APP_NAME.test(goal.name) || (GTA_NAME.test(goal.name) && !GR5_NAME.test(goal.name));
  if ((!GR5_NAME.test(goal.name) && !unsure) || OTHER_PART.test(goal.name)) return 'own';
  const { days, km } = totalsOf(goal);
  if ((km !== undefined && (km < WHOLE_KM.least || km > WHOLE_KM.most)) || (days !== undefined && days < WHOLE_DAYS)) return 'own';
  return unsure && km === undefined ? 'own' : 'gr5';
}

/** The trek you came from (`goalId`), also one that waits for closing. Otherwise the active trek that leaves first, or a paused one. */
export function stagesTrek(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string, goalId?: string | null): TrainingGoal | undefined {
  const asked = goalId ? listedGoals(goals, ladderGoalIds, today, { withOpenClosing: true }).find(({ goal }) => goal.id === goalId) : undefined;
  const kind = asked && effectiveGoalKind(asked.goal, asked.isMain);
  return kind && isTrekKind(kind) ? asked.goal : activeTreks(goals, ladderGoalIds, today)[0] ?? journeyTrekGoal(goals, ladderGoalIds, today)?.goal;
}

export interface OwnDayRow {
  key: 'time' | 'distance' | 'up' | 'down';
  need: number;
  /** Your best of the last eight weeks. Undefined for the distance, which is only shown. */
  best?: number;
}

type MissingAnswer = 'days' | 'distance' | 'up' | 'down' | 'date';

export interface OwnTrek {
  days?: number;
  start?: string;
  end?: string;
  /** The day of the trek that is today, from 1. */
  dayNow?: number;
  /** The average day, and the heavy day you set yourself. Empty while the route is not filled in. */
  average: OwnDayRow[];
  heavy: OwnDayRow[];
  /** The whole trek, as far as you filled it in. */
  total: { km?: number; up?: number; down?: number };
  missing: MissingAnswer[];
}

// More days than this is a slip of the finger: the screen asks for the number again.
const MOST_DAYS = 200;

const ROUTE: [RouteKind, OwnDayRow['key']][] = [['distance', 'distance'], ['elevationGain', 'up'], ['elevationLoss', 'down']];

function dayRows(requirements: GoalRequirement[], flat: { up: boolean; down: boolean }, average: boolean, logs: SessionLog[], today: string): OwnDayRow[] {
  const value = (kind: RouteKind) => (average ? averageDayValue : typicalDayValue)(requirements, kind)?.value.amount;
  const amounts = Object.fromEntries(ROUTE.map(([kind, key]) => [key, value(kind) ?? (key !== 'distance' && flat[key as 'up' | 'down'] ? 0 : undefined)])) as Record<'distance' | 'up' | 'down', number | undefined>;
  const { distance, up, down } = amounts;
  const best = new Map(routeDayRows(requirements, logs, today).map((r) => [r.key, r.best]));
  return [
    ...(distance ? [{ key: 'distance' as const, need: distance }] : []),
    // Without the climb and the descent the norm gives too short a day.
    ...(distance && up !== undefined && down !== undefined ? [{ key: 'time' as const, need: estimatedHikingMinutes(distance, up, down), best: best.get('tijd') ?? 0 }] : []),
    ...(up ? [{ key: 'up' as const, need: up, best: best.get('stijgen') ?? 0 }] : []),
    ...(down ? [{ key: 'down' as const, need: down, best: best.get('dalen') ?? 0 }] : []),
  ];
}

/** The days of a trek of your own, from what the goal holds. It never makes up a stage: the days have no places. */
export function ownTrek(goal: TrainingGoal, logs: SessionLog[], today: string): OwnTrek {
  const given = requirementsOf(goal);
  const details = goalDetailsOf(goal);
  const filled = totalsOf(goal).days;
  const days = filled !== undefined && filled <= MOST_DAYS ? filled : undefined;
  // An older goal has its days only as days in a row; without the count of the trek it has no average day.
  const requirements: GoalRequirement[] = days && !given.some((r) => r.kind === 'eventDays' && r.target) ? [...given.filter((r) => r.kind !== 'eventDays'), { id: 'own-days', kind: 'eventDays', scope: 'TOTAL_EVENT', target: { amount: days, unit: 'days' } }] : given;
  const start = goal.targetDate;
  const total = (kind: RouteKind) => requirements.find((r) => r.kind === kind && r.scope !== 'PER_DAY' && r.target)?.target?.amount;
  // Zero metres that you filled in is an answer.
  const flat = { up: (total('elevationGain') ?? details.gainM) === 0, down: (total('elevationLoss') ?? details.lossM) === 0 };
  const missing: MissingAnswer[] = [
    ...(days ? [] : ['days' as const]),
    ...(total('distance') ? [] : ['distance' as const]),
    ...(total('elevationGain') || flat.up ? [] : ['up' as const]),
    ...(total('elevationLoss') || flat.down ? [] : ['down' as const]),
    ...(start ? [] : ['date' as const]),
  ];
  const end = start && days ? addDays(start, days - 1) : undefined;
  const dayNow = start && end && today >= start && today <= end ? ownDays(start, days).findIndex((d) => d.date === today) + 1 : undefined;
  return {
    ...(days ? { days } : {}), ...(start ? { start } : {}), ...(end ? { end } : {}), ...(dayNow ? { dayNow } : {}),
    total: { km: total('distance'), up: total('elevationGain'), down: total('elevationLoss') },
    average: days ? dayRows(requirements, flat, true, logs, today) : [],
    heavy: days && hasTrainingDay(requirements) ? dayRows(requirements, flat, false, logs, today) : [],
    missing,
  };
}

/** Every day of the trek, with a date once you have a day of departure. */
export function ownDays(start: string | undefined, days: number | undefined): { day: number; date?: string }[] {
  return Array.from({ length: days ?? 0 }, (_, i) => ({ day: i + 1, ...(start ? { date: addDays(start, i) } : {}) }));
}

/** The link to a trek screen, for this trek. Without the goal the screen shows the trek that leaves first. */
export const trekLink = (to: string, goalId: string | undefined): string => (goalId && (to === '/etappes' || to === '/onderweg') ? `${to}?doel=${encodeURIComponent(goalId)}` : to);

/** How many empty places come before the first day, in weeks from Monday. */
export const leadingBlanks = (start: string | undefined): number => (start ? isoWeekday(start) - 1 : 0);
