// Follows the background fetch: the check-in is on screen before the fetch of a fresh start has finished.

import { useEffect, useMemo, useState } from 'react';
import type { RecoveryMetric } from '../../models/metrics';
import { todayWellness, type WellnessReading } from '../../engine/body/wellnessCheck';
import { morningRule, type MorningRule } from '../../engine/body/morningRule';
import { ignoredNightDates, judgmentsInUse } from '../../engine/body/shortNight';
import { filterRecovery } from '../../engine/integrations/watchUse';
import { excludedMornings as excludedMorningsOf } from '../../engine/planning/influence';
import { getConnection, getWatchState, lastWatchAttemptAt, onWatchChange } from '../../storage/integrations/externalActivities';
import { getRecoveryMetrics } from '../../storage/integrations/wellness';
import { useAppData } from '../../state/AppDataContext';

/**
 * `linked` and `sleepOn` together make it true to say that no sleep came from the watch.
 * `lookedAt` holds the last successful round and the last attempt.
 */
export function useTodayWatch(today: string): { reading: WellnessReading | undefined; rule: MorningRule | undefined; linked: boolean; sleepOn: boolean; lookedAt: (string | undefined)[] } {
  const [metrics, setMetrics] = useState<RecoveryMetric[]>([]);
  const [linked, setLinked] = useState(false);
  const [sleepOn, setSleepOn] = useState(true);
  const [lookedAt, setLookedAt] = useState<(string | undefined)[]>([]);
  useEffect(() => {
    let alive = true;
    // What is switched off on the link screen is left out here too, whatever is still stored.
    const load = () =>
      void Promise.all([getRecoveryMetrics(), getWatchState(), getConnection()])
        .then(([m, state, connection]) => {
          if (!alive) return;
          setMetrics(filterRecovery(m, state.use));
          setLinked(!!connection);
          setSleepOn(state.use.sleep);
          setLookedAt([state.fetchedAt, lastWatchAttemptAt()]);
        })
        .catch(() => undefined);
    load();
    const stop = onWatchChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);
  // A short night becomes a question, and the answer counts (engine/body/shortNight.ts).
  const { settings } = useAppData();
  const ask = settings.askShortNight !== false;
  const judgments = judgmentsInUse(settings);
  // "Deze nacht niet meetellen" keeps a night out of the averages of resting heart rate and HRV.
  const excludedMornings = useMemo(() => excludedMorningsOf(settings.influences), [settings.influences]);
  const reading = useMemo(() => todayWellness(today, metrics, { ask, judgments, excludedMornings }), [today, metrics, ask, judgments, excludedMornings]);
  const rule = useMemo(
    () => morningRule(today, metrics, { ignoredNights: ask ? ignoredNightDates(judgments, metrics) : undefined, excludedMornings }),
    [today, metrics, ask, judgments, excludedMornings],
  );
  return { reading, rule, linked, sleepOn, lookedAt };
}
