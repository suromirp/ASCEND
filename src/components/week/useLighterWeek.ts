// The proposal for the running week and the reason of this morning, for every place that offers it: Week, "Niet fit"
// and the illness card.

import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { lighterWeekShows, type LighterWeekPlan } from '../../engine/week/lighterWeek';
import { tiredReason, type TiredReason } from '../../engine/body/tiredReason';
import { signalOn } from '../../engine/settings/signalSettings';
import { todayISO } from '../../utils/dates';
import { useTodayWatch } from '../integrations/useWellness';

export function useLighterWeek(): { plan: LighterWeekPlan | undefined; reason: TiredReason | undefined; shows: boolean } {
  const { lighterWeekNow, program, settings, advice, answeredAdviceIds } = useAppData();
  const today = todayISO();
  const { rule } = useTodayWatch(today);
  const plan = useMemo(() => (program ? lighterWeekNow() : undefined), [program, lighterWeekNow]);
  const watchOn = signalOn(settings, 'morningRule');
  const reason = tiredReason(today, settings.morningCheckIns, watchOn ? rule : undefined);
  const shows = useMemo(
    () => lighterWeekShows(plan, reason, today, new Set([...advice.map((a) => a.id), ...answeredAdviceIds]), signalOn(settings, 'morningProposal')),
    [plan, reason, today, advice, answeredAdviceIds, settings],
  );
  return { plan, reason, shows };
}
