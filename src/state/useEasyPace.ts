import { useMemo } from 'react';
import { judgmentOptions, pacesFromLogs } from '../engine/running/testJudgment';
import type { PaceRange } from '../engine/running/racePaces';
import { useAppData } from './AppDataContext';

/** The easy pace from your test, in seconds per km. Undefined without a test. */
export function useEasyPace(): PaceRange | undefined {
  const { sessionLogs, settings, templates } = useAppData();
  return useMemo(() => pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces?.easy, [sessionLogs, settings, templates]);
}
