// What the screen after one training shows, and the wait for the series of the watch.

import { useEffect, useMemo, useState } from 'react';
import type { SessionLog } from '../../../models/training';
import { runHeartRate } from '../../../engine/body/heartAnchors';
import { mayAskSeries } from '../../../engine/history/done/doneLookBack';
import { awaitsLine, doneScreen, type SeriesState } from '../../../engine/history/done/doneScreen';
import { resolveEasyJudge } from '../../../engine/running/easyRunVerdict';
import { INSIGHT_LIMIT_MS } from '../../../engine/running/meaningCard';
import { judgmentOptions, testState } from '../../../engine/running/testJudgment';
import { useAppData } from '../../../state/AppDataContext';
import { useEasyPace } from '../../../state/useEasyPace';
import { ensureRunDetail } from '../../../storage/history/activityDetail';
import { todayISO } from '../../../utils/dates';
import { useLegFatigueInputs } from '../../body/useLegFatigueInputs';
import { useWeekCounting } from '../useWeekCounting';

// Asks once for the series of this training. A late answer after the limit still ends up in the log.
function useSeries(log: SessionLog, awaits: boolean): SeriesState {
  const { refresh } = useAppData();
  const [state, setState] = useState<SeriesState>('idle');
  useEffect(() => {
    if (!awaits) return;
    let alive = true;
    setState('asking');
    void (async () => {
      const outcome = await ensureRunDetail(log.id, { timeoutMs: INSIGHT_LIMIT_MS });
      if (outcome === 'added' || outcome === 'ready') await refresh();
      if (alive) setState(outcome === 'failed' || outcome === 'timeout' ? 'failed' : outcome === 'no-series' ? 'totals' : 'none');
    })().catch(() => alive && setState('failed'));
    return () => {
      alive = false;
    };
    // `refresh` is new on every render of the provider; the log and whether it waits decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log.id, awaits]);
  return state;
}

export function useDoneScreen(log: SessionLog, title: string, detailsOn: boolean, coachNote?: string, lookBack = false) {
  const { sessionLogs, plannedSessions, templates, program, trainingGoals, goalMilestones, goalMilestoneProgress, strengthProgramStrategies, settings } = useAppData();
  const legs = useLegFatigueInputs();
  const counting = useWeekCounting();
  const easyPace = useEasyPace();
  const today = todayISO();
  const mayAsk = !lookBack || mayAskSeries(log, today);
  const asked = useSeries(log, mayAsk && awaitsLine(log, detailsOn));
  const series: SeriesState = mayAsk ? asked : 'none';
  return useMemo(() => {
    const standing = testState(sessionLogs, judgmentOptions(settings, templates), log.id)?.standing;
    return doneScreen({
      log, title, coachNote, logs: sessionLogs, templates, program, plannedSessions, goals: trainingGoals, goalMilestones, goalMilestoneProgress, legs, today, counting,
      strategies: strengthProgramStrategies, settings, hr: runHeartRate(settings, log.completedDate), judge: resolveEasyJudge(settings), easyPace, detailsOn, series,
      testWaits: standing === 'pending' || standing === 'held',
      lookBack,
    });
  }, [log, title, coachNote, sessionLogs, templates, program, plannedSessions, trainingGoals, goalMilestones, goalMilestoneProgress, legs, today, counting, strengthProgramStrategies, settings, easyPace, detailsOn, series, lookBack]);
}
