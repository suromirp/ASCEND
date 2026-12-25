import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { paceCurve } from '../../../engine/running/paceCurve';
import { pacesFromLogs, judgmentOptions } from '../../../engine/running/testJudgment';
import { signalOn } from '../../../engine/settings/signalSettings';
import { todayISO } from '../../../utils/dates';

/** The check next to your test, or undefined when the setting is off or there is no test. */
export function usePaceCurve() {
  const { sessionLogs, settings, templates } = useAppData();
  const on = signalOn(settings, 'paceCurve');
  const today = todayISO();
  return useMemo(() => {
    if (!on) return undefined;
    const { paces } = pacesFromLogs(sessionLogs, judgmentOptions(settings, templates));
    return paceCurve(sessionLogs, paces?.test, today, templates);
  }, [on, sessionLogs, settings, today, templates]);
}

