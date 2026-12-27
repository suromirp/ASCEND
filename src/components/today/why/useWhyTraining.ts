import { useMemo } from 'react';
import { whyOfSession, type WhyOfTraining } from '../../../engine/today/why/whyOfSession';
import type { SessionTemplate } from '../../../models/training';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';

export function useWhyTraining(template: SessionTemplate | undefined, sessionId: string | undefined): WhyOfTraining | undefined {
  const { program, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, settings } = useAppData();
  const today = todayISO();
  return useMemo(
    () => whyOfSession(template, sessionId, { program, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, settings }, today),
    [template, sessionId, today, program, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, settings],
  );
}
