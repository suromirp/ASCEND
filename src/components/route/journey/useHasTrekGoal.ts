import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { hasTrekGoal } from '../../../engine/goals/journeyAccess';
import { todayISO } from '../../../utils/dates';

// Whether the user has a goal that is a trek.
export function useHasTrekGoal(): boolean {
  const { trainingGoals, goalMilestones } = useAppData();
  const today = todayISO();
  return useMemo(
    () => hasTrekGoal(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), today),
    [trainingGoals, goalMilestones, today],
  );
}
