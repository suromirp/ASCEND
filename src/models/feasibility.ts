import type { CapabilityKey, Confidence } from './capability';

/** One row per planned session and goal it serves; a session that serves several goals has several rows. */
export interface SessionContribution {
  plannedSessionId: string;
  goalId: string;
  capabilityKeys: CapabilityKey[];
}

type GoalFocusReasonComponent = 'base' | 'urgency' | 'phase' | 'feasibilityPressure' | 'trainableGap' | 'userPriority';

export interface GoalFocusReason {
  component: GoalFocusReasonComponent;
  points: number;
}

/** A relative weekly priority between your own active goals. Never show it as a share of training time or load. */
export interface GoalFocus {
  goalId: string;
  score: number;
  normalizedPct: number;
  reasons: GoalFocusReason[];
  asOf: string;
}

// A model calibrated by the app, not a validated predictor, so never a percentage of success.
type FeasibilityStatus = 'on_track' | 'challenging' | 'unlikely' | 'insufficient_data';

export interface FeasibilityAssessment {
  goalId: string;
  status: FeasibilityStatus;
  /**
   * The worst of the critical gaps, also when it is small; strength elsewhere cannot average it out. Absent when there
   * is no critical gap, or when there are several and none is known.
   */
  bottleneck?: CapabilityKey;
  confidence: Confidence;
  explanation: string;
  bestPossiblePreparation?: string;
}
