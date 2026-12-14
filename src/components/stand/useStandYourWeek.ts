import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { needsFirstPlan } from '../../engine/freshStart';
import { listedGoals } from '../../engine/goalList';
import { closingRecoveries } from '../../engine/goalClosingState';
import { plannedRestFor, startBudgetsFor, yourWeek, type YourWeek } from '../../engine/yourWeek';
import { steeringGoals } from '../../engine/wishGoal';
import { todayISO } from '../../utils/dates';

// Je week voor Je stand: alleen zonder doel en met een plan, anders niets (zie YourWeekStandCard).
export function useStandYourWeek(): YourWeek | undefined {
  const { trainingGoals, goalMilestones, program, plannedSessions, settings, sessionLogs, templates } = useAppData();
  const today = todayISO();
  return useMemo(() => {
    if (needsFirstPlan({ programs: program ? 1 : 0, plannedSessions: plannedSessions.length })) return undefined;
    const ladder = new Set(goalMilestones.map((m) => m.goalId));
    if (steeringGoals(listedGoals(trainingGoals, ladder, today).map((l) => l.goal), settings).length > 0) return undefined;
    return yourWeek({
      settings, goals: [], milestones: ladder, logs: sessionLogs, templates, plannedSessions, today, recoveries: closingRecoveries(trainingGoals),
      plannedRest: plannedRestFor({ plannedSessions, templates, logs: sessionLogs, program, settings, today }),
      startBudgets: startBudgetsFor({ plannedSessions, templates, program, settings, today }),
    });
  }, [trainingGoals, goalMilestones, program, plannedSessions, settings, sessionLogs, templates, today]);
}

