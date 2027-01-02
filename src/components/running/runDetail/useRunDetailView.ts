// Everything "Run in detail" shows of one log, from engine/running/detailView. It changes nothing on the log.

import { useEffect, useMemo, useState } from 'react';
import type { RunDetail } from '../../../models/runDetail';
import type { SessionLog } from '../../../models/training';
import { runHeartRate } from '../../../engine/body/heartAnchors';
import { painReports } from '../../../engine/body/pain';
import { isIndoorLog } from '../../../engine/history/sports';
import { profileMapLine } from '../../../engine/route/heightCalibration';
import { resolveHeightCheckMode } from '../../../engine/route/routeClimbPlan';
import { isStaleRunDetail, type EdgePauses } from '../../../engine/running/detail/buildRunDetail';
import { lapsForList, runTotalsOf, withPausesHidden, withoutEdgePauses } from '../../../engine/running/detailView/detailLines';
import { paceBars } from '../../../engine/running/detailView/paceBars';
import { formKeysOf } from '../../../engine/running/detailView/runFormFacts';
import { runKindOf } from '../../../engine/running/detailView/runKind';
import { recurringFastStart, runAdvice, runPatterns } from '../../../engine/running/detailView/runPatterns';
import { heartBand, isHillRun } from '../../../engine/running/detailView/runPieces';
import { runStretches } from '../../../engine/running/detailView/runStretches';
import { runTiles } from '../../../engine/running/detailView/runTiles';
import { runVerdict } from '../../../engine/running/detailView/runVerdict';
import { compareWithSimilar } from '../../../engine/running/detailView/testCompare';
import { mainReason } from '../../../engine/running/insight/insightTopics';
import { reasonText } from '../../../engine/running/insight/runInsight';
import { runDetailViews } from '../../../engine/running/runClimb';
import { similarRuns } from '../../../engine/running/runComparison';
import { resolveRunInsight } from '../../../engine/running/runInsightSettings';
import { edgePausesFor } from '../../../storage/history/activityDetail';
import { useAppData } from '../../../state/AppDataContext';
import { useLegFatigueInputs } from '../../body/useLegFatigueInputs';
import { useExcludedLogIds } from '../../planning/influence/useExcludedLogIds';

// The stored detail with a pause before the start or after the end set apart (a copy). Edges come from the series;
// until they are read every stop waits, so a long tail never flashes as standing still.
function useWithoutEdges(log: SessionLog) {
  const logId = log.id;
  const { runDetail } = log;
  const trimmed = !!log.trim;
  const [edges, setEdges] = useState<{ for: RunDetail; value: EdgePauses | undefined } | undefined>();
  useEffect(() => {
    if (!runDetail) return;
    let live = true;
    void edgePausesFor({ id: logId, runDetail, trim: trimmed }).then((value) => { if (live) setEdges({ for: runDetail, value }); });
    return () => { live = false; };
  }, [logId, runDetail, trimmed]);
  const read = !!runDetail && edges?.for === runDetail;
  return useMemo(() => {
    if (!runDetail) return undefined;
    const s = read ? withoutEdgePauses(runDetail, edges?.value) : { rd: withPausesHidden(runDetail), edge: { headSec: 0, tailSec: 0 } };
    // Climb per km scaled to the one number of the run (runClimb.ts): `rd` for numbers on the screen, `rules` for every
    // verdict with a limit on own climb.
    const v = runDetailViews(log, s.rd);
    return { edge: s.edge, rules: v.rules, rd: v.shown };
  }, [runDetail, read, edges, log]);
}

/** Undefined for a log without kilometres. */
export function useRunDetailView(log: SessionLog) {
  const { sessionLogs, templates, settings, program } = useAppData();
  const legs = useLegFatigueInputs();
  const excluded = useExcludedLogIds();
  const parts = useWithoutEdges(log);
  const rd = parts?.rd;
  const rules = parts?.rules;
  const hr = useMemo(() => runHeartRate(settings, log.completedDate), [settings, log.completedDate]);
  const { chestStrap, detail } = useMemo(() => resolveRunInsight(settings.runInsight), [settings.runInsight]);
  const hills = isHillRun(log, templates);
  const role = runKindOf(log, templates);
  // Repeats up a hill read as blocks: the first kilometre against the rest says nothing there.
  const kind = hills ? 'blocks' : role;
  const indoor = isIndoorLog(log);

  const picture = useMemo(() => {
    if (!rd || !rules) return undefined;
    return {
      bars: paceBars(rd, kind, hills),
      stretches: runVerdict(rules, kind).tone === 'measure' ? [] : runStretches(rd, rules, kind, hills),
      band: heartBand(log, kind, hills, hr),
      totals: runTotalsOf(log, rd),
      laps: lapsForList(rd),
      best: kind === 'test' && rd.bestFive ? { startM: rd.bestFive.startM, endM: rd.bestFive.endM } : undefined,
      mapLine: profileMapLine(log, log.runDetail?.line.distM, rd.line, resolveHeightCheckMode(settings.routeHeightCheck)),
    };
  }, [rd, rules, kind, hills, log, hr, settings.routeHeightCheck]);

  const formKeys = useMemo(() => (rules ? formKeysOf(rules, detail.form) : []), [rules, detail.form]);
  const advice = useMemo(
    () => (rules && detail.advice ? runAdvice(rules, kind, { pain: painReports(log).length > 0, feltWorse: log.subjectiveFeel === 'worse', indoor }) : undefined),
    [rules, detail.advice, kind, log, indoor],
  );
  const tiles = useMemo(() => {
    if (!rd || !rules) return [];
    const hard = role === 'test' || role === 'race' || role === 'blocks';
    return runTiles(rd, rules, {
      kind,
      hills,
      indoor,
      formKeys,
      patterns: detail.patterns
        ? runPatterns(rules, { kind, indoor, hills, recurring: hard ? recurringFastStart(sessionLogs, templates, log) : undefined, played: { conditions: log.detail?.conditions } })
        : undefined,
      advice,
    });
  }, [rd, rules, kind, role, hills, indoor, formKeys, advice, detail.patterns, sessionLogs, templates, log]);

  const compare = useMemo(() => {
    if (!rules) return undefined;
    const c = similarRuns(log, { logs: sessionLogs, templates, program, hr, legs, chestStrap, excludedLogIds: excluded });
    const others = c.logs.flatMap((l) => (l.runDetail ? [l.runDetail] : []));
    const reason = mainReason(c.reasons);
    return { result: c.enough ? compareWithSimilar(rules, others) : undefined, reason: reason ? reasonText(reason, 'runs') : undefined };
  }, [rules, log, sessionLogs, templates, program, hr, legs, chestStrap, excluded]);

  if (!rd || !rules || !parts || !picture || !compare) return undefined;
  const d = log.cardioData ?? log.outdoorData;
  return {
    rd, rules, edge: parts.edge, kind, hills, indoor, hr, ...picture, tiles, compare,
    verdict: runVerdict(rules, kind),
    formKeys, advice,
    cadenceOn: detail.form.cadence,
    stale: isStaleRunDetail(rd, d?.distanceKm ?? 0, d?.durationMinutes || log.durationMinutes),
  };
}

export type RunDetailView = NonNullable<ReturnType<typeof useRunDetailView>>;
