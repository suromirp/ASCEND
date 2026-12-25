import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { countedTests } from '../../engine/running/racePrediction';
import { judgmentOptions } from '../../engine/running/testJudgment';
import { acceptedLeadIn, resolveRaceLeadInMode } from '../../engine/running/raceLeadIn';
import { RACE_LEAD_IN_RULE } from '../../engine/running/raceLeadInOffer';
import { raceRoad, type RaceRoad } from '../../engine/running/raceRoad';
import { todayISO } from '../../utils/dates';

/** The road to the race that steers the plan, or null when there is none. */
export function useRaceRoad(): RaceRoad | null {
  const { trainingGoals, goalMilestones, settings, plannedSessions, sessionLogs, templates, leavePeriods, advice, program } = useAppData();
  const today = todayISO();
  return useMemo(() => raceRoad({
    goals: trainingGoals, milestones: goalMilestones, settings, planned: plannedSessions, logs: sessionLogs, templates, leave: leavePeriods, today, program,
    mode: resolveRaceLeadInMode(settings.raceLeadInMode),
    register: acceptedLeadIn(settings.raceLeadIn, trainingGoals, today),
    proposalWaiting: advice.some((a) => a.ruleId === RACE_LEAD_IN_RULE),
    hasUsableTest: countedTests(sessionLogs, judgmentOptions(settings, templates)).tests.length > 0,
  }), [trainingGoals, goalMilestones, settings, plannedSessions, sessionLogs, templates, leavePeriods, advice, today, program]);
}
