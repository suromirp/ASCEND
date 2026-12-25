// The older goal shapes: the definition (`Objective`) apart from the append-only record of what was cleared
// (`MilestoneProgress`), so an edit never rewrites what you earned. models/goals.ts replaces them.

/** A milestone can accept several kinds of activity: cardio and hiking build the same base. */
export type MilestoneActivityType = 'cardio' | 'hiking' | 'strength';

export type MilestoneRequirement =
  | { kind: 'duration'; activityType: MilestoneActivityType | MilestoneActivityType[]; minMinutes: number }
  // Climb (`minMeters`) and descent (`minLossMeters`) are apart because they build at their own pace. At least one is
  // expected; the type does not enforce it.
  | { kind: 'elevation'; minMeters?: number; minLossMeters?: number }
  | { kind: 'distance'; minKm: number }
  | { kind: 'distanceAndElevation'; minKm: number; minMeters: number; minLossMeters?: number }
  | { kind: 'backpack'; minWeightKg: number; minKm?: number }
  | { kind: 'consecutiveDays'; days: number }
  | { kind: 'manual' };

interface MilestoneDefinition {
  id: string;
  objectiveId: string;
  order: number;
  /** For example "750 D+". */
  title: string;
  requirement: MilestoneRequirement;
}

export interface Objective {
  id: string;
  /** For example "GR5 / ALPINE READINESS". */
  name: string;
  description?: string;
  /** ISO date. */
  targetDate?: string;
  /** Distance of the whole trip. */
  targetDistanceKm?: number;
  milestones: MilestoneDefinition[];
}

/** Append-only: a milestone is cleared when one of these exists. */
export interface MilestoneProgress {
  id: string;
  objectiveId: string;
  milestoneId: string;
  /** ISO date. */
  clearedDate: string;
  sourceSessionLogId?: string;
  note?: string;
}

export type MilestoneStatus = 'completed' | 'current' | 'upcoming' | 'future';
