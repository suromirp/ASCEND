import { useMemo } from 'react';
import { stageRouteOf, stagesTrek } from '../../../engine/route/trekStages';
import type { StageRoute } from '../../../models/routePlan';
import type { TrainingGoal } from '../../../models/goals';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';

// The trek of the trek screens and the route it follows. `goalId` is the goal you came from; without it the same trek
// as the packing list and the Reisplanner.
export function useStagesTrek(goalId?: string | null): { goal: TrainingGoal | undefined; route: StageRoute } {
  const { trainingGoals, goalMilestones, settings } = useAppData();
  const today = todayISO();
  return useMemo(() => {
    const goal = stagesTrek(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), today, goalId);
    return { goal, route: stageRouteOf(goal, settings.stageRoutes) };
  }, [trainingGoals, goalMilestones, settings.stageRoutes, today, goalId]);
}
