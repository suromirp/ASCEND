// One ProgressionDecision per CapabilityKey that any active goal needs now. It only combines the engines for demand,
// capability and progression, and holds no rule of its own.

import type { TrainingGoal } from '../../../models/goals';
import type { CapabilityEvidence, CapabilityKey } from '../../../models/capability';
import type { TrainingGuardrail } from '../../../models/goalEngineConfig';
import type { SessionLog } from '../../../models/training';
import type { ProgressionDecision } from '../../../models/progression';
import type { ReadinessBreakdown } from '../../goals/readiness';
import type { CapacityBreakdown } from '../../goals/capacity';
import { computeDemand } from '../../goals/demand';
import { computeCapabilityEstimate, keyId } from '../../goals/capability';
import { computeProgressionDecision } from './progressionOrchestrator';
import { applyTaperOverride } from '../../goals/goalArbiter';
import { daysBetween } from '../../../utils/dates';

export function activeGoalDemandKeys(goals: TrainingGoal[]): CapabilityKey[] {
  const keys: CapabilityKey[] = [];
  const seen = new Set<string>();
  for (const goal of goals) {
    if (goal.status !== 'active') continue;
    for (const demand of computeDemand(goal.requirements)) {
      const id = keyId(demand.key);
      if (!seen.has(id)) {
        seen.add(id);
        keys.push(demand.key);
      }
    }
  }
  return keys;
}

// The nearest deadline of an active goal that needs this key, so the taper holds per key and not for everything. A
// goal past its date is left out, or it would hide one that is still to come.
function nearestGoalDaysToGoal(goals: TrainingGoal[], key: CapabilityKey, asOf: string): number | undefined {
  let nearest: number | undefined;
  for (const goal of goals) {
    if (goal.status !== 'active') continue;
    const demandsKey = computeDemand(goal.requirements).some((d) => keyId(d.key) === keyId(key));
    if (!demandsKey) continue;
    const days = daysBetween(asOf, goal.targetDate);
    if (days < 0) continue;
    if (nearest === undefined || days < nearest) nearest = days;
  }
  return nearest;
}

export function computeProgressionDecisionsForKeys(
  keys: CapabilityKey[],
  allEvidence: CapabilityEvidence[],
  readiness: ReadinessBreakdown,
  capacity: CapacityBreakdown,
  guardrails: TrainingGuardrail[],
  /**
   * Newest first and not filtered per key: every key reads the same recent history, because this layer does not know
   * which log belongs to which key.
   */
  recentLogs: SessionLog[],
  asOf: string,
  /** Active goals, so the taper can start near the date of a goal. */
  goals: TrainingGoal[],
): Map<string, ProgressionDecision> {
  const decisions = new Map<string, ProgressionDecision>();
  for (const key of keys) {
    const estimate = computeCapabilityEstimate(key, allEvidence, asOf);
    const decision = computeProgressionDecision({
      key,
      estimate,
      readiness,
      capacity,
      guardrails,
      recentLogs,
      // There is no store with earlier decisions, so this is always 0 and never guessed.
      consecutiveProgressCount: 0,
    });
    const daysToGoal = nearestGoalDaysToGoal(goals, key, asOf);
    decisions.set(keyId(key), applyTaperOverride(decision, daysToGoal));
  }
  return decisions;
}
