// Cycling has its own rules because it bears no weight and has almost no eccentric load. It never sets a pace,
// because speed on a bike says little without route, wind and equipment.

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

export interface CyclingSpecialistInputs {
  decision: ProgressionDecision;
  plannedSessionId: string;
  // Absent when there is no real target: nothing is made up.
  candidateDurationMinutes?: number;
}

export function proposeCyclingPrescription(inputs: CyclingSpecialistInputs): TrainingPrescriptionCandidate {
  const { decision, plannedSessionId, candidateDurationMinutes } = inputs;
  const state = decision.state;

  // True in every state, so it overrides the profile of the template.
  const stressProfileOverride =
    state === 'reduce' || state === 'recover'
      ? { intensity: 'low' as const, impact: 'none' as const, eccentricLoad: 'none' as const }
      : { impact: 'none' as const, eccentricLoad: 'none' as const };

  // Scales only a real target, and never makes one up for a taper.
  const durationMinutes =
    state === 'taper' && decision.taperReductionFactor !== undefined && candidateDurationMinutes !== undefined
      ? candidateDurationMinutes * (1 - decision.taperReductionFactor)
      : candidateDurationMinutes;

  return {
    plannedSessionId,
    role: roleForState(state),
    stressProfileOverride,
    targetDuration: durationMinutes !== undefined ? { amount: durationMinutes, unit: 'min' } : undefined,
    generatedBy: ['engine/specialists/cycling.ts', decision.ruleId],
    reason: decision.reason,
  };
}
