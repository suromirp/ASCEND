// What a week needs, never where it goes: no shape here has a date or weekday, because placing is the job of
// engine/planning/candidatePlacement.ts. Strength is absent on purpose: a StrengthProgramStrategy decides it, and
// here it only limits the room in the week.

import type { MeasuredValue } from './units';
import type { TerrainContext } from './goals';
import type { CapabilityKey } from './capability';
import type { ProgressionState } from './progression';

/**
 * The decision about this week, apart from `ProgressionDecision`, which is about one capability. 'keep' is a reasoned
 * state, not a default. 'replace' keeps count and volume but asks another kind of session, such as a hike with a pack
 * instead of a long run.
 */
export type WeeklyPrescriptionDecision = 'keep' | 'progress' | 'consolidate' | 'reduce' | 'replace' | 'taper';

/**
 * Bands instead of a number of days: a number changes every day, so no week could ever be kept. 'taper' starts
 * exactly at TAPER_WINDOW_DAYS; the other limits are a heuristic, not validated.
 */
export type SpecificityRampBand = 'base' | 'build' | 'specific' | 'taper';

export interface WeeklyPrescriptionLine {
  id: string;
  /**
   * The same for the same purpose in every week, derived and never a new id (`slotIdFor`): comparing with last week
   * depends on it.
   */
  slotId: string;
  primaryKey: CapabilityKey;
  /**
   * The goals that shaped this target, for the record only. Which goal wins when they differ is decided earlier
   * (`resolveWeeklyCapabilityDemand`).
   */
  goalIds: string[];
  targetSessionCount: number;
  /**
   * Ranges, because a week has room; one session gets a single number later
   * (engine/planning/weeklyPrescriptionEngine.ts).
   */
  targetDuration?: { min: MeasuredValue; max: MeasuredValue };
  targetDistance?: { min: MeasuredValue; max: MeasuredValue };
  elevationGain?: { min: MeasuredValue; max: MeasuredValue };
  elevationLoss?: { min: MeasuredValue; max: MeasuredValue };
  /** Never a range: the pack of the event is one number. */
  packWeight?: MeasuredValue;
  targetRpe?: number;
  context?: TerrainContext;
  /** Ids of the templates that can fill this line. Duration, stress and exercises stay on the template. */
  candidateTemplateIds: string[];
  decision: WeeklyPrescriptionDecision;
  reason: string;
  ruleId: string;
  /** Copied from the `ProgressionDecision` this line was made from; it is not calculated again here. */
  sourceProgressionState: ProgressionState;
  /** The multiplier used this week, for the record only. */
  specificityWeight: number;
}

export interface WeeklyPrescription {
  id: string;
  /** Monday, like `PlannedSession.weekStartDate`. */
  weekStartDate: string;
  lines: WeeklyPrescriptionLine[];
  /** The active strength block at that moment, to explain why there was less room. Absent when there is none. */
  strengthConstraintSnapshot?: { strategyId: string; sessionsPerWeek: number };
  /** What the calculation was based on, for the record only. Never use it to skip the calculation. */
  skeletonSignature: string;
  consecutiveKeepWeeks: number;
  /** The skeleton has not changed for so long that it deserves a look. It never forces a change. */
  reviewDue: boolean;
  specificityRampBand: SpecificityRampBand;
  /** Days to each goal at that moment, for the record only: the calculation reads `goal.targetDate` itself. */
  goalSnapshot: { goalId: string; daysToGoal: number }[];
  generatedBy: string[];
  computedAt: string;
}
