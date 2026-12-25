// RULE-RUN-SPIKE-001: a session 10% or more above the longest run of the previous 30 days is a sign of risk. It is
// not a medical limit and not the way progress is computed.

import type { ProgressionDecision, ProgressionState } from '../../../models/progression';
import type { TrainingPrescriptionCandidate, SessionRole } from '../../../models/prescription';

function roleForState(state: ProgressionState): SessionRole {
  switch (state) {
    case 'progress':
      return 'key';
    case 'consolidate':
      return 'support';
    case 'reduce':
      return 'maintenance';
    case 'recover':
      return 'recovery';
    case 'taper':
      return 'maintenance';
    case 'assess':
      return 'assessment';
  }
}

export interface RunningSpecialistInputs {
  decision: ProgressionDecision;
  plannedSessionId: string;
  // In km. Without both numbers the rule stays silent.
  recentLongestSessionKm?: number;
  candidateDistanceKm?: number;
}

export function proposeRunningPrescription(inputs: RunningSpecialistInputs): TrainingPrescriptionCandidate {
  const { decision, plannedSessionId, recentLongestSessionKm, candidateDistanceKm } = inputs;

  let state = decision.state;
  let reason = decision.reason;
  const generatedBy = ['engine/specialists/running.ts', decision.ruleId];
  const evidenceRefs: string[] = [];
  let distanceKm = candidateDistanceKm;

  const spikeFlagged =
    recentLongestSessionKm !== undefined &&
    candidateDistanceKm !== undefined &&
    recentLongestSessionKm > 0 &&
    candidateDistanceKm >= recentLongestSessionKm * 1.1;

  if (spikeFlagged) {
    evidenceRefs.push('E-RUN-PROG-001');
    generatedBy.push('RULE-RUN-SPIKE-001');
    // Capped at the safe step instead of blocked, and never called progress.
    distanceKm = recentLongestSessionKm * 1.1;
    if (state === 'progress') {
      state = 'consolidate';
      reason = `${reason} Voorgestelde afstand lag ≥10% boven de langste duurloop van de afgelopen 30 dagen, als risicosignaal afgetopt op een kleinere stap.`;
    }
  }

  // Scales only a real target, and never makes one up for a taper.
  if (state === 'taper' && decision.taperReductionFactor !== undefined && distanceKm !== undefined) {
    distanceKm = distanceKm * (1 - decision.taperReductionFactor);
  }

  const stressProfileOverride =
    state === 'reduce' || state === 'recover' ? { intensity: 'low' as const } : undefined;

  return {
    plannedSessionId,
    role: roleForState(state),
    stressProfileOverride,
    targetDistance: distanceKm !== undefined ? { amount: distanceKm, unit: 'km' } : undefined,
    generatedBy,
    reason,
    evidenceRefs: evidenceRefs.length > 0 ? evidenceRefs : undefined,
  };
}
