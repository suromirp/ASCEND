// What the short test says about one run, for the log sheet and the moment after a run. Reads once; until
// read, or when not in time, nothing.

import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { SHORT_TEST_RUN_ID, seriesPace, shortTestOn } from '../../engine/running/shortTest';
import { shortTestLogIds, shortTestView, type ShortTestView } from '../../engine/running/shortTestOutcome';
import { resolveNoStrapTest } from '../../engine/body/thresholdEstimate';
import { useShortTestStreams } from './useShortTestStreams';

export function useShortTestView(logId: string | undefined): ShortTestView | undefined {
  const { sessionLogs, settings } = useAppData();
  const series = settings.shortTestSeries;
  const isRun = !!logId && sessionLogs.some((l) => l.id === logId && l.templateId === SHORT_TEST_RUN_ID);
  // The easy runs on a planned session, plus the run you look at.
  const ids = useMemo(() => (!isRun || !logId || seriesPace(series) === undefined ? '' : shortTestLogIds(sessionLogs, series, logId).join(',')), [isRun, sessionLogs, series, logId]);
  const read = useShortTestStreams(ids);
  // Only a complete read.
  const streams = read?.complete ? read : undefined;
  return useMemo(
    () => (logId && streams && streams.ids === ids
      ? shortTestView({ logId, logs: sessionLogs, streams: streams.streams, series, noStrap: resolveNoStrapTest(settings.noStrapTest), strapWorn: settings.strapWorn, on: shortTestOn(settings.shortTest) })
      : undefined),
    [streams, ids, logId, sessionLogs, series, settings.noStrapTest, settings.strapWorn, settings.shortTest],
  );
}
