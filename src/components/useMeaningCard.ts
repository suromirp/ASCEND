// ASCEND: wat de kaart Wat het betekent en het moment eromheen nodig hebben, uit dezelfde functies in engine/
// (completionSummary, afterRunMoment, runInsight, meaningCard). Het tekenen staat in MeaningCard.tsx.

import { useMemo } from 'react';
import { afterRunMoment } from '../engine/afterRunMoment';
import { completionSummary } from '../engine/completionSummary';
import { judgmentOptions } from '../engine/testJudgment';
import { resolveGapMoments } from '../engine/gapMoments';
import { useShortSleepNow } from './stand/useSleepPattern';
import { resolveGrowthChoice } from '../data/goalGrowth';
import { meaningCard, readsInsight } from '../engine/meaningCard';
import type { Advice } from '../engine/adviceShared';
import { useAppData } from '../state/AppDataContext';
import { todayISO } from '../utils/dates';
import { useLegFatigueInputs } from './LegFatigueCard';
import { useDetailsOn, useRunInsight } from './useRunInsight';

export type MeaningPlace = 'moment' | 'sheet';

export function useMeaningCard({ place, logIds, meaningLogId, milestoneTitle }: { place: MeaningPlace; logIds: string[]; meaningLogId?: string; milestoneTitle?: string }) {
  const { sessionLogs, plannedSessions, templates, trainingGoals, goalMilestones, goalMilestoneProgress, advice, strengthExternal, settings } = useAppData();
  const legs = useLegFatigueInputs();
  const detailsOn = useDetailsOn();
  const today = todayISO();
  const afterShortNight = useShortSleepNow();
  const summary = useMemo(
    () => completionSummary({ logs: sessionLogs, logIds, templates, plannedSessions, goals: trainingGoals, goalMilestones, goalMilestoneProgress, legs, today, milestoneTitle }),
    // logIds is een nieuwe lijst per render; de inhoud telt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessionLogs, logIds.join(','), templates, plannedSessions, trainingGoals, goalMilestones, goalMilestoneProgress, legs, today, milestoneTitle],
  );
  const meaningLog = meaningLogId ? sessionLogs.find((l) => l.id === meaningLogId) : undefined;
  const moment = useMemo(
    () => afterRunMoment({ log: meaningLog, logs: sessionLogs, judgment: judgmentOptions(settings, templates), advice, strengthExternal, gap: { goals: trainingGoals, today, mode: resolveGapMoments(settings.gapMoments), growth: resolveGrowthChoice(settings.goalGrowth), afterShortNight } }),
    [meaningLog, sessionLogs, settings, templates, advice, strengthExternal, trainingGoals, today, afterShortNight],
  );
  // Het loopinzicht hoort bij één training, ook als die niet door Hoe ging het? kwam.
  const single = logIds.length === 1 ? logIds[0] : undefined;
  const { log, insight, phase } = useRunInsight(single, { brake: place === 'moment' });
  const card = useMemo(
    () => meaningCard({ place, summary, moment, insight, phase, expectsInsight: readsInsight(log, detailsOn), log, today }),
    [place, summary, moment, insight, phase, log, detailsOn, today],
  );
  const adviceItems = moment.adviceIds.map((id) => advice.find((a) => a.id === id)).filter((a): a is Advice => !!a);
  return { summary, moment, card, adviceItems, log };
}
