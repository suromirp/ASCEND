import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { journeyTrekGoal, shelterOfGoal, SHELTER_ADVICE, type TrekShelter } from '../../../engine/route/trekShelter';
import { todayISO } from '../../../utils/dates';

// Where you sleep on the trek (huts, tent or both) and the departure day; the reisplanner,
// packing list and goal header follow the same choice.
export function useTrekShelter(): { shelter: TrekShelter; departure?: string } {
  const { trainingGoals, goalMilestones } = useAppData();
  const today = todayISO();
  return useMemo(() => {
    const pick = journeyTrekGoal(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), today);
    if (!pick) return { shelter: SHELTER_ADVICE };
    return { shelter: shelterOfGoal(pick.goal, pick.isMain), ...(pick.goal.status === 'active' ? { departure: pick.goal.targetDate } : {}) };
  }, [trainingGoals, goalMilestones, today]);
}
