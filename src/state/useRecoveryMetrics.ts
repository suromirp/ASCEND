// What is switched off at the connection stays out. Follows the background fetch.

import { useEffect, useState } from 'react';
import type { RecoveryMetric } from '../models/metrics';
import { filterRecovery } from '../engine/integrations/watchUse';
import { getWatchState, onWatchChange } from '../storage/integrations/externalActivities';
import { getRecoveryMetrics } from '../storage/integrations/wellness';

export function useRecoveryMetrics(): RecoveryMetric[] {
  const [metrics, setMetrics] = useState<RecoveryMetric[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void Promise.all([getRecoveryMetrics(), getWatchState()])
        .then(([m, state]) => {
          if (alive) setMetrics(filterRecovery(m, state.use));
        })
        .catch(() => undefined);
    load();
    const stop = onWatchChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return metrics;
}
