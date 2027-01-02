import { useMemo } from 'react';
import { heartRateByDay } from '../../../engine/body/heartAnchors';
import { judgmentsInUse } from '../../../engine/body/shortNight';
import { useAppData } from '../../../state/AppDataContext';
import { resolveRunInsight } from '../../../engine/running/runInsightSettings';
import { createFactsCache } from '../../../engine/planning/factsCache';
import { influenceEffects, looksLike, type InfluenceMeasure, type LooksLike, type ReasonEffect } from '../../../engine/planning/influenceEffects';
import type { InfluenceEntry } from '../../../models/influence';
import type { RecoveryMetric } from '../../../models/metrics';
import { useLegFatigueInputs } from '../../body/useLegFatigueInputs';
import { useDetailsOn } from '../../running/useRunInsight';
import { useRecoveryMetrics } from '../../../state/useRecoveryMetrics';

const NONE: InfluenceEntry[] = [];

// What ASCEND knows by itself, as notes that are never stored. They count in the overview whatever "Mogelijke
// oorzaak" says. One cache for the card and the sheet, because working out all those days is slow.
const factsMemo = createFactsCache();

function useFactEntries(metrics: RecoveryMetric[]): InfluenceEntry[] {
  const { settings, sessionLogs, templates } = useAppData();
  return factsMemo.get({ logs: sessionLogs, templates, recovery: metrics, illness: settings.illnessEpisodes, judgments: judgmentsInUse(settings) });
}

/** `entries` are your own notes, `all` adds the known facts. */
export function useInfluenceEffects(): { entries: InfluenceEntry[]; all: InfluenceEntry[]; effects: ReasonEffect[] } {
  const { settings, sessionLogs, templates, program } = useAppData();
  const metrics = useRecoveryMetrics();
  const facts = useFactEntries(metrics);
  const judgments = judgmentsInUse(settings);
  const legs = useLegFatigueInputs();
  const hr = useMemo(() => heartRateByDay(settings), [settings]);
  const detailsOn = useDetailsOn();
  const entries = settings.influences ?? NONE;
  const chestStrap = resolveRunInsight(settings.runInsight).chestStrap;
  const all = useMemo(() => [...entries, ...facts], [entries, facts]);
  const effects = useMemo(
    () => (all.some((e) => e.reasons.length > 0)
      ? influenceEffects({
        entries,
        facts,
        illness: settings.illnessEpisodes,
        metrics,
        nightJudgments: judgments,
        logs: sessionLogs,
        templates,
        program,
        run: detailsOn ? { hr, legs, chestStrap } : undefined,
      })
      : []),
    [all, entries, facts, settings.illnessEpisodes, metrics, judgments, sessionLogs, templates, program, detailsOn, hr, legs, chestStrap],
  );
  return { entries, all, effects };
}

/** "Lijkt op" for one day and measurement, only when "Mogelijke oorzaak" also uses your pattern. */
export function useLooksLike(date: string, measure: InfluenceMeasure): LooksLike | undefined {
  const { settings, sessionLogs, templates, program } = useAppData();
  const metrics = useRecoveryMetrics();
  const legs = useLegFatigueInputs();
  const hr = useMemo(() => heartRateByDay(settings), [settings]);
  const detailsOn = useDetailsOn();
  const entries = settings.influences ?? NONE;
  const facts = useFactEntries(metrics);
  const judgments = judgmentsInUse(settings);
  const cause = settings.influenceCause;
  const chestStrap = resolveRunInsight(settings.runInsight).chestStrap;
  return useMemo(
    () => ((entries.some((e) => e.reasons.length > 0) || facts.length > 0) && cause !== 'uit' && cause !== 'weet'
      ? looksLike({
        entries,
        facts,
        illness: settings.illnessEpisodes,
        metrics,
        nightJudgments: judgments,
        logs: sessionLogs,
        templates,
        program,
        run: detailsOn ? { hr, legs, chestStrap } : undefined,
        cause,
        measure,
        date,
      })
      : undefined),
    [entries, facts, settings.illnessEpisodes, cause, metrics, judgments, sessionLogs, templates, program, detailsOn, hr, legs, chestStrap, measure, date],
  );
}
