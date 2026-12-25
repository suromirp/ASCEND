// Never looks at which goal it is, so every goal gets the same curve and differs only in its demands.

import type { Criticality, GapStatus } from '../../models/capability';
import type { SpecificityRampBand } from '../../models/weeklyPrescription';

/**
 * ASCEND_HEURISTIC(SPECIFICITY-RAMP-BANDS): 21 days must match `TAPER_WINDOW_DAYS` in `goalArbiter.ts`. A goal date
 * that has passed still counts as taper, because there is nothing left to build toward.
 */
export function computeSpecificityRampBand(daysToGoal: number): SpecificityRampBand {
  if (daysToGoal <= 21) return 'taper';
  if (daysToGoal <= 42) return 'specific';
  if (daysToGoal <= 84) return 'build';
  return 'base';
}

export interface SpecificityWeightInputs {
  // Undefined when this goal never asks for the key.
  criticality: Criticality | undefined;
  gapStatus: GapStatus | undefined;
  band: SpecificityRampBand;
}

/**
 * ASCEND_HEURISTIC(SPECIFICITY-RAMP-WEIGHT): a first estimate, not a validated formula. Only a critical key gets
 * more weight as the goal comes closer, and a clear gap adds a little.
 * The taper keeps the weight of 'specific': which sessions exist must stop shifting once the volume goes down.
 */
export function computeSpecificityWeight(inputs: SpecificityWeightInputs): number {
  if (inputs.criticality !== 'critical') return 1.0;

  // 'specific' and 'taper' share this value on purpose.
  const bandWeight = inputs.band === 'base' ? 1.0 : inputs.band === 'build' ? 1.15 : 1.35;
  const gapBump = inputs.gapStatus === 'major_gap' || inputs.gapStatus === 'gap' ? 0.1 : 0;
  return bandWeight + gapBump;
}
