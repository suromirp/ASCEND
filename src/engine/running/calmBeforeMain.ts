// The days before your main goal. The plan ends on its day, so it has no block of its own (raceBlock.ts), and the program
// holds the day instead. Pure.

import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import { isRaceGoal } from '../goals/goalLabels';
import { isTrek } from '../planning/trekPhases';
import { withWalkBefore } from '../planning/walkBeforeMain';
import { calmGoalDaysOn } from './calmGoalDays';

/** The program with the days of the main goal that every planning run and proposal reads: the walk before a trek and the calm days. */
export const withQuietDays = (program: Program, goals: readonly TrainingGoal[], milestones: readonly Pick<GoalMilestone, 'goalId'>[], mainGoalId: string | undefined, settings: { walkBeforeMain?: unknown; calmGoalDays?: unknown }, today: string): Program =>
  withCalmBefore(withWalkBefore(program, goals, milestones, settings, today), goals, mainGoalId, settings, today);

/** The program with the day of the main goal the last days are calm before. Without your Akkoord, or without that day ahead, the field goes. */
export function withCalmBefore(program: Program, goals: readonly TrainingGoal[], mainGoalId: string | undefined, settings: { calmGoalDays?: unknown }, today: string): Program {
  const { calmBefore: _old, ...rest } = program;
  void _old;
  const main = calmGoalDaysOn(settings) ? goals.find((g) => g.id === mainGoalId) : undefined;
  return main?.status === 'active' && main.targetDate && main.targetDate > today && (isRaceGoal(main) || isTrek(main)) ? { ...rest, calmBefore: main.targetDate } : rest;
}
