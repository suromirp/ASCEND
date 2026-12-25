// Combines capability, confidence, readiness, capacity and guardrails into one ProgressionDecision per CapabilityKey;
// all of them are calculated elsewhere and passed in.
// Capacity (has the base been built) and readiness (are you recovered now) stay two questions, and no single signal
// decides alone. CONSOLIDATE is a full state and not "not quite PROGRESS". One poor session never takes capability
// away: only 2 of the last 3 do.

import type { CapabilityEstimate, CapabilityDimension, CapabilityKey } from '../../../models/capability';
import type { TrainingGuardrail } from '../../../models/goalEngineConfig';
import type { SessionLog } from '../../../models/training';
import type { ProgressionDecision, ProgressionState } from '../../../models/progression';
import type { ReadinessBreakdown } from '../../goals/readiness';
import type { CapacityBreakdown } from '../../goals/capacity';
import { detectRecentSpike } from './progressionSpikes';

// Calibration values, not a validated formula. The band between them makes it less likely that a change of one point
// at the border flips the decision; the previous zone is not remembered.
const READINESS_RECOVER_THRESHOLD = 30;
const READINESS_CAUTION_THRESHOLD = 60;

// Guardrail rules about the rate of progression: a 'block' of the user on one of these turns 'progress' into
// 'consolidate', so a deadline never overrides a guardrail in silence.
const PROGRESSION_GUARDRAIL_RULE_IDS = new Set([
  'HEURISTIC-RUNNING-PROGRESSION-BANDS',
  'HEURISTIC-CYCLING-PROGRESSION-BANDS',
  'HEURISTIC-ELEVATION-PROGRESSION-BANDS',
  'HEURISTIC-PACK-WEIGHT-BANDS',
]);

// How much recent volume there is for this dimension. This is about capacity and not readiness, and it is a gate
// because more load needs a base.
function capacitySignalForDimension(dimension: CapabilityDimension, capacity: CapacityBreakdown): number {
  switch (dimension) {
    case 'aerobic_engine':
    case 'sustainable_output':
      return capacity.cardio;
    case 'endurance_duration':
    case 'multi_day_durability':
    case 'fatigue_resistance':
      return capacity.endurance;
    case 'mechanical_tolerance':
      return capacity.endurance;
    case 'ascent_capacity':
    case 'descent_tolerance':
      return capacity.climbing;
    case 'load_carriage':
      return capacity.packCapability;
    case 'strength':
      return capacity.strength;
    default:
      return capacity.overall;
  }
}

// Only what a SessionLog has: how it felt, RPE and the variant. A deviation in pace or heart rate from the target is
// not read here.
function isPoorResponse(log: SessionLog): boolean {
  if (log.subjectiveFeel === 'worse') return true;
  if (log.rpe !== undefined && log.rpe >= 9) return true;
  if (log.variant === 'minimum') return true;
  return false;
}

export interface ProgressionOrchestratorInputs {
  key: CapabilityKey;
  estimate: CapabilityEstimate;
  readiness: ReadinessBreakdown;
  /**
   * Required and without a default: a missing capacity read as all zero would mean "no recent exposure anywhere" and
   * turn every decision into consolidate.
   */
  capacity: CapacityBreakdown;
  guardrails?: TrainingGuardrail[];
  /**
   * Newest first, already filtered by the caller to the logs that matter for this key. The first 3 count for the poor
   * responses; all of them (ideally 30 days or more) for the check on one outsized session.
   */
  recentLogs?: SessionLog[];
  /**
   * How many 'progress' decisions in a row this key already had. The caller keeps count, because this function never
   * reads the history of decisions.
   */
  consecutiveProgressCount?: number;
}

export function computeProgressionDecision(inputs: ProgressionOrchestratorInputs): ProgressionDecision {
  const { key, estimate, readiness, capacity, guardrails = [], recentLogs = [], consecutiveProgressCount = 0 } = inputs;

  // Missing data is never read as poor capability, nor as a reason to progress.
  if (estimate.confidence === 'unknown') {
    return {
      key,
      state: 'assess',
      reason: 'Hier is nog te weinig over jou bekend, eerst gegevens verzamelen voordat er een voortgangsbeslissing valt.',
      ruleId: 'PRODUCT-ASSESS-INSUFFICIENT-DATA',
      poorResponsePattern: false,
      accumulationReviewDue: false,
    };
  }

  // The weaker of the two signals and not their average: a good recovery score must not hide a run of "worse than
  // normal", or the other way round.
  const recoverySignal = Math.min(readiness.recovery, readiness.subjectiveSignal);
  const dimensionSignal = capacitySignalForDimension(key.dimension, capacity);

  const recentThree = recentLogs.slice(0, 3);
  const poorCount = recentThree.filter(isPoorResponse).length;
  const poorResponsePattern = recentThree.length >= 2 && poorCount >= 2;
  const spikeSignal = detectRecentSpike(recentLogs);

  let state: ProgressionState;
  let reason: string;
  let ruleId: string;

  if (recoverySignal < READINESS_RECOVER_THRESHOLD) {
    state = 'recover';
    reason = `Herstelsignaal is laag (${recoverySignal}%), voorrang aan herstel boven verdere opbouw.`;
    ruleId = 'HEURISTIC-PROGRESSION-READINESS-GATE';
  } else if (poorResponsePattern) {
    // Repeated poor responses are a stronger sign than one: 'reduce' and not just 'consolidate'.
    state = 'reduce';
    reason = 'Meerdere recente sessies vielen zwaarder uit dan verwacht, belasting tijdelijk verlagen.';
    ruleId = 'HEURISTIC-POOR-RESPONSE-2-OF-3';
  } else if (estimate.trend === 'declining') {
    state = 'consolidate';
    reason = 'De trend hierin is dalend, huidige belasting vasthouden in plaats van opbouwen.';
    ruleId = 'HEURISTIC-PROGRESSION-TREND-GATE';
  } else if (spikeSignal.detected) {
    // The last session was already much longer than its own 30-day baseline. The body absorbs that first, before a
    // second progression comes on top.
    state = 'consolidate';
    reason = spikeSignal.reason!;
    ruleId = 'HEURISTIC-PROGRESSION-SPIKE-DETECTED';
  } else if (recoverySignal < READINESS_CAUTION_THRESHOLD || dimensionSignal < READINESS_CAUTION_THRESHOLD) {
    state = 'consolidate';
    reason = recoverySignal < dimensionSignal
      ? `Je herstel is nog niet stevig genoeg (${recoverySignal}%) om verder op te bouwen.`
      : `Nog niet genoeg recente opbouw in dit gebied (${dimensionSignal}%) om verder te gaan.`;
    ruleId = 'HEURISTIC-PROGRESSION-READINESS-GATE';
  } else if (estimate.confidence === 'low') {
    state = 'assess';
    reason = 'Nog te weinig over jou bekend hierover, eerst meer bevestiging verzamelen.';
    ruleId = 'PRODUCT-ASSESS-INSUFFICIENT-DATA';
  } else if (estimate.confidence === 'medium') {
    state = 'consolidate';
    reason = 'Nog niet genoeg bekend voor een volgende stap, huidige belasting vasthouden.';
    ruleId = 'HEURISTIC-PROGRESSION-CONFIDENCE-GATE';
  } else {
    state = 'progress';
    reason = 'Genoeg bekend, een stabiele of stijgende trend en goed herstel ondersteunen een volgende stap.';
    ruleId = 'HEURISTIC-PROGRESSION-CONFIDENCE-GATE';
  }

  if (state === 'progress') {
    const blocked = guardrails.some((g) => g.mode === 'block' && PROGRESSION_GUARDRAIL_RULE_IDS.has(g.ruleId));
    if (blocked) {
      state = 'consolidate';
      reason = `${reason} Een ingestelde grens blokkeert verdere opbouw op dit moment.`;
      ruleId = 'PRODUCT-GUARDRAIL-BLOCK';
    }
  }

  const accumulationReviewDue = state === 'progress' && consecutiveProgressCount + 1 >= 3;

  // This signal never forces a step back: `state` stays 'progress', and only the reason says that it is a moment to
  // check.
  const finalReason = accumulationReviewDue
    ? `${reason} Dit is de derde opeenvolgende stap, een natuurlijk controlemoment om samen te checken of dit tempo nog goed voelt, geen automatische terugschaling.`
    : reason;

  return { key, state, reason: finalReason, ruleId, poorResponsePattern, accumulationReviewDue };
}

// This function never returns 'taper': that depends on how near the date of the goal is and not on capability or
// readiness.
