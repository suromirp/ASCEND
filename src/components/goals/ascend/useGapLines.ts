// The sentences about the gap to your goal time. The calculation is in gapMoments.ts, the same as for the card on
// Ascend.

import { useMemo } from 'react';
import { resolveGrowthChoice } from '../../../data/goalGrowth';
import { gapGoalOf, racePaceSentence, resolveGapMoments, setTimeSentence } from '../../../engine/planning/gapMoments';
import { expectedRaceTime } from '../../../engine/goals/raceReadiness';
import { runHabit } from '../../../engine/running/raceForecast';
import { judgmentOptions, pacesFromLogs } from '../../../engine/running/testJudgment';
import { useAppData } from '../../../state/AppDataContext';
import { useShortSleepNow } from '../standing/useSleepPattern';
import { todayISO } from '../../../utils/dates';

/** Below the field of the goal time, with what the form holds now. Not with the setting "Nooit". */
export function useSetTimeSentence({ km, targetMinutes, date }: { km: number | undefined; targetMinutes: number | undefined; date: string | undefined }): string | undefined {
  const { sessionLogs, plannedSessions, templates, settings } = useAppData();
  const mode = resolveGapMoments(settings.gapMoments);
  const growth = resolveGrowthChoice(settings.goalGrowth);
  const today = todayISO();
  return useMemo(() => {
    if (mode === 'never' || !km || !targetMinutes || !date) return undefined;
    const time = expectedRaceTime(sessionLogs, today, km, { judgments: settings.testJudgments, ask: settings.askDoubtTest !== false, templates });
    return time.status === 'ok' ? setTimeSentence({ paces: time.paces, km, targetMinutes, raceDate: date, today, growth, habit: runHabit(sessionLogs, plannedSessions, templates, date, today) }) : undefined;
  }, [mode, km, targetMinutes, date, sessionLogs, plannedSessions, templates, settings.testJudgments, settings.askDoubtTest, growth, today]);
}

/**
 * The race pace at your expected time, in the guide of a tempo run, intervals or hills from the race block on. Only
 * with "Op vaste momenten", and only text: the session and its pace do not change.
 */
export function useRacePaceSentence(date: string): string | undefined {
  const { sessionLogs, templates, settings, trainingGoals } = useAppData();
  const mode = resolveGapMoments(settings.gapMoments);
  const today = todayISO();
  const afterShortNight = useShortSleepNow();
  return useMemo(() => {
    if (mode !== 'moments') return undefined;
    const goal = gapGoalOf(trainingGoals ?? [], today);
    if (!goal) return undefined;
    return racePaceSentence({ goal, paces: pacesFromLogs(sessionLogs, judgmentOptions(settings, templates), goal.km).paces, date, afterShortNight });
  }, [afterShortNight, mode, trainingGoals, today, sessionLogs, settings, templates, date]);
}
