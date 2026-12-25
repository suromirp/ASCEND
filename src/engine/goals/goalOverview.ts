// Only puts the engines together for the screen; every calculation and every rule stays in its own file.

import type { TrainingGoal } from '../../models/goals';
import type { CapabilityEvidence, CapabilityGap } from '../../models/capability';
import type { TrainingAvailability, TrainingGuardrail } from '../../models/goalEngineConfig';
import type { FeasibilityAssessment, GoalFocus } from '../../models/feasibility';
import { computeDemand } from './demand';
import { computeCapabilityEstimate } from './capability';
import { computeCapabilityGaps } from '../planning/gap';
import { computeFeasibility } from './feasibility';
import { computeGoalFocus, normalizeGoalFocusScores } from './goalFocus';
import { TAPER_WINDOW_DAYS } from './goalArbiter';
import { daysBetween } from '../../utils/dates';

export interface GoalOverview {
  goal: TrainingGoal;
  gaps: CapabilityGap[];
  feasibility: FeasibilityAssessment;
  focus: GoalFocus;
}

/** Only active goals have a date to judge against. Another goal is skipped and never gets an invented one. */
export function computeActiveGoalOverviews(
  goals: TrainingGoal[],
  allEvidence: CapabilityEvidence[],
  availability: TrainingAvailability,
  guardrails: TrainingGuardrail[],
  asOf: string,
): GoalOverview[] {
  const activeGoals = goals.filter((g): g is TrainingGoal & { status: 'active'; targetDate: string } => g.status === 'active');

  const partial = activeGoals.map((goal) => {
    const demands = computeDemand(goal.requirements);
    const estimates = demands.map((d) => computeCapabilityEstimate(d.key, allEvidence, asOf, d.demand.unit));
    const gaps = computeCapabilityGaps(demands, estimates);
    const daysToGoal = daysBetween(asOf, goal.targetDate);
    // The same rounding as goalRoute.ts#weeksUntil.
    const weeksRemaining = Math.ceil(daysToGoal / 7);
    const isTapering = daysToGoal >= 0 && daysToGoal <= TAPER_WINDOW_DAYS;

    const feasibility = computeFeasibility({ goalId: goal.id, gaps, weeksRemaining, availability, guardrails });
    const criticalGapStatuses = gaps.filter((g) => g.criticality === 'critical').map((g) => g.status);
    const focus = computeGoalFocus({ goalId: goal.id, feasibility, criticalGapStatuses, daysToGoal, isTapering, asOf });

    return { goal, gaps, feasibility, focus };
  });

  const normalizedFoci = normalizeGoalFocusScores(partial.map((p) => p.focus));
  return partial.map((p, i) => ({ ...p, focus: normalizedFoci[i] }));
}
