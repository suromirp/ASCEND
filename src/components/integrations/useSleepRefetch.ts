// Fetches again when the app comes back in the morning and the sleep of today is still missing. Never at boot, which
// has its own round, and one check at a time. The round itself keeps the minimum time between two fetches.

import { useEffect } from 'react';
import { shouldRefetchSleep } from '../../engine/body/sleepRefetch';
import { filterRecovery } from '../../engine/integrations/watchUse';
import { todayWellness } from '../../engine/body/wellnessCheck';
import { getConnection, getWatchState, lastWatchAttemptAt, syncWatchActivities } from '../../storage/integrations/externalActivities';
import { getRecoveryMetrics } from '../../storage/integrations/wellness';
import { todayISO } from '../../utils/dates';

let busy = false;

export function useSleepRefetch(): void {
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== 'visible' || busy) return;
      busy = true;
      try {
        const [connection, state, metrics] = await Promise.all([getConnection(), getWatchState(), getRecoveryMetrics()]);
        const reading = todayWellness(todayISO(), filterRecovery(metrics, state.use));
        const due = shouldRefetchSleep({
          now: new Date(),
          linked: !!connection,
          sleepOn: state.use.sleep,
          hasSleepToday: !!reading?.lines.some((l) => l.key === 'sleep'),
          fetchedAt: state.fetchedAt,
          lastAttemptAt: lastWatchAttemptAt(),
          busy: false,
        });
        if (due) await syncWatchActivities();
      } catch {
        // A failed round needs no notice: the next return tries again.
      } finally {
        busy = false;
      }
    };
    const handler = () => void check();
    document.addEventListener('visibilitychange', handler);
    return () => document.removeEventListener('visibilitychange', handler);
  }, []);
}
