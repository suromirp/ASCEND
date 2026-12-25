// The training guide in the words of your goal (engine/today/guideWording.ts): "je tocht" only for a trek goal.

import { useMemo } from 'react';
import { getTrainingGuide, type TrainingDayGuide } from '../data/trainingGuide';
import { guideForGoal } from '../engine/today/guideWording';
import { hasTrekGoal } from '../engine/goals/journeyAccess';
import { todayISO } from '../utils/dates';
import { useAppData } from './AppDataContext';

export function useTrainingGuide(templateId: string): TrainingDayGuide | undefined {
  // Without goals (an empty device) there is no trek.
  const { trainingGoals = [], goalMilestones = [], templates = [] } = useAppData();
  const template = templates.find((t) => t.id === templateId);
  const trek = hasTrekGoal(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), todayISO());
  return useMemo(() => guideForGoal(getTrainingGuide(templateId, template), trek), [templateId, template, trek]);
}
