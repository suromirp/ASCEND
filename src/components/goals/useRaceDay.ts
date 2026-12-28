import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { expectedRaceTime } from '../../engine/goals/raceReadiness';
import { raceDayForApp, raceDayOn, type RaceDayView } from '../../engine/goals/raceDay';
import { judgmentOptions } from '../../engine/running/testJudgment';
import { raceLadderOf } from '../../engine/running/ladderRaces';
import { buildsUpToRunning } from '../../engine/today/calmStart';
import { resolveGrowthChoice } from '../../data/goalGrowth';
import { todayISO } from '../../utils/dates';

/** The sheet and the row of now, or undefined. `goalId` limits it to that goal. */
export function useRaceDay(goalId?: string): RaceDayView | undefined {
  const { settings, trainingGoals, sessionLogs, plannedSessions, templates, weather } = useAppData();
  const today = todayISO();
  return useMemo(() => raceDayForApp({
    on: raceDayOn(settings),
    goals: trainingGoals,
    goalId,
    today,
    logs: sessionLogs,
    planned: plannedSessions,
    templates,
    forecast: weather.forecast,
    weatherPlace: !!weather.place,
    gentleOn: (raceDate) => buildsUpToRunning(raceLadderOf(settings, trainingGoals, sessionLogs, today), raceDate),
    growth: resolveGrowthChoice(settings.goalGrowth),
    expectedMinutes: (km) => {
      const time = expectedRaceTime(sessionLogs, today, km, judgmentOptions(settings, templates));
      return time.status === 'ok' ? time.minutes : undefined;
    },
  }), [settings, goalId, trainingGoals, sessionLogs, plannedSessions, templates, weather.forecast, weather.place, today]);
}
