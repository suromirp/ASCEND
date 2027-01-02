// The loopinzicht of one stored training, for the screens that show it.

import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useLegFatigueInputs } from '../body/useLegFatigueInputs';
import { runHeartRate } from '../../engine/body/heartAnchors';
import type { RunInsight, ShownInsight } from '../../engine/running/insight/insightModel';
import { runInsight } from '../../engine/running/insight/runInsight';
import { getWatchState, onWatchChange } from '../../storage/integrations/externalActivities';
import { getShownInsights, recordShownInsights } from '../../storage/running/runInsightShown';
import { detailsWanted } from '../../engine/integrations/watchUse';
import { INSIGHT_LIMIT_MS, insightPhase, shownLinesOf, type InsightPhase } from '../../engine/running/meaningCard';
import { useExcludedLogIds } from '../planning/influence/useExcludedLogIds';
import { todayISO } from '../../utils/dates';
import type { SessionLog } from '../../models/training';

/** Counts as off until read, so nothing flashes. */
export function useDetailsOn(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    const load = () => void getWatchState().then((s) => alive && setOn(detailsWanted(s.use))).catch(() => undefined);
    load();
    const stop = onWatchChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return on;
}

// What was shown after earlier trainings, for the brake. Undefined until read.
function useShown(): ShownInsight[] | undefined {
  const [shown, setShown] = useState<ShownInsight[] | undefined>();
  useEffect(() => {
    let alive = true;
    void getShownInsights().then((s) => alive && setShown(s)).catch(() => alive && setShown([]));
    return () => {
      alive = false;
    };
  }, []);
  return shown;
}

/** `onlyBetter` is for a screen that shows only the line "Beter": the other lines then do not count as shown. */
export function useRunInsight(logId: string | undefined, options: { brake?: boolean; onlyBetter?: boolean } = {}): { log?: SessionLog; insight?: RunInsight; phase: InsightPhase } {
  const { sessionLogs, templates, program, settings } = useAppData();
  const legs = useLegFatigueInputs();
  const detailsOn = useDetailsOn();
  const shown = useShown();
  const excluded = useExcludedLogIds();
  const brake = options.brake !== false;
  const log = useMemo(() => sessionLogs.find((l) => l.id === logId), [sessionLogs, logId]);
  const computed = useMemo((): { insight?: RunInsight; failed: boolean } => {
    if (!log || (brake && shown === undefined)) return { failed: false };
    try {
      return {
        failed: false,
        insight: runInsight({
          log, logs: sessionLogs, templates, program, hr: runHeartRate(settings, log.completedDate), legs,
          settings: settings.runInsight, detailsOn, shown: brake ? shown : undefined, today: todayISO(),
          excludedLogIds: excluded,
        }),
      };
    } catch {
      // A card without insight is better than a broken screen: it says comparing failed.
      return { failed: true };
    }
  }, [log, sessionLogs, templates, program, settings, excluded, legs, detailsOn, shown, brake]);
  const insight = computed.insight;

  // Still reading after the limit, the card gives up with one line.
  const ready = !!insight || !log;
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    setTimedOut(false);
    if (ready) return;
    const t = setTimeout(() => setTimedOut(true), INSIGHT_LIMIT_MS);
    return () => clearTimeout(t);
  }, [ready, logId]);
  const phase = insightPhase({ ready, failed: computed.failed, timedOut });

  // What the card showed is remembered, so the same line does not come back right after the next training. Only
  // the lines shown count: the pace line takes the place of "Let op".
  const shownLines = insight ? shownLinesOf(insight, !!options.onlyBetter) : [];
  const key = shownLines.map((l) => `${l.topic}:${l.tone}`).join(',');
  useEffect(() => {
    if (!brake || !log || !insight || !key) return;
    void recordShownInsights(log.id, shownLines, todayISO()).catch(() => undefined);
    // Keyed on what was shown, not on every recompute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, log?.id, brake]);

  return { log, insight, phase };
}
