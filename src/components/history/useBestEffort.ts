import { useEffect } from 'react';
import type { SessionLog } from '../../models/training';
import { wantsBestEffort } from '../../engine/running/testJudgment';
import { useAppData } from '../../state/AppDataContext';
import { ensureBestEffort } from '../../storage/history/activityDetail';

/** A test run without its best 5 km: read once from the series of the watch. An older reading that counts is left
 * alone here on purpose; ensureRecentTestEfforts reads that one again. */
export function useBestEffort(log: SessionLog) {
  const { refresh } = useAppData();
  useEffect(() => {
    if (log.externalId && wantsBestEffort(log)) {
      void ensureBestEffort(log.id).then((r) => (r === 'attached' ? refresh() : undefined));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log.id, log.externalId, log.bestEffort, log.bestEffortTried, log.trim, refresh]);
}
