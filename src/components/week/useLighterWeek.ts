// The proposal for the running week and the reason of this morning, for every place that offers it: Week, "Niet fit"
// and the illness card.

import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import type { LighterWeekPlan } from '../../engine/week/lighterWeek';
import { tiredReason, type TiredReason } from '../../engine/body/tiredReason';
import { signalOn } from '../../engine/settings/signalSettings';
import { todayISO } from '../../utils/dates';
import { useTodayWatch } from '../integrations/useWellness';

export function useLighterWeek(): { plan: LighterWeekPlan | undefined; reason: TiredReason | undefined } {
  const { lighterWeekNow, program, settings } = useAppData();
  const today = todayISO();
  const { rule } = useTodayWatch(today);
  const plan = useMemo(() => (program ? lighterWeekNow() : undefined), [program, lighterWeekNow]);
  const reason = tiredReason(today, settings.morningCheckIns, signalOn(settings, 'morningRule') ? rule : undefined);
  return { plan, reason };
}
