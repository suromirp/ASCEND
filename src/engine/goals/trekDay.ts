// What a day of your trek asks of your training: the hours and the metres the longest training hike grows to, and
// whether two hiking days in a row belong in the plan. The screens and the planner read the same numbers from here.
// Decision: ascend-admin/docs/decisions/2026-12-23-your-route-decides-the-hikes.md. Pure.

import { TREK_HIKE_LIMITS } from '../../data/trekLadder';
import type { GoalDetails, GoalKindId, GoalRequirement, TrainingGoal } from '../../models/goals';
import type { TrekDay } from '../../models/program';
import { MOUNTAIN_KINDS } from '../forge/muscles/mountainMuscles';
import { goalDetailsOf, goalKindOf } from './goalLabels';
import { dayShareOf, requirementsFromDetails } from './goalReadiness';
import { estimatedHikingMinutes, typicalDayValue, type RouteKind } from './goalRoute';
import { packWeightOf } from './gr5Profile';

export interface TrekDemand {
  /** An ordinary day of the trek, or the training day you chose yourself. Walking time without breaks. */
  dayMinutes: number;
  dayUp: number;
  dayDown: number;
  /** The most days in a row. */
  days: number;
  /** What the longest training hike grows to when there is time enough. */
  hike: TrekDay;
  /** Whether that hike is as long and as high as the day itself. A goal of one long day asks only a part of it. */
  covers: { minutes: boolean; metres: boolean };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const roundTo = (v: number, step: number) => Math.round(v / step) * step;
const positive = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);

// Zero metres that you filled in is an answer: a flat route.
const metresOf = (requirements: GoalRequirement[], kind: RouteKind, filledIn: number | undefined): number | undefined =>
  positive(typicalDayValue(requirements, kind)?.value.amount) ?? (filledIn === 0 ? 0 : undefined);

const inRow = (requirements: GoalRequirement[], details: GoalDetails, kind: string | undefined): number | undefined => {
  if (kind === 'day_hike') return 1;
  const amount = (of: GoalRequirement['kind']) => positive(requirements.find((r) => r.kind === of)?.target?.amount);
  // A trip in stages has a longest stage, and that is what your legs must be ready for.
  const days = amount('consecutiveDays') ?? amount('eventDays') ?? positive(details.days);
  return days === undefined ? (kind === 'mountaineering' ? 2 : undefined) : Math.max(1, Math.round(days));
};

/** The same for a goal that is stored or drafted. */
export const trekDemandOf = (goal: TrainingGoal): TrekDemand | undefined => trekDemand(goalKindOf(goal), goalDetailsOf(goal), goal.requirements);

/**
 * From the answers of a form, or of a goal. Undefined for another kind of goal, and while the route is not filled in: the
 * plan then keeps its written hikes. An older goal has no kind and only requirements.
 */
export function trekDemand(kind: GoalKindId | undefined, details: GoalDetails, given: GoalRequirement[] = []): TrekDemand | undefined {
  if (kind !== undefined && !MOUNTAIN_KINDS.has(kind)) return undefined;
  const requirements = given.length > 0 || !kind ? given : requirementsFromDetails(kind, details);
  const days = inRow(requirements, details, kind);
  const km = positive(typicalDayValue(requirements, 'distance')?.value.amount);
  const up = metresOf(requirements, 'elevationGain', details.gainM);
  const down = metresOf(requirements, 'elevationLoss', details.lossM);
  const oneDay = kind === 'day_hike' || kind === 'mountaineering' || days === 1;
  const own = oneDay ? positive(details.expectedMinutes) : undefined;
  // An empty field is not a flat route: without the climb and the descent the norm gives too short a day.
  const known = up !== undefined && down !== undefined;
  const dayMinutes = own ?? (km === undefined || !known ? undefined : estimatedHikingMinutes(km, up, down));
  if (days === undefined || !positive(dayMinutes) || dayMinutes === undefined) return undefined;
  const share = oneDay ? dayShareOf(dayMinutes) : 1;
  // A training hike ends where it began, so it goes down as far as up: the larger of both counts.
  // With a time of your own one of the two is enough.
  const climb = known ? Math.max(up, down) : up ?? down;
  const { minutes, metres } = TREK_HIKE_LIMITS.value;
  const hike: TrekDay = {
    minutes: clamp(roundTo(dayMinutes * share, 5), minutes.least, minutes.most),
    ...(climb === undefined ? {} : { metres: clamp(roundTo(climb * share, 50), metres.least, metres.most) }),
    days,
  };
  return { dayMinutes, dayUp: known ? up : 0, dayDown: known ? down : 0, days, hike, covers: { minutes: hike.minutes >= dayMinutes, metres: climb === undefined || (hike.metres ?? 0) >= climb } };
}

/** The pack of a goal of one day, in kg: what you filled in, or a day pack. The default of the ladder is a full tent. */
export function dayPackKg(goal: TrainingGoal | undefined): number | undefined {
  if (!goal || goalKindOf(goal) !== 'day_hike') return undefined;
  return positive(packWeightOf(goal.requirements)) ?? positive(goalDetailsOf(goal).packKg) ?? TREK_HIKE_LIMITS.value.dayPackKg;
}
