import { useEffect, useMemo, useState } from 'react';
import { runHeartRate } from '../../../engine/body/heartAnchors';
import { judgmentsInUse } from '../../../engine/body/shortNight';
import { useAppData } from '../../../state/AppDataContext';
import { useDetailsOn } from '../../running/useRunInsight';
import { useExcludedLogIds } from './useExcludedLogIds';
import { useLegFatigueInputs } from '../../body/useLegFatigueInputs';
import { fatigueEvents } from '../../../engine/body/legFatigue';
import { resolveRunInsight } from '../../../engine/running/runInsightSettings';
import { filterRecovery } from '../../../engine/integrations/watchUse';
import { getRecoveryMetrics } from '../../../storage/integrations/wellness';
import { getWatchState, onWatchChange } from '../../../storage/integrations/externalActivities';
import { heartRateDeviation, knownFacts, type FactTarget, type HeartRateDeviation, type InfluenceCause, type KnownFact } from '../../../engine/planning/influence';
import { logSport } from '../../../engine/history/sports';
import type { ComparisonContext } from '../../../engine/running/runComparison';
import type { RecoveryMetric } from '../../../models/metrics';
import type { SessionLog } from '../../../models/training';

// The same earlier runs as the run insight, without the trainings you left out for heart rate.
function useComparisonContext(): ComparisonContext {
  const { sessionLogs, templates, program, settings } = useAppData();
  const legs = useLegFatigueInputs();
  const events = useMemo(() => fatigueEvents(legs), [legs]);
  const excluded = useExcludedLogIds();
  const chestStrap = resolveRunInsight(settings.runInsight).chestStrap;
  return useMemo(
    () => ({ logs: sessionLogs, templates, program, hr: settings.heartRate, legs, chestStrap, excludedLogIds: excluded, events }),
    [sessionLogs, templates, program, settings.heartRate, legs, chestStrap, excluded, events],
  );
}

/** Per training the heart rate that stands out. Only runs with a profile are looked at. */
export function useDeviations(logs: readonly SessionLog[]): ReadonlyMap<string, HeartRateDeviation> {
  const ctx = useComparisonContext();
  const detailsOn = useDetailsOn();
  const { settings } = useAppData();
  return useMemo(() => {
    const map = new Map<string, HeartRateDeviation>();
    for (const log of logs) {
      if (!log.detail || logSport(log) !== 'running') continue;
      const d = heartRateDeviation(log, { ...ctx, hr: runHeartRate(settings, log.completedDate) }, detailsOn);
      if (d) map.set(log.id, d);
    }
    return map;
  }, [logs, ctx, settings, detailsOn]);
}

export function useDeviation(log: SessionLog | undefined): HeartRateDeviation | undefined {
  const list = useMemo(() => (log ? [log] : []), [log]);
  const map = useDeviations(list);
  return log ? map.get(log.id) : undefined;
}

// Filtered by what the watch is allowed to be used for, as on the morning card.
function useRecoveryRecords(): RecoveryMetric[] {
  const [records, setRecords] = useState<RecoveryMetric[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void Promise.all([getRecoveryMetrics(), getWatchState()])
        .then(([metrics, state]) => alive && setRecords(filterRecovery(metrics, state.use)))
        .catch(() => undefined);
    load();
    const stop = onWatchChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return records;
}

export function useKnownFacts(target: FactTarget | undefined): KnownFact[] {
  const { sessionLogs, templates, settings } = useAppData();
  const recovery = useRecoveryRecords();
  const cause: InfluenceCause = settings.influenceCause ?? 'patroon';
  // With "Vragen bij een korte nacht" off, an earlier judgement does not count.
  const judgments = judgmentsInUse(settings);
  const targetLog = target?.kind === 'log' ? target.log : undefined;
  const targetDate = target?.kind === 'day' ? target.date : undefined;
  return useMemo(() => {
    const t: FactTarget | undefined = targetLog ? { kind: 'log', log: targetLog } : targetDate ? { kind: 'day', date: targetDate } : undefined;
    if (!t) return [];
    return knownFacts({ target: t, logs: sessionLogs, templates, recovery, illness: settings.illnessEpisodes, judgments, cause });
  }, [targetLog, targetDate, sessionLogs, templates, recovery, settings.illnessEpisodes, judgments, cause]);
}
