import { useMemo } from 'react';
import { legFactorsOf } from '../../engine/body/legIndexLearning';
import { useAppData } from '../../state/AppDataContext';
import type { LegFatigueInputs } from '../../engine/body/legFatigue';
import { legSorenessList } from '../../engine/body/legSoreness';
import { resolveVariantDuration } from '../../engine/planning/substitutions';
import { loadBodyKg } from '../../engine/body/weightTrend';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { todayISO } from '../../utils/dates';

/**
 * By default with the leg factor for everything that decides, never below 1. `shown` is only for words: the leg card,
 * Je stand, the chart and the prefilled morning question.
 */
export function useLegFatigueInputs(opts: { shown?: boolean } = {}): LegFatigueInputs {
  const { sessionLogs, plannedSessions, templates, program, settings, injuryNotes } = useAppData();
  const today = todayISO();
  const places = useTrainingPlaces();
  const factors = legFactorsOf(settings);
  const factor = opts.shown ? factors.shown : factors.safe;
  return useMemo(() => {
    // The same weight the planner reads: the MacroFactor trend weight when it is switched on.
    const bodyKg = loadBodyKg({ weightEntries: settings.weightEntries, weightFromMacroFactor: settings.weightFromMacroFactor, weightFromHealthConnect: settings.weightFromHealthConnect, weightForLoad: settings.weightForLoad });
    return {
      logs: sessionLogs, plannedSessions, templates, today, bodyKg, program,
      minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program),
      places,
      // Soreness from the morning check and a report on a leg spot weigh the same.
      soreness: legSorenessList(settings.morningCheckIns, injuryNotes),
      factor,
    };
  }, [sessionLogs, plannedSessions, templates, program, settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect, settings.weightForLoad, settings.morningCheckIns, injuryNotes, today, factor, places]);
}
