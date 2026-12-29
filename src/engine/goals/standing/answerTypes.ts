// What "Je stand" shows: one answer, one or two sentences, one picture or one next step, and at most three rows.

import type { TrainingGoal } from '../../../models/goals';
import type { IllnessEpisode } from '../../../models/illness';
import type { InjuryNote } from '../../../models/injury';
import type { LeavePeriod } from '../../../models/leave';
import type { PlanChangeProposal } from '../../../models/planChange';
import type { Program } from '../../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import type { Advice } from '../../today/adviceShared';
import type { DirectionId } from '../../../data/directions';
import type { Adherence } from '../../route/onCourse';
import type { ExpectedTime } from '../runGoalView';
import type { GoalReadiness } from '../goalReadiness';

export type PictureColor = 'run' | 'strength' | 'mountain' | 'progress' | 'warning';

/** The small picture in a row. */
export type RowPicture =
  | { kind: 'bars'; shares: number[]; color: PictureColor }
  | { kind: 'part'; share: number; color: PictureColor }
  | { kind: 'split'; share: number }
  | { kind: 'legs'; level: number; warn: boolean };

interface RowTarget { to: string; from?: true }

export interface AnswerRow {
  id: string;
  question: string;
  answer: string;
  picture?: RowPicture;
  target?: RowTarget;
}

interface LiftBar { name: string; now: string; share: number; was?: number }

export type AnswerPicture =
  | { kind: 'line'; sport: 'run' | 'mountain'; label: string; values: (number | null)[]; planned: number; startLabel: string; endLabel: string; axis: { start: string; end: string }; now?: { index: number; label: string }; goal?: number }
  | { kind: 'time'; from: number; width: number; mark: number; goal: string; lo: string; hi: string; out: boolean }
  | { kind: 'lifts'; lifts: LiftBar[]; note: string }
  | { kind: 'weeks'; label: string; minutes: number[]; asks: number }
  | { kind: 'days'; done: boolean[]; today: number };

export type AnswerStep =
  | { kind: 'advice'; label: string; adviceId: string }
  | { kind: 'recover'; label: string; worse?: string }
  | { kind: 'go'; label: string; to: string; jumpTo?: string };

export interface GoalAnswer {
  /** Which answer this is, for the tests and the app map. */
  state: string;
  answer: string;
  line: string;
  warn?: boolean;
  picture?: AnswerPicture;
  step?: AnswerStep;
}

export interface GoalStanding extends GoalAnswer {
  name: string;
  when?: string;
  rows: AnswerRow[];
}

/** One exercise in Forge: its value now and six weeks ago, and for how many weeks it did not go up. */
export interface LiftFact {
  name: string;
  sessions: number;
  unit: 'kg' | 'reps';
  now: number;
  then?: number;
  stuckWeeks: number;
}

/** Without a goal: the counted minutes of the weeks, this week last, each with what that week asked. */
export interface DirectionWeeks {
  id: DirectionId;
  label: string;
  target: number;
  weeks: { minutes: number; target: number; light: boolean; /** A holiday or being ill in it: it says nothing about keeping it up. */ off: boolean }[];
}

export interface StandingInputs {
  today: string;
  program: Program | null | undefined;
  plannedSessions: readonly PlannedSession[];
  logs: readonly SessionLog[];
  templates: readonly SessionTemplate[];
  /** The goal that steers, first in the list of Ascend. */
  goal?: TrainingGoal;
  /** A goal behind you that waits for closing, when nothing else steers. */
  closing?: TrainingGoal;
  direction?: DirectionWeeks;
  adherence: Adherence;
  readiness?: GoalReadiness;
  expected?: ExpectedTime;
  lifts: readonly LiftFact[];
  strengthOn: boolean;
  legs: { level: 0 | 1 | 2; warn: boolean };
  restWeek: boolean;
  advice: readonly Pick<Advice, 'id' | 'ruleId'>[];
  injuries: readonly InjuryNote[];
  illness?: IllnessEpisode[];
  leave?: LeavePeriod[];
  planChangeLog: readonly PlanChangeProposal[];
  openDraft?: string;
  reentryWeeks?: unknown;
  /** False when you never want to hear about the gap to your goal time. */
  gapShown?: boolean;
}
