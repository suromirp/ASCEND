import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { runTrends, type TrendRow } from '../../../engine/running/runTrends';
import { tempoPiecesOn } from '../../../engine/running/aerobicTrend';
import { useExcludedLogIds } from '../../planning/influence/useExcludedLogIds';
import { useDetailsOn } from '../../running/useRunInsight';
import { todayISO } from '../../../utils/dates';

/**
 * Without Efficiëntie, which shows the same fact as the card "Tempo bij zone 2". That setting still counts for the
 * sheet after a run.
 */
export function useRunTrendRows(): TrendRow[] {
  const { sessionLogs, templates, program, settings } = useAppData();
  const detailsOn = useDetailsOn();
  const excluded = useExcludedLogIds();
  const tempoPieces = tempoPiecesOn(settings);
  const trends = useMemo(
    () => runTrends({ logs: sessionLogs, templates, program, hr: settings.heartRate, settings: settings.runInsight, detailsOn, today: todayISO(), excludedLogIds: excluded, tempoPieces }),
    [sessionLogs, templates, program, settings.heartRate, settings.runInsight, excluded, detailsOn, tempoPieces],
  );
  return useMemo(() => trends.rows.filter((r) => r.key !== 'efficiency'), [trends]);
}

