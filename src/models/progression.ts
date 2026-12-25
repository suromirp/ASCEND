// The outcome of engine/forge/program/progressionOrchestrator.ts, where capability, readiness and guardrails meet.

import type { CapabilityKey } from './capability';

/** 'consolidate' and 'taper' are states of their own, not a weak 'progress' or a kind of 'reduce'. */
export type ProgressionState = 'progress' | 'consolidate' | 'reduce' | 'recover' | 'taper' | 'assess';

export interface ProgressionDecision {
  key: CapabilityKey;
  state: ProgressionState;
  reason: string;
  ruleId: string;
  /** Two of the last three sessions went poorly. One bad session never changes capability on its own. */
  poorResponsePattern: boolean;
  /** Three times 'progress' in a row for one key: a moment to look, not a reason to stop. */
  accumulationReviewDue: boolean;
  /** Only when `applyTaperOverride` made this a taper: the share of the volume that goes, 0 to 1. */
  taperReductionFactor?: number;
}
