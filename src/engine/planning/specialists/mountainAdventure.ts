// Climbing, descending and pack weight are separate axes here. Progress in one says nothing about another, so there
// is no single harder or easier.

import type { CapabilityDimension } from '../../../models/capability';
import type { ProgressionDecision, ProgressionState } from '../../../models/progression';
import type { TrainingPrescriptionCandidate, SessionRole, LoadLevel } from '../../../models/prescription';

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

export interface MountainAdventureSpecialistInputs {
  decision: ProgressionDecision;
  plannedSessionId: string;
  // Absent when there is no real target: nothing is made up.
  candidateElevationGainM?: number;
  candidateElevationLossM?: number;
  candidatePackWeightKg?: number;
}

function dimensionOverride(dimension: CapabilityDimension, state: ProgressionState): Partial<{ eccentricLoad: LoadLevel; lowerBodyLoad: LoadLevel }> | undefined {
  // Descending trains through eccentric load, apart from climbing.
  if (dimension === 'descent_tolerance' && state === 'progress') {
    return { eccentricLoad: 'heavy' };
  }
  // A heavier pack loads the legs more on any terrain.
  if (dimension === 'load_carriage' && state === 'progress') {
    return { lowerBodyLoad: 'heavy' };
  }
  return undefined;
}

export function proposeMountainAdventurePrescription(inputs: MountainAdventureSpecialistInputs): TrainingPrescriptionCandidate {
  const { decision, plannedSessionId, candidateElevationGainM, candidateElevationLossM, candidatePackWeightKg } = inputs;
  const state = decision.state;

  const baseOverride = state === 'reduce' || state === 'recover' ? { intensity: 'low' as const } : {};
  const specificOverride = dimensionOverride(decision.key.dimension, state);
  const stressProfileOverride = { ...baseOverride, ...specificOverride };

  // A taper lowers the volume, so only climbing and descending. The pack belongs to the event itself and keeps its
  // weight.
  const taperScale =
    state === 'taper' && decision.taperReductionFactor !== undefined ? 1 - decision.taperReductionFactor : 1;
  const elevationGainM = candidateElevationGainM !== undefined ? candidateElevationGainM * taperScale : undefined;
  const elevationLossM = candidateElevationLossM !== undefined ? candidateElevationLossM * taperScale : undefined;

  return {
    plannedSessionId,
    role: roleForState(state),
    stressProfileOverride: Object.keys(stressProfileOverride).length > 0 ? stressProfileOverride : undefined,
    elevationGain: elevationGainM !== undefined ? { amount: elevationGainM, unit: 'm_elevation_gain' } : undefined,
    elevationLoss: elevationLossM !== undefined ? { amount: elevationLossM, unit: 'm_elevation_loss' } : undefined,
    packWeight: candidatePackWeightKg !== undefined ? { amount: candidatePackWeightKg, unit: 'kg' } : undefined,
    generatedBy: ['engine/specialists/mountainAdventure.ts', decision.ruleId],
    reason: decision.reason,
  };
}
