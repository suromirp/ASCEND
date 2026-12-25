import { useAppData } from '../../state/AppDataContext';
import { phaseGoalAhead } from '../../engine/planning/trekPhases';
import { weeksUntil } from '../../engine/goals/goalRoute';
import { formatDateNL, todayISO } from '../../utils/dates';
import { mainGoal as findMainGoal } from '../../engine/goals/mainGoal';

export function useSeasonHeader(): { title: string; line?: string } {
  const { trainingGoals, goalMilestones, settings } = useAppData();
  const today = todayISO();
  const ahead = phaseGoalAhead(trainingGoals, goalMilestones, today, settings);
  const goalDate = ahead?.date;
  const ladder = new Set(goalMilestones.map((m) => m.goalId));
  const mainGoal = findMainGoal(trainingGoals, ladder);
  const weeksLeft = goalDate ? weeksUntil(today, goalDate) : undefined;
  return {
    title: ahead?.name ?? mainGoal?.name ?? 'Je jaar',
    line: goalDate ? `${formatDateNL(goalDate)} · nog ${weeksLeft} ${weeksLeft === 1 ? 'week' : 'weken'}` : undefined,
  };
}
