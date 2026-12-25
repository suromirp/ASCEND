// The goal model the app uses. The older `Objective` shapes stay in models/objectives.ts so that old exports still
// open; storage/goals/goalMigration.ts converts them.

import type { MeasuredValue } from './units';
import type { MilestoneRequirement, MilestoneStatus } from './objectives';

export type TerrainContext =
  // Running and hiking.
  | 'road' | 'flat_trail' | 'uneven_trail' | 'mountain' | 'technical'
  // Cycling, which shares 'road'.
  | 'gravel' | 'mtb_trail' | 'indoor'
  // A hike in the snow.
  | 'snow'
  | 'unknown';

// The span over which the target of a requirement is measured.
type RequirementScope = 'SINGLE_EVENT' | 'PER_DAY' | 'TOTAL_EVENT' | 'CONSECUTIVE_DAYS';

export interface GoalRequirement {
  id: string;
  /**
   * 'eventDays' is the number of walking or riding days of a route (scope TOTAL_EVENT, unit 'days'); it turns route
   * totals into a typical day. Without a target it means several days, number unknown: then the totals are never
   * compared with a single session.
   */
  kind: 'distance' | 'elevationGain' | 'elevationLoss' | 'duration' | 'targetTime'
      | 'packWeight' | 'consecutiveDays' | 'eventDays' | 'manual';
  scope: RequirementScope;
  /** Absent for 'manual'. */
  target?: MeasuredValue;
  /** A plain string on purpose: disciplines are content, so a new one needs no change of the model. */
  discipline?: string;
  context?: TerrainContext;
}

/** One unbroken push, or stages with time at home in between. Absent: a goal of one day, or an older goal. */
export type GoalExecution = 'continuous' | 'stages';

/** The numbers and sources per kind are in data/goalKinds.ts. */
export const GOAL_KIND_IDS = [
  'trek_hut', 'trek_tent', 'day_hike', 'mountaineering', 'run_race', 'trail', 'bike', 'triathlon', 'stronger', 'fit',
] as const;
export type GoalKindId = (typeof GOAL_KIND_IDS)[number];

/**
 * 'top' is the main goal with a full taper, 'voortop' is important with a short taper, 'verkenning' is taking part as
 * training without a taper.
 */
export const GOAL_PRIORITIES = ['top', 'voortop', 'verkenning'] as const;
export type GoalPriority = (typeof GOAL_PRIORITIES)[number];

export type TrekShelter = 'hut' | 'tent' | 'both';

/**
 * What the user filled in. data/goalKinds.ts says which fields belong to a kind; `readGoalDetails` drops a damaged
 * field.
 */
export interface GoalDetails {
  /** For example '10k', 'ultra' or 'cols'. */
  variant?: string;
  /** Total of the goal. */
  distanceKm?: number;
  /** Total climb. */
  gainM?: number;
  /** Total descent. */
  lossM?: number;
  /** Number of days of a goal that takes several. */
  days?: number;
  /** Backpack. */
  packKg?: number;
  /** Where you sleep. An older goal has 'hut' or 'tent' and never 'both'. */
  shelter?: TrekShelter;
  /** Only true when you chose it yourself. A goal on huts without it gets the question once (`needsShelterCheck`). */
  shelterChosen?: true;
  highestPointM?: number;
  sleepingPointM?: number;
  /** Expected time of the goal day or the race. */
  expectedMinutes?: number;
  /** Target time for running. */
  targetMinutes?: number;
  /** A condition: the last lift or the last bus of a day hike. */
  timeLimitMinutes?: number;
  /** A condition: the cutoff of a trail run. */
  cutoffMinutes?: number;
  /** Luggage on the bike. */
  baggageKg?: number;
  /** How many days in a row you practise at home; overrides the number of the kind. */
  homeDaysInRow?: number;
  strengthTargets?: { exercise: string; kg: number; reps: number }[];
  /** Your own aim for staying fit; absent means the guideline. */
  weeklyMinutes?: number;
  strengthDays?: number;
}

/**
 * The closing of a goal, only after your Akkoord. The result is a field on the goal: the log stays as it is and
 * `logId` only points at it. `minutes` has seconds as a fraction. `next` is 'onward' when another goal was ahead of
 * you. `recovery` holds three inclusive days, and is absent when the goal was not started or the recovery had passed.
 */
export type GoalClosingOutcome = 'done' | 'cut_short' | 'not_started';
/** 'later' is no longer offered but occurs in stored goals. 'direction' is "Fit blijven", 'stop' is "Niets plannen". */
export type GoalClosingNext = 'goal' | 'later' | 'direction' | 'stop' | 'onward';
export interface GoalClosing {
  outcome: GoalClosingOutcome;
  minutes?: number;
  logId?: string;
  daysDone?: number;
  closedAt: string;
  next: GoalClosingNext;
  recovery?: { from: string; noHardUntil: string; until: string };
}

interface TrainingGoalBase {
  id: string;
  name: string;
  requirements: GoalRequirement[];
  execution?: GoalExecution;
  /** Old field, only read to convert it to `priority` (`deriveGoalKind`). */
  planRole?: 'main' | 'secondary' | 'track';
  /**
   * The goal made by the quick choice for a half or full marathon, so it keeps its place when its name follows the
   * distance.
   */
  marathonSlot?: true;
  kind?: GoalKindId;
  details?: GoalDetails;
  priority?: GoalPriority;
  /**
   * Only true when you chose the label or accepted it; the migration never sets it. A 'verkenning' gets its race in
   * the plan only with this. One that came from the old "alleen volgen" lacks it and stays without anchor and block.
   */
  priorityChosen?: boolean;
  /** A taper shorter than the advice, set when you accepted it to solve a conflict with another goal. */
  taperDays?: number;
  /**
   * Pairs of dates ("first|second") whose conflict you accepted ("Toch allebei"). When one goal moves the pair
   * differs, so the notice returns.
   */
  conflictAccepted?: string[];
  /**
   * The place in the list on the Ascend tab, lower is higher. An order, not an importance: it only decides who gives
   * way between goals with the same label. Without it the goal stands in the order of storage.
   */
  order?: number;
  /** Only on a goal you closed. */
  closing?: GoalClosing;
  /**
   * After your Akkoord the plan goes on past this main goal, although you did not close it: the day it had then. With
   * another day it counts again (engine/goals/mainGoal.ts#planPassed).
   */
  passedDate?: string;
  createdAt: string;
  updatedAt: string;
}

/** The type makes an active goal without a target date impossible. */
export type TrainingGoal =
  | (TrainingGoalBase & { status: 'active'; targetDate: string })
  | (TrainingGoalBase & { status: 'paused' | 'completed' | 'archived'; targetDate?: string });

export interface GoalMilestone {
  /** Stable slug, never derived from the order. */
  id: string;
  goalId: string;
  /** For display only; the identity is `id`. */
  order: number;
  title: string;
  requirement: MilestoneRequirement;
}

/** Append-only. */
export interface GoalMilestoneProgress {
  id: string;
  goalId: string;
  milestoneId: string;
  clearedDate: string;
  sourceSessionLogId?: string;
  note?: string;
}

export type { MilestoneStatus };
