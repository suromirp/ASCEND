// What the card "Wat het betekent" needs, from the functions in engine/; drawing is in MeaningCard.tsx.

import { useMemo } from 'react';
import { afterRunMoment } from '../../engine/running/afterRunMoment';
import { completionSummary } from '../../engine/history/completionSummary';
import { judgmentOptions } from '../../engine/running/testJudgment';
import { resolveGapMoments } from '../../engine/planning/gapMoments';
import { useShortSleepNow } from '../goals/standing/useSleepPattern';
import { resolveGrowthChoice } from '../../data/goalGrowth';
import { meaningCard, readsInsight } from '../../engine/running/meaningCard';
import type { Advice } from '../../engine/today/adviceShared';
import { runHabit } from '../../engine/running/raceForecast';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import { useLegFatigueInputs } from '../body/useLegFatigueInputs';
import { useWeekCounting } from '../history/useWeekCounting';
import { useShortTestView } from './useShortTestView';
import { useDetailsOn, useRunInsight } from './useRunInsight';

export type MeaningPlace = 'moment' | 'sheet';

/** `lookBack`: the screen after a training opened again later, so nothing counts as shown now, no advice of today stands
 * under it and the short test has its own card there. */
export function useMeaningCard({ place, logIds, meaningLogId, milestoneTitle, onlyBetter, lookBack = false }: { place: MeaningPlace; logIds: string[]; meaningLogId?: string; milestoneTitle?: string; onlyBetter?: boolean; lookBack?: boolean }) {
  const { sessionLogs, plannedSessions, templates, trainingGoals, goalMilestones, goalMilestoneProgress, advice, strengthExternal, settings } = useAppData();
  const legs = useLegFatigueInputs();
  const counting = useWeekCounting();
  const detailsOn = useDetailsOn();
  const today = todayISO();
  const afterShortNight = useShortSleepNow();
  const summary = useMemo(
    () => completionSummary({ logs: sessionLogs, logIds, templates, plannedSessions, goals: trainingGoals, goalMilestones, goalMilestoneProgress, legs, today, counting, milestoneTitle }),
    // logIds is a new list each render; the content counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessionLogs, logIds.join(','), templates, plannedSessions, trainingGoals, goalMilestones, goalMilestoneProgress, legs, today, counting, milestoneTitle],
  );
  const meaningLog = meaningLogId ? sessionLogs.find((l) => l.id === meaningLogId) : undefined;
  // Only on the moment: the log sheet has its own card for the short test.
  const shortTest = useShortTestView(place === 'moment' && !lookBack ? meaningLogId : undefined);
  const moment = useMemo(
    () => afterRunMoment({ log: meaningLog, logs: sessionLogs, judgment: judgmentOptions(settings, templates), advice, strengthExternal, shortTest, gap: { goals: trainingGoals, today, mode: resolveGapMoments(settings.gapMoments), growth: resolveGrowthChoice(settings.goalGrowth), habit: (raceDate) => runHabit(sessionLogs, plannedSessions, templates, raceDate, today), afterShortNight } }),
    [meaningLog, sessionLogs, plannedSessions, settings, templates, advice, strengthExternal, shortTest, trainingGoals, today, afterShortNight],
  );
  // The insight belongs to one training, also when it did not come through "Hoe ging het?".
  const single = logIds.length === 1 ? logIds[0] : undefined;
  const { log, insight, phase } = useRunInsight(single, { brake: place === 'moment' && !lookBack, ...(onlyBetter ? { onlyBetter } : {}) });
  const card = useMemo(
    () => meaningCard({ place, summary, moment, insight, phase, expectsInsight: readsInsight(log, detailsOn), log, today }),
    [place, summary, moment, insight, phase, log, detailsOn, today],
  );
  const adviceItems = lookBack ? [] : moment.adviceIds.map((id) => advice.find((a) => a.id === id)).filter((a): a is Advice => !!a);
  return { summary, moment, card, adviceItems, insight, phase, notCompared: card.notCompared };
}
