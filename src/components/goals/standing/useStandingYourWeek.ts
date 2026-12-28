import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { needsFirstPlan } from '../../../engine/planning/freshStart';
import { listedGoals } from '../../../engine/goals/goalList';
import { closingRecoveries } from '../../../engine/goals/goalClosingState';
import { plannedRestFor, startBudgetsFor, yourWeek, type YourWeek } from '../../../engine/week/yourWeek';
import { steeringGoals } from '../../../engine/goals/wishGoal';
import { todayISO } from '../../../utils/dates';

/** Only without a steering goal and with a plan, otherwise undefined. */
export function useStandingYourWeek(): YourWeek | undefined {
  const { trainingGoals, goalMilestones, program, plannedSessions, settings, sessionLogs, templates } = useAppData();
  const today = todayISO();
  return useMemo(() => {
    if (needsFirstPlan({ programs: program ? 1 : 0, plannedSessions: plannedSessions.length })) return undefined;
    const ladder = new Set(goalMilestones.map((m) => m.goalId));
    if (steeringGoals(listedGoals(trainingGoals, ladder, today).map((l) => l.goal), settings).length > 0) return undefined;
    return yourWeek({
      settings, goals: [], milestones: ladder, logs: sessionLogs, templates, plannedSessions, today, recoveries: closingRecoveries(trainingGoals), programStart: program?.startDate,
      plannedRest: plannedRestFor({ plannedSessions, templates, logs: sessionLogs, program, settings, today }),
      startBudgets: startBudgetsFor({ plannedSessions, templates, program, settings, today }),
    });
  }, [trainingGoals, goalMilestones, program, plannedSessions, settings, sessionLogs, templates, today]);
}

