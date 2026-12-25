// A weekly priority between goals. The weights are a heuristic of our own. It is read only, and never shown as a
// share of your training time.

import type { FeasibilityAssessment, GoalFocus, GoalFocusReason } from '../../models/feasibility';
import type { GapStatus } from '../../models/capability';

const BASE_POINTS = 10;
const MAX_URGENCY_POINTS = 30;
const TAPER_PHASE_POINTS = 15;
const MAX_TRAINABLE_GAP_POINTS = 30;
const MAX_USER_PRIORITY_POINTS = 20;

const FEASIBILITY_PRESSURE_POINTS: Record<FeasibilityAssessment['status'], number> = {
  on_track: 5,
  challenging: 15,
  unlikely: 25,
  insufficient_data: 10,
};

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function urgencyPoints(daysToGoal: number | undefined): number {
  if (daysToGoal === undefined) return 0;
  // A straight ramp that ends at the goal. An explainable heuristic, not a validated curve.
  return clamp(MAX_URGENCY_POINTS - daysToGoal / 7, 0, MAX_URGENCY_POINTS);
}

function trainableGapPoints(criticalGapStatuses: GapStatus[]): number {
  const points = criticalGapStatuses.reduce((sum, status) => {
    if (status === 'major_gap') return sum + 10;
    if (status === 'gap') return sum + 5;
    return sum;
  }, 0);
  return clamp(points, 0, MAX_TRAINABLE_GAP_POINTS);
}

export interface GoalFocusInputs {
  goalId: string;
  feasibility: FeasibilityAssessment;
  // Critical gaps of this goal only; other gaps never drive the priority.
  criticalGapStatuses: GapStatus[];
  // Left out for a goal without a date.
  daysToGoal?: number;
  isTapering: boolean;
  // From 0 to 1. Left out means you gave no preference, and none is invented.
  userPriority?: number;
  asOf: string;
}

/** Not normalised yet: that only makes sense over all active goals together, see normalizeGoalFocusScores. */
export function computeGoalFocus(inputs: GoalFocusInputs): GoalFocus {
  const { goalId, feasibility, criticalGapStatuses, daysToGoal, isTapering, userPriority, asOf } = inputs;

  const reasons: GoalFocusReason[] = [{ component: 'base', points: BASE_POINTS }];

  const urgency = urgencyPoints(daysToGoal);
  if (urgency > 0) reasons.push({ component: 'urgency', points: urgency });

  if (isTapering) reasons.push({ component: 'phase', points: TAPER_PHASE_POINTS });

  const feasibilityPressure = FEASIBILITY_PRESSURE_POINTS[feasibility.status];
  reasons.push({ component: 'feasibilityPressure', points: feasibilityPressure });

  const trainableGap = trainableGapPoints(criticalGapStatuses);
  if (trainableGap > 0) reasons.push({ component: 'trainableGap', points: trainableGap });

  if (userPriority !== undefined) {
    reasons.push({ component: 'userPriority', points: clamp(userPriority, 0, 1) * MAX_USER_PRIORITY_POINTS });
  }

  const score = reasons.reduce((sum, r) => sum + r.points, 0);

  return { goalId, score, normalizedPct: 0, reasons, asOf };
}

/**
 * In the sum of points a main goal could still be outvoted by an urgent one. goalArbiter.ts#arbitrateContestedSlot
 * reads this first, ahead of the ranking.
 */
export function isExplicitPrimaryGoal(focus: GoalFocus | undefined): boolean {
  return focus?.reasons.some((r) => r.component === 'userPriority' && r.points >= MAX_USER_PRIORITY_POINTS) ?? false;
}

/** A share between your own goals, never a percentage of training time. */
export function normalizeGoalFocusScores(list: GoalFocus[]): GoalFocus[] {
  const total = list.reduce((sum, g) => sum + g.score, 0);
  if (total <= 0) return list.map((g) => ({ ...g, normalizedPct: 0 }));
  return list.map((g) => ({ ...g, normalizedPct: (g.score / total) * 100 }));
}
