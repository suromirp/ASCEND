// Strategy, guardrails and availability live in one stored record: they are read and written together and need no
// index.

type ProgressionStyle = 'conservative' | 'balanced' | 'aggressive' | 'custom';

export interface TrainingStrategyProfile {
  progressionStyle: ProgressionStyle;
  strengthProtection: 'low' | 'normal' | 'high';
  planningFlexibility: 'strict' | 'normal' | 'flexible';
  missedSessionPreference: 'prefer_move' | 'balanced' | 'prefer_skip';
  legHeavySpacingMode: 'strict' | 'balanced' | 'flexible' | 'custom';
  legHeavySpacingHours?: number;
  /**
   * How eager the planner is to put a second session on a day that has one. 'automatic' decides by the time budget of
   * the day (`dayHasRoomFor`), 'never' keeps one session per day.
   */
  sameDayPairingPreference: 'automatic' | 'always' | 'only_if_useful' | 'never';
}

type GuardrailMode = 'block' | 'warn' | 'allow';

/** Only the guardrails you can set. A rule that always holds is never a row here. */
export interface TrainingGuardrail {
  id: string;
  ruleId: string;
  mode: GuardrailMode;
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

/**
 * Three numbers because a day has no sharp end: preferred plus soft flex is the ceiling the planner uses, the hard
 * maximum is for days that really stop at a time.
 */
export interface DailyTimeBudget {
  preferredMinutes: number;
  softFlexMinutes: number;
  hardMaximumMinutes?: number;
}

export interface TrainingAvailability {
  allowedDays: Weekday[];
  dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>>;
  /** Absent means on. Off keeps the budget stored, but the planner ignores the minutes. */
  dailyTimeBudgetEnabled?: boolean;
  longSessionDays: Weekday[];
  temporaryExceptions: { date: string; reason: string; available: boolean; maxDurationMin?: number }[];
}

export interface GoalEngineConfig {
  strategy: TrainingStrategyProfile;
  guardrails: TrainingGuardrail[];
  availability: TrainingAvailability;
  /**
   * Set on every write, absent until the first edit. A review of the strength block uses it to see that something
   * changed since the block started.
   */
  updatedAt?: string;
}

/** The parts the planning run reads. */
export type PlanningConfig = Partial<Pick<GoalEngineConfig, 'availability' | 'strategy'>>;

export const DEFAULT_GOAL_ENGINE_CONFIG: GoalEngineConfig = {
  strategy: {
    progressionStyle: 'balanced',
    strengthProtection: 'normal',
    planningFlexibility: 'normal',
    missedSessionPreference: 'balanced',
    legHeavySpacingMode: 'balanced',
    sameDayPairingPreference: 'automatic',
  },
  guardrails: [],
  availability: {
    allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
    dailyTimeBudget: {},
    longSessionDays: [],
    temporaryExceptions: [],
  },
};
