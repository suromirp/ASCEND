// What a proposal of the planning run asks, shows and leaves behind (horizonPlan.ts).

import type { LengthRow } from '../../engine/planning/changeCounts';
import type { EngineEvent, PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import type { Program } from '../../models/program';
import type { TrainingGoal, GoalMilestone } from '../../models/goals';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { PlanningConfig, Weekday } from '../../models/goalEngineConfig';
import type { syncProgramHorizon, AppSettings } from '../core/database';
import type { FixedRaceDay } from '../../engine/goals/fixedRaceDays';
import type { HorizonDiff } from '../../engine/goals/horizonChange';
import type { GoalConflict } from '../../engine/goals/goalConflicts';
import type { FirstPlanText } from '../../engine/planning/firstPlan';
import type { DurationScope } from '../../engine/planning/substitutions';
import type { LongRunWeek } from '../../engine/running/raceBuildUpOffer';
import type { RaceLeadIn } from '../../engine/running/raceLeadIn';
import type { ProposalPoint } from '../../engine/running/steadyRuns';
import type { PlannedHike } from '../../engine/planning/trekRoute';
import type { RoadPart } from './roadPlan';
import type { WeekendPart } from './weekendConsent';

export interface HorizonChangeInput {
  title: string;
  // Why, in one plain line for every item.
  why: string;
  explanation: string;
  trigger: EngineEvent;
  // The heading when no training moves and only lengths change, instead of "hoeft niet te veranderen".
  sameDays?: string;
  settings?: Partial<AppSettings>;
  // Your training time per day and two trainings a day, which the planning run reads too.
  engineConfig?: PlanningConfig;
  // The goals as they would be.
  goals?: TrainingGoal[];
  // Items of the proposal itself, such as a sport that is switched off. They are applied first, with their lock,
  // before the planning run.
  startItems?: PlanChangeItem[];
  // The program as it would be, for a rest week you train through or a repeated week.
  program?: Program;
  weekendsToo?: true; // The smaller hiking weekends may ride along (weekendConsent.ts).
  // Trainings of yours that keep their length: they get it as a fixed length, so the new load of the week passes
  // them by.
  pinMinutes?: { id: string; minutes: number }[];
  // Lines that come before those of the planning run.
  notes?: string[];
  // The preparation of a race takes its lines from the difference itself.
  leadIn?: RaceLeadIn;
  // Lines of the change itself about another length, climb or pack, and the trainings they name. Any other training that
  // gets another length is added (lengthChanges.ts).
  lengths?: string[];
  lengthIds?: string[];
  // Only for an app that was empty. A device that already has a program never gets this.
  firstPlan?: FirstPlanExtras;
  // A direction that changes how often you train strength: the active block follows in its number per week, and
  // `keepFirst` moves to the front. The templates and the split stay yours, unless the change names the trainings
  // themselves in `ids`.
  strengthBlock?: { sessionsPerWeek: number; keepFirst: string[]; ids?: { templateIds: string[]; splitType: string } };
  // Your answer about a race day you fixed whose goal goes (`asksRaces`): the days that go too, or none when they
  // stay. Without an answer they stay.
  dropRaces?: string[];
  // The ones that stay.
  keepRaces?: string[];
}

interface FirstPlanExtras {
  milestones: GoalMilestone[];
  // Null when you train without strength.
  strategy: StrengthProgramStrategy | null;
  allowedDays: Weekday[];
  // The rest day this plan is laid out for, so the sync does not lay it out again.
  restDay: number;
  // With this the lines about the week come from the preview itself, instead of from `notes`.
  text?: FirstPlanText;
}

export interface HorizonPlan extends WeekendPart, RoadPart {
  input: HorizonChangeInput;
  proposal: PlanChangeProposal;
  notes: string[];
  /** The ones that say that the plan does not get you ready, for a screen that shows them as a warning. */
  reach?: string[];
  // Some of the notes say what a trek changes, so they do not all name what stays.
  trekNotes?: true;
  // Trainings that only get another length: by date for two weeks, then per kind (lengthChanges.ts).
  lengths: string[];
  // The trainings behind those lines, to count them (changeCounts.ts).
  lengthRows?: LengthRow[];
  // Of `proposal.changes`, the trainings whose minutes stay as you see them now (changeCounts.ts#sameLengthIds).
  unseen?: string[];
  // Of `proposal.changes`, the ones about a training and not about a stored rest row.
  trainings: HorizonDiff['trainings'];
  counts: HorizonDiff['counts'];
  // Goals that come too close together because of this change. `withAcceptedConflicts` keeps both and
  // `withResolvedConflicts` takes the suggestion; each gives a new input for `computeHorizonPlan`.
  conflicts?: GoalConflict[];
  // Race days you fixed that lose their goal by this change, until `dropRaces` answers it.
  asksRaces?: FixedRaceDay[];
  // The program the proposal was made against. Another one at "Akkoord" means that the plan changed in between.
  programWas?: string;
  // The duration registers of the change, so the proposal shows the same minutes as Week after "Akkoord".
  registers?: DurationScope;
  // Every mountain hike of the plan after "Akkoord", for a screen that draws the road to a trek.
  road?: PlannedHike[];
  programAfter?: Program; // As it is after "Akkoord", because the minutes depend on it.
  longRuns?: LongRunWeek[]; // Toward your races, for the picture in a proposal about them.
  // What changes with the mark and the source of the rule behind it, above the list.
  points?: ProposalPoint[];
  // One sentence about the hikes of a beginner that get another length, beside the summary.
  hikes?: string;
}

// What undo puts back, read right before the write and not at the preview.
export interface HorizonRestore {
  settings?: Partial<AppSettings>;
  config?: PlanningConfig;
  goals: TrainingGoal[];
  newGoalIds: string[];
  program?: Program;
  // Undo puts `program` back only while the stored program is still this one.
  programAfter?: Program;
  strategies?: StrengthProgramStrategy[];
}

export interface HorizonDeps {
  // Sets the registers from what is stored, never from a preview: that passes its registers to the run itself.
  prime?: () => Promise<void>;
  // The planning run after "Akkoord"; tests pass one that fails.
  sync?: typeof syncProgramHorizon;
  // Leaves the approval for the smaller hiking weekends out.
  keepWeekends?: boolean;
  // The goal to work out the road to (roadPlan.ts).
  roadTo?: string;
}

export type HorizonApplyResult =
  | { status: 'stale' }
  // Everything is back as it was.
  | { status: 'failed' }
  // 'partial' means half done while putting it back failed too: the notice then shows what did change, with undo.
  | { status: 'applied' | 'unchanged' | 'partial'; before: PlannedSession[]; addedIds: string[]; restore: HorizonRestore };

export type HorizonApplyStatus = HorizonApplyResult['status'] | 'pending';
