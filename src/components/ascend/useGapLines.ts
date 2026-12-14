// ASCEND: de zinnen over het gat tot je doeltijd die op een scherm staan (engine/gapMoments.ts, I-435). Leest alleen: de
// zinnen en de rekening staan in engine/, dezelfde rekening als de kaart op Ascend.

import { useMemo } from 'react';
import { resolveGrowthChoice } from '../../data/goalGrowth';
import { gapGoalOf, racePaceSentence, resolveGapMoments, setTimeSentence } from '../../engine/gapMoments';
import { expectedRaceTime } from '../../engine/raceReadiness';
import { judgmentOptions, pacesFromLogs } from '../../engine/testJudgment';
import { useAppData } from '../../state/AppDataContext';
import { useShortSleepNow } from '../stand/useSleepPattern';
import { todayISO } from '../../utils/dates';

// Moment 1: onder het veld van de doeltijd, met wat er nu in het formulier staat. Niet bij "Nooit".
export function useSetTimeSentence({ km, targetMinutes, date }: { km: number | undefined; targetMinutes: number | undefined; date: string | undefined }): string | undefined {
  const { sessionLogs, templates, settings } = useAppData();
  const mode = resolveGapMoments(settings.gapMoments);
  const growth = resolveGrowthChoice(settings.goalGrowth);
  const today = todayISO();
  return useMemo(() => {
    if (mode === 'never' || !km || !targetMinutes || !date) return undefined;
    const time = expectedRaceTime(sessionLogs, today, km, { judgments: settings.testJudgments, ask: settings.askDoubtTest !== false, templates });
    return time.status === 'ok' ? setTimeSentence({ paces: time.paces, km, targetMinutes, raceDate: date, today, growth }) : undefined;
  }, [mode, km, targetMinutes, date, sessionLogs, templates, settings.testJudgments, settings.askDoubtTest, growth, today]);
}

// Moment 4: het wedstrijdtempo op je verwachte tijd, in de gids van een tempoloop, intervallen of heuvels vanaf het
// wedstrijdblok. Alleen met "Op vaste momenten". Alleen tekst: de training en zijn tempo veranderen er niet door.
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
