// The short test in the link proposal: reads the stored series of that week and asks the engine whether the link
// changes which test counts. Busy only when something can shift, never longer than the read limit (4 s);
// an error or the limit gives nothing.

import { useMemo } from 'react';
import type { SessionLog } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { linkShortTestLogIds, linkShortTestState, type LinkShortTestState } from '../../engine/running/linkShortTest';
import { resolveNoStrapTest } from '../../engine/body/thresholdEstimate';
import { SHORT_TEST_RUN_ID, shortTestOn } from '../../engine/running/shortTest';
import { useShortTestStreams } from './useShortTestStreams';

export function useLinkShortTest(log: SessionLog | undefined, sessionId: string | undefined, today: string): LinkShortTestState {
  const { sessionLogs, settings, plannedSessions, templates } = useAppData();
  const series = settings.shortTestSeries;
  const runName = templates.find((t) => t.id === SHORT_TEST_RUN_ID)?.name ?? 'Rustige loop';
  const ids = useMemo(() => (log && sessionId ? linkShortTestLogIds({ log, sessionId, logs: sessionLogs, series }).join(',') : ''), [log, sessionId, sessionLogs, series]);
  const read = useShortTestStreams(ids);
  return useMemo(
    () => linkShortTestState(
      log && sessionId ? { log, sessionId, logs: sessionLogs, series, noStrap: resolveNoStrapTest(settings.noStrapTest), strapWorn: settings.strapWorn, plan: { sessions: plannedSessions, name: runName, on: shortTestOn(settings.shortTest) } } : undefined,
      read,
      today,
    ),
    [log, sessionId, read, sessionLogs, series, settings.noStrapTest, settings.strapWorn, settings.shortTest, plannedSessions, runName, today],
  );
}
