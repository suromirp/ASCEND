import { useMemo } from 'react';
import { legFatigueOn } from '../../engine/body/legFatigue';
import { maxEffortYesterday, morningPrefill, type MaxEffortMorning, type MorningPrefill } from '../../engine/body/morningCard';
import { askLegsAfterEffort } from '../../engine/settings/overviewSettings';
import { useAppData } from '../../state/AppDataContext';
import type { WellnessReading } from '../../engine/body/wellnessCheck';
import type { MorningRule } from '../../engine/body/morningRule';
import { useLegFatigueInputs } from './useLegFatigueInputs';
import { useTodayWatch } from '../integrations/useWellness';

/**
 * The morning after a test or race (`afterEffort`) the legs are asked openly, without a suggestion from the leg
 * index.
 */
export function useMorningPrefill(today: string): { prefill: MorningPrefill; afterEffort: MaxEffortMorning | undefined; reading: WellnessReading | undefined; rule: MorningRule | undefined; linked: boolean; sleepOn: boolean; lookedAt: (string | undefined)[] } {
  const { sessionLogs, templates, settings } = useAppData();
  const watch = useTodayWatch(today);
  // The prefill follows your own factor; it never suggests "flink" (suggestLegs).
  const inputs = useLegFatigueInputs({ shown: true });
  const legIndex = useMemo(() => legFatigueOn(today, inputs), [today, inputs]);
  const enabled = askLegsAfterEffort(settings.overviews);
  const afterEffort = useMemo(() => maxEffortYesterday({ logs: sessionLogs, templates, today, enabled }), [sessionLogs, templates, today, enabled]);
  const prefill = useMemo(() => morningPrefill({ legIndex, reading: watch.reading, afterEffort: !!afterEffort }), [legIndex, watch.reading, afterEffort]);
  return { prefill, afterEffort, ...watch };
}
