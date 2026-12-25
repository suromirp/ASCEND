import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { climbPace, type ClimbPaceState } from '../../../engine/running/climbPace';
import { signalOn } from '../../../engine/settings/signalSettings';
import { todayISO } from '../../../utils/dates';

/** Undefined when the setting is off; then there is no row Klimtempo. */
export function useClimbPace(): ClimbPaceState | undefined {
  const { sessionLogs, settings } = useAppData();
  const on = signalOn(settings, 'climbPace');
  return useMemo(() => (on ? climbPace(sessionLogs, todayISO()) : undefined), [on, sessionLogs]);
}
