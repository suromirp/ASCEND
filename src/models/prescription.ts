// The template holds the base stress profile, a prescription can override a part of it for one session. Read the
// result through `resolveEffectiveStressProfile`.

import type { MeasuredValue } from './units';
import type { TerrainContext } from './goals';

export type LoadLevel = 'none' | 'light' | 'moderate' | 'heavy';

export interface SessionStressProfile {
  lowerBodyLoad: LoadLevel;
  impact: LoadLevel;
  /** Load of going downhill. */
  eccentricLoad: LoadLevel;
  intensity: 'low' | 'moderate' | 'high';
  /**
   * Needed to see two sessions on one day get in each other's way (engine/planning/concurrentTraining.ts). Absent
   * means no signal on this axis, never 'none'.
   */
  upperBodyLoad?: LoadLevel;
  cardioLoad?: LoadLevel;
  // No recovery time in hours here: there is no formula with evidence behind it. The readiness engine measures real
  // recovery instead.
}

/** On the prescription and not on the template: the same template is 'key' in a peak block and 'support' earlier. */
export type SessionRole = 'key' | 'support' | 'maintenance' | 'recovery' | 'optional' | 'assessment';

export interface TrainingPrescription {
  id: string;
  /** The only direction of this relation: PlannedSession has no field that points back. */
  plannedSessionId: string;
  role: SessionRole;
  /** A layer over the base profile of the template. */
  stressProfileOverride?: Partial<SessionStressProfile>;
  targetDuration?: MeasuredValue;
  targetDistance?: MeasuredValue;
  targetPaceRange?: { min: MeasuredValue; max: MeasuredValue };
  targetHrZone?: string;
  targetRpe?: number;
  elevationGain?: MeasuredValue;
  elevationLoss?: MeasuredValue;
  packWeight?: MeasuredValue;
  context?: TerrainContext;
  generatedBy: string[];
  reason: string;
  evidenceRefs?: string[];
  createdAt: string;
}

/** A draft without id and date; the module that stores it adds those. */
export type TrainingPrescriptionCandidate = Omit<TrainingPrescription, 'id' | 'createdAt'>;
