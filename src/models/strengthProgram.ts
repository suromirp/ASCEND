// One row per strength block: frequency, split, focus and timing. Finished blocks are kept. What a session consists
// of lives on SessionTemplate, which a block only refers to by id.

type StrengthProgramSource = 'macrofactor_workouts' | 'manual' | 'future_provider';

type StrengthProgramStatus = 'active' | 'ending' | 'completed' | 'archived';

export interface StrengthProgramStrategy {
  id: string;
  source: StrengthProgramSource;
  startDate: string;
  plannedEndDate?: string;
  plannedBlockWeeks?: number;
  sessionsPerWeek: number;
  /**
   * A plain string on purpose: splits are content. The wizard writes a `BlockLayout`
   * (engine/forge/program/blockLayout.ts).
   */
  splitType: string;
  /** Strength templates in the order in which new sessions cycle through them. */
  sessionTemplateIds: string[];
  notes?: string;
  /**
   * Minutes per training you chose (45, 60 or 75), and whether the trainings come from the rule. Absent on older
   * blocks; an unknown value is ignored on reading.
   */
  minutesPerSession?: number;
  generated?: boolean;
  /**
   * Weekdays the wizard chose, 0 is Monday, in the order of `sessionTemplateIds`. Only a preference: the planner
   * takes the day when the costs are equal, never against a hard rule. Absent means no preference.
   */
  preferredWeekdays?: number[];
  status: StrengthProgramStatus;
  createdAt: string;
  updatedAt: string;
}

/** A review is only a suggestion and never rewrites the active block. */
export type StrengthReviewTrigger =
  | 'block_ending_soon'
  | 'user_reported_schema_ended'
  | 'goal_added_or_changed'
  | 'goal_phase_changed'
  | 'availability_changed'
  | 'repeated_leg_conflicts'
  | 'injury_changed'
  | 'priority_changed';

/**
 * Advice about the block, never about single exercises. `rationale` says why it fits your goals and phase, not only
 * the numbers.
 */
export interface StrengthProgramRecommendation {
  id: string;
  /** The block under review; absent when there was none. */
  strategyId?: string;
  triggeredBy: StrengthReviewTrigger[];
  suggestedSessionsPerWeek: number;
  suggestedSplitType: string;
  suggestedBlockWeeks?: number;
  rationale: string;
  createdAt: string;
  resolvedAt?: string;
  resolution?: 'accepted' | 'dismissed';
}
