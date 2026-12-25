// A coarse category with a bottleneck and an explanation, never a success percentage: this model is not a validated
// predictor. One large critical gap is never averaged away by something you are good at.

import type { CapabilityGap, GapStatus } from '../../models/capability';
import type { TrainingAvailability, TrainingGuardrail } from '../../models/goalEngineConfig';
import type { FeasibilityAssessment } from '../../models/feasibility';
import { capabilityKeyLabel } from '../../data/baselineQuestions';

// Weeks until the goal. Starting values of our own, not a validated formula.
const TIGHT_RUNWAY_WEEKS = 4;
const GENEROUS_RUNWAY_WEEKS = 8;
// Only for a goal without a date, which has no weeks to project.
const FALLBACK_MIN_ALLOWED_DAYS = 4;

// Closing a major gap takes repeated long sessions, not only calendar weeks. A starting estimate, not a validated
// number.
const MIN_LONG_SESSION_EXPOSURES_FOR_MAJOR_GAP = 6;

const GAP_SEVERITY: Record<GapStatus, number> = {
  exceeds: 0,
  meets: 0,
  near: 1,
  gap: 2,
  major_gap: 3,
  // Unknown is never treated as a shortage, so it stays outside the ranking.
  unknown: -1,
};

/**
 * Projects how many long sessions the remaining weeks give. A goal without a date has no weeks to project, so there
 * it only asks whether the weekly pattern is workable.
 */
export function hasSufficientAvailability(weeksRemaining: number | undefined, availability: TrainingAvailability): boolean {
  if (weeksRemaining === undefined) {
    return availability.allowedDays.length >= FALLBACK_MIN_ALLOWED_DAYS && availability.longSessionDays.length >= 1;
  }
  const projectedLongSessionExposures = Math.floor(Math.max(0, weeksRemaining)) * availability.longSessionDays.length;
  return availability.allowedDays.length >= 1 && projectedLongSessionExposures >= MIN_LONG_SESSION_EXPOSURES_FOR_MAJOR_GAP;
}

function worstOf(gaps: CapabilityGap[]): CapabilityGap | undefined {
  const known = gaps.filter((g) => g.status !== 'unknown');
  if (known.length === 0) return undefined;
  return known.reduce((worst, g) => (GAP_SEVERITY[g.status] > GAP_SEVERITY[worst.status] ? g : worst));
}

export interface FeasibilityInputs {
  goalId: string;
  /** The gaps of this goal only. Only critical ones can become the bottleneck. */
  gaps: CapabilityGap[];
  /** Left out for a goal without a date: then time never limits the status. */
  weeksRemaining?: number;
  availability: TrainingAvailability;
  guardrails: TrainingGuardrail[];
}

export function computeFeasibility(inputs: FeasibilityInputs): FeasibilityAssessment {
  const { goalId, gaps, weeksRemaining, availability, guardrails } = inputs;
  const criticalGaps = gaps.filter((g) => g.criticality === 'critical');

  // Nothing critical means there is nothing to judge, not that all is well: 'on_track' would claim a check that never
  // took place.
  if (criticalGaps.length === 0) {
    return {
      goalId,
      status: 'insufficient_data',
      confidence: 'unknown',
      explanation: 'Dit doel vraagt nog niets concreets van je, er is niets om de haalbaarheid tegen af te zetten.',
    };
  }

  const allUnknown = criticalGaps.every((g) => g.status === 'unknown');
  if (allUnknown) {
    return {
      goalId,
      status: 'insufficient_data',
      bottleneck: criticalGaps.length === 1 ? criticalGaps[0].key : undefined,
      confidence: 'unknown',
      explanation: 'Nog te weinig over jou bekend om de haalbaarheid van dit doel te beoordelen, geen tekortkoming, gewoon een kwestie van tijd.',
    };
  }

  const worst = worstOf(criticalGaps);
  // A known gap exists here, because allUnknown is false.
  const severity = worst ? GAP_SEVERITY[worst.status] : 0;
  const sufficientAvailability = hasSufficientAvailability(weeksRemaining, availability);

  let status: FeasibilityAssessment['status'];
  if (severity <= 1) {
    status = 'on_track';
  } else if (weeksRemaining === undefined) {
    // A real gap, but no date to run out of time for.
    status = 'challenging';
  } else if (weeksRemaining < TIGHT_RUNWAY_WEEKS) {
    status = 'unlikely';
  } else if (severity === 3 && !(weeksRemaining >= GENEROUS_RUNWAY_WEEKS && sufficientAvailability)) {
    // A major gap needs both enough weeks and enough room to train to count as challenging.
    status = 'unlikely';
  } else {
    status = 'challenging';
  }

  const blockingGuardrail = guardrails.find((g) => g.mode === 'block');
  const bestPossiblePreparation = buildBestPossiblePreparation(status, worst, sufficientAvailability, blockingGuardrail);

  return {
    goalId,
    status,
    bottleneck: worst?.key,
    confidence: worst?.confidence ?? 'unknown',
    explanation: worst?.explanation ?? 'Geen specifiek knelpunt gevonden.',
    bestPossiblePreparation,
  };
}

function buildBestPossiblePreparation(
  status: FeasibilityAssessment['status'],
  worst: CapabilityGap | undefined,
  sufficientAvailability: boolean,
  blockingGuardrail: TrainingGuardrail | undefined,
): string | undefined {
  if (status === 'on_track' || !worst) return undefined;

  const parts = [`Regelmatig en gericht trainen op ${capabilityKeyLabel(worst.key)} brengt dit doel dichter bij haalbaar.`];

  if (!sufficientAvailability) {
    parts.push('Meer beschikbare trainingsdagen, of een vaste dag voor een langere sessie, zou de haalbaarheid ook verbeteren.');
  }
  if (status === 'unlikely' && blockingGuardrail) {
    // A build-up outside your own limits is only named here, never applied automatically.
    parts.push('Een agressievere opbouw buiten je ingestelde grenzen zou dit doel dichterbij kunnen brengen, maar wordt nooit automatisch toegepast.');
  }
  return parts.join(' ');
}
