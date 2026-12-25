// The goal for a skill: a step on a ladder of data/skillLadders.ts. It is no TrainingGoal on purpose, because that
// steers the planning. A skill has no date, plans nothing and never becomes the main goal, so the planner reads it
// nowhere.

export interface SkillGoal {
  id: string;
  name: string;
  /** A ladder of data/skillLadders.ts. */
  ladderId: string;
  /** Counts from 1, like `Exercise.ladder.step`. */
  targetStep: number;
  createdAt: string;
  updatedAt: string;
  /** You removed it. The cleared steps stay, and no log is touched. */
  removedAt?: string;
  /**
   * Only for the goal "Algemeen sterk met eigen gewicht". `ladderId` is then 'algemeen', which is no real ladder: an
   * older app hides the goal and keeps it unchanged. `targetStep` is 1.
   */
  general?: GeneralSkillGoal;
}

// This goal follows a few base ladders at once, without a target step. Progress counts against the step at the start.
interface GeneralSkillGoal {
  ladderIds: string[];
  /** ISO date, the local day of Akkoord. */
  startDate: string;
  /** The step per ladder at the start; 0 means no training on that ladder yet. */
  baseline: Record<string, number>;
}

/** One per step up to and including the target. Derived from the goal, never stored. */
export interface SkillStepMilestone {
  kind: 'skillStep';
  ladderId: string;
  step: number;
  exerciseId: string;
}

/** When a step was cleared. Append-only, so a cleared step stays cleared when the test or the ladder changes later. */
export interface SkillStepProgress {
  id: string;
  goalId: string;
  ladderId: string;
  step: number;
  /** The exercise of that step when it was cleared. */
  exerciseId: string;
  clearedDate: string;
}

/** The shape in storage (key `skillGoals`) and in a backup. */
export interface SkillGoalStore {
  goals: SkillGoal[];
  progress: SkillStepProgress[];
}
